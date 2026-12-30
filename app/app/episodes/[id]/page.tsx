"use client";

/**
 * Transcript editor (Slice 2) — the editing surface for one episode.
 * Click a segment (or a word) to seek the source audio; relabel speakers
 * and fix words inline; saving writes corrections to the ledger with an
 * audit entry. Segments without ASR confidence (paste/SRT) edit the same way.
 */
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { attachEpisodeFile, draftClipScript, exportClip, generateStudio, getEpisodeDetail, getJob, markClipPosted, patchClipFields, patchClipScript, planStudioScenes, renderStudioDraft, saveTranscript, selectClipHook, synthesizeClipVoiceover, startTranscription, suggestClips, updateClipCaptionStyle, updateClipTiming } from "@/lib/api";
import { CAPTION_FONTS, CAPTION_PRESETS, DEFAULT_CAPTION_STYLE, captionFont } from "@/lib/captions";
import type { CaptionStyle, ClipRecord, JobRecord, ScriptRecord, SourceVideo, StudioScene, TranscriptSegment } from "@/lib/ledger-types";
import { parseTimeToSec, secToClock } from "@/lib/transcript";
import { Toast } from "../../../components/shared";
import { cn } from "../../../components/cn";
import { EmptyState, ErrorState } from "../../components";

const inputCls =
  "w-full rounded-xl bg-night px-3 py-2 text-sm text-ivory ring-1 ring-hairline placeholder:text-fog/60 focus:outline-none focus:ring-ivory/60";

function EditorInner() {
  const params = useParams();
  const episodeId = String(params.id ?? "");

  const [state, setState] = useState<"loading" | "error" | "ready">("loading");
  const [episode, setEpisode] = useState<SourceVideo | null>(null);
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [savedJson, setSavedJson] = useState("");
  const [saving, setSaving] = useState(false);
  const [job, setJob] = useState<JobRecord | null>(null);
  const [clips, setClips] = useState<ClipRecord[]>([]);
  const [scripts, setScripts] = useState<ScriptRecord[]>([]);
  const [attachFile, setAttachFile] = useState<File | null>(null);
  const [attachBusy, setAttachBusy] = useState(false);
  const [now, setNow] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const snapshot = useCallback(
    (segs: TranscriptSegment[]) => JSON.stringify(segs.map((s) => [s.id, s.speaker, s.text])),
    [],
  );
  const dirty = useMemo(() => snapshot(segments) !== savedJson, [snapshot, segments, savedJson]);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const detail = await getEpisodeDetail(episodeId);
      setEpisode(detail.episode);
      setSegments(detail.transcriptSegments);
      setClips(detail.clips ?? []);
      setScripts(detail.scripts ?? []);
      setSavedJson(snapshot(detail.transcriptSegments));
      setState("ready");
    } catch {
      setState("error");
    }
  }, [episodeId, snapshot]);

  useEffect(() => {
    void load();
  }, [load]);

  const seek = useCallback((sec: number) => {
    const a = audioRef.current;
    if (!a) return;
    a.currentTime = sec;
    void a.play().catch(() => {});
  }, []);

  const activeId = useMemo(() => {
    const hit = segments.find((s) => now >= s.startSec && now < s.endSec);
    return hit?.id ?? null;
  }, [segments, now]);

  async function pollJob(jobId: string) {
    for (let i = 0; i < 240; i++) {
      const j = await getJob(jobId);
      setJob(j);
      if (j.status === "done") {
        showToast(j.message ?? "Transcription done.");
        await load();
        return;
      }
      if (j.status === "failed") {
        showToast(`Transcription failed: ${j.message ?? "unknown error"}`);
        return;
      }
      await new Promise((r) => setTimeout(r, 2500));
    }
  }

  async function transcribe() {
    try {
      const j = await startTranscription(episodeId);
      setJob(j);
      void pollJob(j.id);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Couldn’t start transcription.");
    }
  }

  async function save() {
    setSaving(true);
    try {
      await saveTranscript(
        episodeId,
        segments.map((s) => ({ id: s.id, speaker: s.speaker, text: s.text })),
      );
      setSavedJson(snapshot(segments));
      showToast("Transcript saved — corrections logged to the audit trail.");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Couldn’t save.");
    } finally {
      setSaving(false);
    }
  }

  function edit(id: string, patch: Partial<TranscriptSegment>) {
    setSegments((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  if (state === "loading") {
    return (
      <main className="mx-auto w-full max-w-[1000px] px-5 py-10 sm:px-8">
        <p className="text-sm text-fog">Loading episode…</p>
      </main>
    );
  }
  if (state === "error" || !episode) {
    return (
      <main className="mx-auto w-full max-w-[1000px] px-5 py-10 sm:px-8">
        <ErrorState onRetry={() => void load()} />
      </main>
    );
  }

  const jobBusy = job?.status === "running" || job?.status === "queued";
  const lowConfCount = segments.filter((s) => s.confidence !== null && s.confidence < 0.85).length;

  return (
    <main className="mx-auto w-full max-w-[1000px] px-5 py-10 sm:px-8">
      <a href="/app/projects" className="text-sm font-semibold text-fog transition-colors hover:text-ivory">
        ← All episodes
      </a>

      <p className="mt-6 text-xs font-bold tracking-[0.22em] text-signal">
        {(episode.formatProfile ?? "").toUpperCase()} · TRANSCRIPT
      </p>
      <h1 className="mt-2 font-display-serif text-4xl leading-[1.05]">{episode.title}</h1>
      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        <span className="rounded-full bg-night-2 px-3 py-1.5 font-bold text-fog ring-1 ring-hairline">
          {episode.durationSec ? secToClock(episode.durationSec) : "duration unknown"}
          {episode.width ? ` · ${episode.width}×${episode.height}` : ""}
        </span>
        <span className="rounded-full bg-night-2 px-3 py-1.5 font-bold text-fog ring-1 ring-hairline">
          {episode.sourceType === "youtube" && episode.youtubeVideoId
            ? `YouTube ${episode.youtubeVideoId} (metadata only)`
            : episode.fileName ?? "direct ingest"}
        </span>
        <span
          className="rounded-full bg-emerald-400/15 px-3 py-1.5 font-bold text-emerald-400"
          title={episode.rights?.proofNote ?? "Rights on file"}
        >
          Rights: {episode.rights?.basis === "written-permission" ? "written permission" : "recorded by me"}
        </span>
        <span className="rounded-full bg-night-2 px-3 py-1.5 font-bold text-fog ring-1 ring-hairline">
          {episode.transcriptSource === "asr"
            ? "Whisper (local ASR)"
            : episode.transcriptSource
              ? `Transcript: ${episode.transcriptSource}`
              : "No transcript yet"}
        </span>
      </div>

      {episode.external && (
        <div className="mt-6 overflow-hidden rounded-3xl bg-night-2 ring-1 ring-hairline">
          <div className="grid sm:grid-cols-[240px_1fr]">
            {episode.external.thumbnailUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- provider thumbnail URL
              <img src={episode.external.thumbnailUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex min-h-[140px] items-center justify-center bg-night text-xs font-bold tracking-[0.18em] text-fog">
                {episode.external.provider.toUpperCase()}
              </div>
            )}
            <div className="p-5">
              <p className="text-[11px] font-bold tracking-[0.18em] text-signal">
                {episode.external.provider.toUpperCase()} IMPORT
              </p>
              <p className="mt-1.5 font-semibold leading-snug">{episode.external.title ?? episode.title}</p>
              <p className="mt-1 text-sm text-fog">
                {episode.external.channelTitle ?? ""}
                {episode.external.durationSec ? ` · ${secToClock(episode.external.durationSec)}` : ""}
                {episode.external.viewCount !== undefined ? ` · ${episode.external.viewCount.toLocaleString()} views` : ""}
              </p>
              {episode.external.webUrl && (
                <a href={episode.external.webUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-semibold text-fog transition-colors hover:text-ivory">
                  View source →
                </a>
              )}
              {!episode.storedFileName && (
                <div className="mt-4 border-t border-hairline pt-4">
                  <p className="text-sm leading-relaxed text-fog">
                    Metadata only — we never download from {episode.external.provider} links. Attach the original
                    file you recorded (or have written permission for) to probe, transcribe and clip it.
                  </p>
                  {episode.external.provider === "youtube" && (
                    <p className="mt-2 text-xs leading-relaxed text-fog">
                      For a video you own, export the original from{" "}
                      <a href="https://studio.youtube.com" target="_blank" rel="noreferrer" className="font-semibold text-ivory underline decoration-signal underline-offset-4">
                        YouTube Studio
                      </a>{" "}
                      (Content → Download, where available), then attach that file here. A YouTube link alone cannot produce clips — Rule 2 forbids downloading from YouTube.
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <input
                      type="file"
                      accept=".mp4,.mov,.webm,.mkv,.mp3,.wav,.m4a,.ogg,.opus"
                      aria-label="Attach original file"
                      className="w-full max-w-sm rounded-xl bg-night px-3 py-2 text-sm text-ivory ring-1 ring-hairline file:mr-3 file:rounded-full file:border-0 file:bg-ivory file:px-3 file:py-1 file:text-xs file:font-bold file:text-night sm:w-auto"
                      onChange={(e) => setAttachFile(e.target.files?.[0] ?? null)}
                    />
                    <button
                      type="button"
                      disabled={!attachFile || attachBusy}
                      className="min-h-11 rounded-full bg-signal px-5 text-sm font-bold text-white transition-colors duration-200 hover:bg-signal-ink disabled:opacity-50"
                      onClick={() => {
                        if (!attachFile) return;
                        setAttachBusy(true);
                        void attachEpisodeFile(episode.id, attachFile)
                          .then(() => {
                            showToast("Original file attached — probed and ready to transcribe.");
                            setAttachFile(null);
                            return load();
                          })
                          .catch((e) => showToast(e instanceof Error ? e.message : "Attach failed."))
                          .finally(() => setAttachBusy(false));
                      }}
                    >
                      {attachBusy ? "Attaching…" : "Attach original file"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
          {episode.external.provider === "youtube" && (
            <div className="aspect-video w-full border-t border-hairline">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${episode.external.externalId}`}
                title="Source video (YouTube embed)"
                className="h-full w-full"
                allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            </div>
          )}
        </div>
      )}

      {episode.storedFileName && (
        <div className="mt-6 rounded-3xl bg-night-2 p-4 ring-1 ring-hairline sm:p-5">
          <audio
            ref={audioRef}
            controls
            preload="metadata"
            src={`/api/media/${episode.id}`}
            className="w-full"
            onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
          />
          <p className="mt-2 text-xs text-fog">
            Click any segment — or any word — to jump the playhead. Live highlighting follows playback.
          </p>
        </div>
      )}

      {segments.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="No transcript yet"
            body={
              episode.storedFileName
                ? "Run local Whisper transcription to get word-timed segments you can click, edit and relabel."
                : "This episode has no uploaded file (links are metadata-only). Upload the recording from the operator console to transcribe it, or paste a transcript at ingest."
            }
            actionLabel={episode.storedFileName ? (jobBusy ? "Transcribing…" : "Transcribe with Whisper") : undefined}
            onAction={episode.storedFileName ? () => void transcribe() : undefined}
          />
          {job && (
            <p className="mt-4 text-center text-sm text-fog" role="status">
              Job {job.status}: {job.message}
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void save()}
              disabled={!dirty || saving}
              className="min-h-11 rounded-full bg-signal px-5 text-sm font-bold text-white transition-colors duration-200 hover:bg-signal-ink disabled:opacity-50"
            >
              {saving ? "Saving…" : dirty ? "Save transcript" : "Saved"}
            </button>
            {dirty && <span className="text-sm text-amber-400">Unsaved edits</span>}
            <span className="text-sm text-fog">
              {segments.length} segments
              {lowConfCount > 0 && <> · <span className="font-semibold text-amber-400">{lowConfCount} low-confidence</span> — worth a listen</>}
            </span>
            {jobBusy && <span className="text-sm text-fog">Re-transcribing… {job?.message}</span>}
          </div>

          <ul className="mt-6 space-y-3">
            {segments.map((seg) => {
              const active = seg.id === activeId;
              const lowConf = seg.confidence !== null && seg.confidence < 0.85;
              return (
                <li
                  key={seg.id}
                  className={cn(
                    "rounded-2xl bg-night-2 p-4 ring-1 transition-all duration-200",
                    active ? "ring-signal/70" : "ring-hairline",
                  )}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                    <button
                      type="button"
                      onClick={() => seek(seg.startSec)}
                      disabled={!episode.storedFileName}
                      className="flex-none rounded-full bg-night px-3 py-1.5 text-xs font-bold text-ivory ring-1 ring-hairline transition-colors hover:ring-ivory disabled:opacity-50"
                      aria-label={`Play from ${secToClock(seg.startSec)}`}
                    >
                      {secToClock(seg.startSec)}
                    </button>
                    <input
                      className={cn(inputCls, "sm:w-36 flex-none")}
                      value={seg.speaker}
                      onChange={(e) => edit(seg.id, { speaker: e.target.value })}
                      aria-label="Speaker label"
                    />
                    <div className="min-w-0 flex-1">
                      <textarea
                        className={cn(inputCls, "min-h-[44px] resize-y leading-relaxed")}
                        value={seg.text}
                        onChange={(e) => edit(seg.id, { text: e.target.value })}
                        aria-label="Segment text"
                      />
                      {lowConf && (
                        <p className="mt-1.5 text-xs font-semibold text-amber-400">
                          Low ASR confidence ({Math.round((seg.confidence ?? 0) * 100)}%) — check against the audio.
                        </p>
                      )}
                      {seg.words && seg.words.length > 0 && (
                        <p className="mt-2 leading-relaxed">
                          {seg.words.map((w, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => seek(w.start)}
                              disabled={!episode.storedFileName}
                              className={cn(
                                "rounded px-0.5 text-[13px] transition-colors disabled:opacity-60",
                                now >= w.start && now < w.end ? "bg-signal/25 text-ivory" : "text-fog hover:text-ivory",
                                w.p !== undefined && w.p < 0.6 ? "underline decoration-amber-400/70 underline-offset-2" : "",
                              )}
                              title={w.p !== undefined ? `${w.w} · ${Math.round(w.p * 100)}%` : w.w}
                            >
                              {w.w}{" "}
                            </button>
                          ))}
                        </p>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-6">
            <button
              type="button"
              onClick={() => void transcribe()}
              disabled={jobBusy || !episode.storedFileName}
              className="min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-hairline transition-all duration-200 hover:ring-ivory disabled:opacity-50"
            >
              {jobBusy ? "Transcribing…" : "Re-run transcription"}
            </button>
            {!episode.storedFileName && (
              <span className="ml-3 text-sm text-fog">Upload a file to transcribe (links are never downloaded).</span>
            )}
          </div>
        </>
      )}
      <ClipsPanel
        episode={episode}
        clips={clips}
        scripts={scripts}
        segmentCount={segments.length}
        wordTimed={segments.some((s) => (s.words?.length ?? 0) > 0)}
        reload={() => void load()}
        toast={showToast}
      />
      <Toast message={toast} />
    </main>
  );
}

function ClipsPanel({
  episode,
  clips,
  scripts,
  segmentCount,
  wordTimed,
  reload,
  toast,
}: {
  episode: SourceVideo;
  clips: ClipRecord[];
  scripts: ScriptRecord[];
  segmentCount: number;
  wordTimed: boolean;
  reload: () => void;
  toast: (m: string) => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, { start: string; end: string }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [jobMsg, setJobMsg] = useState<Record<string, string>>({});
  const [gateMsg, setGateMsg] = useState<Record<string, string>>({});
  const [scriptDrafts, setScriptDrafts] = useState<Record<string, string>>({});
  const [scriptBusy, setScriptBusy] = useState<string | null>(null);
  const [charDrafts, setCharDrafts] = useState<Record<string, string>>({});
  const [scheduleDrafts, setScheduleDrafts] = useState<Record<string, string>>({});
  const [scenesById, setScenesById] = useState<Record<string, StudioScene[]>>({});
  const [captionStyles, setCaptionStyles] = useState<Record<string, CaptionStyle>>({});
  const [captionBusy, setCaptionBusy] = useState<string | null>(null);

  const sorted = [...clips].sort((a, b) => b.predictedScore - a.predictedScore);
  const draftFor = (c: ClipRecord) =>
    drafts[c.id] ?? { start: secToClock(c.startSec), end: secToClock(c.endSec) };
  const captionStyleFor = (c: ClipRecord) => captionStyles[c.id] ?? c.captionStyle ?? DEFAULT_CAPTION_STYLE;
  const captionDirty = (c: ClipRecord) =>
    JSON.stringify(captionStyleFor(c)) !== JSON.stringify(c.captionStyle ?? DEFAULT_CAPTION_STYLE);

  async function suggest() {
    setBusyId("suggest");
    try {
      const created = await suggestClips(episode.id, 5);
      toast(
        created.length
          ? `Suggested ${created.length} clip(s) — predictions logged before posting.`
          : "No new clips — these moments are already logged for this transcript.",
      );
      reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Suggestion failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function saveTimes(c: ClipRecord) {
    const d = draftFor(c);
    const startSec = parseTimeToSec(d.start);
    const endSec = parseTimeToSec(d.end);
    if (startSec === null || endSec === null || endSec <= startSec) {
      toast("Give a valid start and end (mm:ss).");
      return;
    }
    setBusyId(c.id);
    try {
      await updateClipTiming(c.id, { startSec, endSec });
      toast(`“${c.title}” retimed — edit logged to the ledger.`);
      reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn’t save times.");
    } finally {
      setBusyId(null);
    }
  }

  async function saveCaptionStyle(c: ClipRecord) {
    const style = captionStyleFor(c);
    setCaptionBusy(c.id);
    try {
      await updateClipCaptionStyle(c.id, style);
      setCaptionStyles((prev) => {
        const next = { ...prev };
        delete next[c.id];
        return next;
      });
      toast(`Caption style saved for “${c.title}” — re-export to burn it in.`);
      reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn’t save caption style.");
    } finally {
      setCaptionBusy(null);
    }
  }

  async function pollJob(job: JobRecord, c: ClipRecord, label: string) {
    setJobMsg((m) => ({ ...m, [c.id]: `${label} ${job.status}: ${job.message ?? ""}` }));
    for (let i = 0; i < 160; i++) {
      const j = await getJob(job.id);
      setJobMsg((m) => ({ ...m, [c.id]: `${label} ${j.status}: ${j.message ?? ""}` }));
      if (j.status === "done") { toast(`${label} ready for “${c.title}”.`); break; }
      if (j.status === "failed") { toast(`${label} failed: ${j.message ?? "unknown error"}`); break; }
      await new Promise((r) => setTimeout(r, 2500));
    }
    reload();
  }

  async function saveCharacter(c: ClipRecord) {
    setScriptBusy(c.id);
    try {
      await patchClipFields(c.id, { characterPrompt: charDrafts[c.id] ?? c.characterPrompt ?? "" });
      toast("Character description saved — it now applies to every scene prompt.");
      reload();
    } catch (e) { toast(e instanceof Error ? e.message : "Couldn’t save character."); }
    finally { setScriptBusy(null); }
  }

  async function planScenesFor(c: ClipRecord) {
    setScriptBusy(c.id);
    try {
      const scenes = await planStudioScenes(c.id);
      setScenesById((prev) => ({ ...prev, [c.id]: scenes }));
      toast(`${scenes.length} scene(s) planned from the script.`);
    } catch (e) { toast(e instanceof Error ? e.message : "Couldn’t plan scenes (draft a script first)."); }
    finally { setScriptBusy(null); }
  }

  async function renderDraft(c: ClipRecord) {
    setScriptBusy(c.id);
    try { await pollJob(await renderStudioDraft(c.id), c, "Studio draft"); }
    catch (e) { toast(e instanceof Error ? e.message : "Draft render failed to start."); }
    finally { setScriptBusy(null); }
  }

  async function generateAi(c: ClipRecord) {
    setScriptBusy(c.id);
    try { await pollJob(await generateStudio(c.id), c, "FLUX stills"); }
    catch (e) { toast(e instanceof Error ? e.message : "AI generation failed to start."); }
    finally { setScriptBusy(null); }
  }

  async function approveClip(c: ClipRecord) {
    setScriptBusy(c.id);
    try {
      await patchClipFields(c.id, { approve: true });
      toast("Clip approved — a human said yes before posting (Rule 5).");
      reload();
    } catch (e) { toast(e instanceof Error ? e.message : "Couldn’t approve clip."); }
    finally { setScriptBusy(null); }
  }

  async function saveSchedule(c: ClipRecord) {
    setScriptBusy(c.id);
    try {
      const v = scheduleDrafts[c.id];
      await patchClipFields(c.id, { scheduledAt: v ? new Date(v).toISOString() : null });
      toast(v ? "Scheduled." : "Schedule cleared.");
      reload();
    } catch (e) { toast(e instanceof Error ? e.message : "Couldn’t save schedule."); }
    finally { setScriptBusy(null); }
  }

  async function markPosted(c: ClipRecord) {
    setScriptBusy(c.id);
    try {
      await markClipPosted(c.id, { platform: "youtube-shorts" });
      toast("Marked posted — prediction vs reality now tracking.");
      reload();
    } catch (e) { toast(e instanceof Error ? e.message : "Couldn’t mark posted."); }
    finally { setScriptBusy(null); }
  }

  async function draftScript(c: ClipRecord) {
    setScriptBusy(c.id);
    try {
      await draftClipScript(c.id);
      toast(`Script drafted for “${c.title}” — edit and approve it below.`);
      reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn’t draft script.");
    } finally {
      setScriptBusy(null);
    }
  }

  async function saveScript(c: ClipRecord) {
    const text = scriptDrafts[c.id];
    if (text == null) return;
    setScriptBusy(c.id);
    try {
      await patchClipScript(c.id, { fullText: text });
      toast("Script saved.");
      reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn’t save script.");
    } finally {
      setScriptBusy(null);
    }
  }

  async function approveScript(c: ClipRecord) {
    setScriptBusy(c.id);
    try {
      await patchClipScript(c.id, { status: "approved", ...(c.voiceoverFile ? { disclosureRequired: true } : {}) });
      toast("Script approved — Rule 3 layer locked.");
      reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn’t approve script.");
    } finally {
      setScriptBusy(null);
    }
  }

  async function doVoiceover(c: ClipRecord) {
    setScriptBusy(c.id);
    try {
      const job = await synthesizeClipVoiceover(c.id);
      setJobMsg((m) => ({ ...m, [c.id]: `Voiceover ${job.status}: ${job.message ?? ""}` }));
      for (let i = 0; i < 160; i++) {
        const j = await getJob(job.id);
        setJobMsg((m) => ({ ...m, [c.id]: `Voiceover ${j.status}: ${j.message ?? ""}` }));
        if (j.status === "done") { toast(`Voiceover ready for “${c.title}”.`); break; }
        if (j.status === "failed") { toast(`Voiceover failed: ${j.message ?? "unknown error"}`); break; }
        await new Promise((r) => setTimeout(r, 2500));
      }
      reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Voiceover failed to start.");
    } finally {
      setScriptBusy(null);
    }
  }

  async function selectHook(c: ClipRecord, hook: string) {
    try {
      await selectClipHook(c.id, hook);
      reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn’t save hook.");
    }
  }

  async function doExport(c: ClipRecord, force = false, voiceover = false) {
    setBusyId(c.id);
    try {
      const job = await exportClip(c.id, force, voiceover);
      setJobMsg((m) => ({ ...m, [c.id]: `Job ${job.status}: ${job.message ?? ""}` }));
      for (let i = 0; i < 160; i++) {
        const j = await getJob(job.id);
        setJobMsg((m) => ({ ...m, [c.id]: `Job ${j.status}: ${j.message ?? ""}` }));
        if (j.status === "done") {
          toast(`Export ready for “${c.title}”.`);
          break;
        }
        if (j.status === "failed") {
          toast(`Export failed: ${j.message ?? "unknown error"}`);
          break;
        }
        await new Promise((r) => setTimeout(r, 2500));
      }
      reload();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Export failed to start.";
      if (msg.includes("Rule 3")) setGateMsg((m) => ({ ...m, [c.id]: msg }));
      else toast(msg);
    } finally {
      setBusyId(null);
    }
  }

  const pill = (c: ClipRecord) => {
    if (c.exportStatus === "ready")
      return <span className="rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-bold text-emerald-400">Export ready</span>;
    if (c.exportStatus === "rendering")
      return <span className="rounded-full bg-amber-400/15 px-3 py-1 text-xs font-bold text-amber-400">Rendering…</span>;
    if (c.exportStatus === "failed")
      return <span className="rounded-full bg-red-400/10 px-3 py-1 text-xs font-bold text-red-400">Export failed</span>;
    return <span className="rounded-full bg-night px-3 py-1 text-xs font-bold text-fog ring-1 ring-hairline">Draft</span>;
  };

  return (
    <section className="mt-12" aria-label="Clips">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display-serif text-3xl">Clips</h2>
          <p className="mt-1 max-w-[62ch] text-sm leading-relaxed text-fog">
            Ranked moments with reasons — predictions are logged now, before anything posts. Trim the in/out
            points, then export 9:16 with burned-in animated captions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void suggest()}
          disabled={busyId === "suggest" || segmentCount === 0}
          className="min-h-11 rounded-full bg-signal px-5 text-sm font-bold text-white transition-colors duration-200 hover:bg-signal-ink disabled:opacity-50"
        >
          {busyId === "suggest" ? "Suggesting…" : "Suggest 5 clips"}
        </button>
      </div>
      {segmentCount === 0 && (
        <p className="mt-3 text-sm text-fog">Transcribe first — suggestions read the transcript.</p>
      )}
      {sorted.length === 0 ? (
        <p className="mt-5 text-sm text-fog">No clips logged for this episode yet.</p>
      ) : (
        <ul className="mt-6 space-y-4">
          {sorted.map((c, idx) => {
            const d = draftFor(c);
            const busy = busyId === c.id;
            const script = scripts.find((s) => s.clipId === c.id);
            return (
              <li key={c.id} className="rounded-3xl bg-night-2 p-5 ring-1 ring-hairline sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold leading-snug">
                      <span className="text-fog">#{idx + 1}</span> {c.title}
                    </p>
                    <p className="mt-1 text-sm text-fog">
                      Predicted retention ≈ {c.predictedRetentionPct}% · score {c.predictedScore} · {c.durationSec}s ·{" "}
                      {c.framingMode}
                    </p>
                  </div>
                  {pill(c)}
                </div>
                {c.scoreReasons.length > 0 && (
                  <ul className="mt-3 space-y-1">
                    {c.scoreReasons.map((r, i) => (
                      <li key={i} className="text-sm text-fog">• {r}</li>
                    ))}
                  </ul>
                )}
                {c.posterFile && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/exports/${c.id}/poster.jpg`} alt="" className="mt-4 w-32 rounded-xl ring-1 ring-hairline" loading="lazy" />
                )}
                {c.originalValueStatus && (
                  <p className={`mt-3 text-sm font-semibold ${c.originalValueStatus === "pass" ? "text-emerald-400" : c.originalValueStatus === "warn" ? "text-amber-400" : "text-red-400"}`}>
                    {c.originalValueStatus === "pass" ? "Original value ✓" : c.originalValueStatus === "warn" ? "Original value: thin (Rule 3)" : "Original value: missing (Rule 3 gate)"}
                  </p>
                )}
                {(c.originalValueStatus === "warn" || c.originalValueStatus === "fail") && c.originalValueReasons && c.originalValueReasons.length > 0 && (
                  <ul className="mt-1 space-y-1">
                    {c.originalValueReasons.map((r, i) => (
                      <li key={i} className="text-sm text-fog">• {r}</li>
                    ))}
                  </ul>
                )}
                {c.similarityWarning && <p className="mt-2 text-sm font-semibold text-amber-400">⚠ {c.similarityWarning}</p>}
                {c.hookVariants && c.hookVariants.length > 1 && (
                  <div className="mt-4">
                    <p className="text-[11px] font-bold tracking-[0.14em] text-fog">OPENING LINE — TAP TO CHOOSE</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {c.hookVariants.map((v) => {
                        const chosen = (c.selectedHook ?? c.hookVariants![0]) === v;
                        return (
                          <button
                            key={v}
                            type="button"
                            disabled={busy}
                            onClick={() => void selectHook(c, v)}
                            className={`max-w-full rounded-full px-3 py-1.5 text-left text-sm font-semibold transition-colors disabled:opacity-50 ${chosen ? "bg-signal text-white" : "text-fog ring-1 ring-hairline hover:ring-ivory"}`}
                          >
                            {v}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <div className="mt-5 rounded-2xl bg-night p-4 ring-1 ring-hairline">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold">
                      Script Studio
                      {script && <span className="font-semibold text-fog"> · {script.status === "approved" ? "approved ✓" : "draft"}</span>}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {!script && (
                        <button type="button" disabled={scriptBusy === c.id} onClick={() => void draftScript(c)} className="min-h-11 rounded-full bg-signal px-4 text-sm font-bold text-white transition-colors hover:bg-signal-ink disabled:opacity-50">
                          {scriptBusy === c.id ? "Drafting…" : "Draft script"}
                        </button>
                      )}
                      {script && (
                        <>
                          <button type="button" disabled={scriptBusy === c.id || scriptDrafts[c.id] == null} onClick={() => void saveScript(c)} className="min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-hairline transition-all hover:ring-ivory disabled:opacity-50">
                            Save text
                          </button>
                          {script.status !== "approved" && (
                            <button type="button" disabled={scriptBusy === c.id} onClick={() => void approveScript(c)} className="min-h-11 rounded-full px-4 text-sm font-bold text-emerald-400 ring-1 ring-emerald-400/40 transition-all hover:ring-emerald-300 disabled:opacity-50">
                              Approve script
                            </button>
                          )}
                          <button type="button" disabled={scriptBusy === c.id} onClick={() => void doVoiceover(c)} className="min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-hairline transition-all hover:ring-ivory disabled:opacity-50">
                            {scriptBusy === c.id ? "Synthesizing…" : c.voiceoverFile ? "Regenerate voiceover" : "Synthesize voiceover"}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  {!script && (
                    <p className="mt-2 text-sm leading-relaxed text-fog">
                      No script yet — draft one from the transcript, edit it, approve it. This is the original-value layer (Rule 3): your words over the footage, not just a crop with captions.
                    </p>
                  )}
                  {script && (
                    <>
                      <textarea
                        aria-label={`Script for ${c.title}`}
                        rows={6}
                        value={scriptDrafts[c.id] ?? script.fullText}
                        onChange={(e) => setScriptDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
                        className={cn(inputCls, "mt-3 w-full resize-y text-sm leading-relaxed")}
                      />
                      {script.disclosureRequired && (
                        <p className="mt-2 text-sm font-semibold text-amber-400">⚠ AI voice — disclosure required when posting.</p>
                      )}
                      {c.voiceoverFile && <p className="mt-1 text-sm text-fog">Voiceover ready ({c.voiceoverFile}) — use “Export with voiceover” below.</p>}
                    </>
                  )}
                </div>
                <div className="mt-4 rounded-2xl bg-night p-4 ring-1 ring-hairline">
                  <p className="text-sm font-bold">Video Studio <span className="font-semibold text-fog">· scenes → draft frames → AI stills (stills first, video spend last)</span></p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <input
                      aria-label={`Character description for ${c.title}`}
                      value={charDrafts[c.id] ?? c.characterPrompt ?? ""}
                      onChange={(e) => setCharDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
                      placeholder="Locked character description — same in every frame…"
                      className={cn(inputCls, "min-w-[260px] flex-1 text-sm")}
                    />
                    <button type="button" disabled={scriptBusy === c.id} onClick={() => void saveCharacter(c)} className="min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-hairline transition-all hover:ring-ivory disabled:opacity-50">
                      Save character
                    </button>
                  </div>
                  <p className="mt-1 text-sm text-fog">The same description in every visual prompt keeps the character consistent.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={scriptBusy === c.id} onClick={() => void planScenesFor(c)} className="min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-hairline transition-all hover:ring-ivory disabled:opacity-50">
                      Plan scenes
                    </button>
                    <button type="button" disabled={scriptBusy === c.id} onClick={() => void renderDraft(c)} className="min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-hairline transition-all hover:ring-ivory disabled:opacity-50">
                      Render local draft
                    </button>
                    <button type="button" disabled={scriptBusy === c.id} onClick={() => void generateAi(c)} className="min-h-11 rounded-full bg-signal px-4 text-sm font-bold text-white transition-colors hover:bg-signal-ink disabled:opacity-50">
                      Generate AI stills (FLUX ~$0.04/img)
                    </button>
                  </div>
                  {scenesById[c.id] && scenesById[c.id].length > 0 && (
                    <ol className="mt-3 space-y-1">
                      {scenesById[c.id].map((s) => (
                        <li key={s.index} className="text-sm text-fog">#{s.index} <span className="font-semibold text-ivory">[{s.kind} · {s.durationSec}s]</span> {s.line.slice(0, 84)}</li>
                      ))}
                    </ol>
                  )}
                  {c.studioFile && (
                    <p className="mt-3 text-sm">
                      <a href={`/api/exports/${c.id}/${c.studioFile}`} target="_blank" rel="noreferrer" className="font-semibold text-ivory underline decoration-signal underline-offset-4">
                        Watch / download studio video ({c.studioFile})
                      </a>
                    </p>
                  )}
                </div>
                <CaptionStudio
                  clip={c}
                  style={captionStyleFor(c)}
                  dirty={captionDirty(c)}
                  busy={captionBusy === c.id}
                  wordTimed={wordTimed}
                  onChange={(next) => setCaptionStyles((prev) => ({ ...prev, [c.id]: next }))}
                  onSave={() => void saveCaptionStyle(c)}
                />
                <div className="mt-4 flex flex-wrap items-end gap-3">
                  <p className="text-sm text-fog">
                    Status: <span className="font-bold text-ivory">{c.status}</span>
                    {c.approvedAt && <> · approved {c.approvedAt.slice(0, 10)}</>}
                    {c.scheduledAt && <> · scheduled {c.scheduledAt.slice(0, 16).replace("T", " ")}</>}
                  </p>
                  {c.status === "draft" && (
                    <button type="button" disabled={scriptBusy === c.id} onClick={() => void approveClip(c)} className="min-h-11 rounded-full px-4 text-sm font-bold text-emerald-400 ring-1 ring-emerald-400/40 transition-all hover:ring-emerald-300 disabled:opacity-50">
                      Approve clip
                    </button>
                  )}
                  <div>
                    <label className="mb-1 block text-[11px] font-bold tracking-[0.14em] text-fog" htmlFor={`sched-${c.id}`}>Schedule</label>
                    <input
                      id={`sched-${c.id}`}
                      type="datetime-local"
                      value={scheduleDrafts[c.id] ?? (c.scheduledAt ? c.scheduledAt.slice(0, 16) : "")}
                      onChange={(e) => setScheduleDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
                      className={cn(inputCls, "w-52 text-sm")}
                    />
                  </div>
                  <button type="button" disabled={scriptBusy === c.id} onClick={() => void saveSchedule(c)} className="min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-hairline transition-all hover:ring-ivory disabled:opacity-50">
                    Save schedule
                  </button>
                  {c.status === "approved" && (
                    <button type="button" disabled={scriptBusy === c.id} onClick={() => void markPosted(c)} className="min-h-11 rounded-full bg-signal px-4 text-sm font-bold text-white transition-colors hover:bg-signal-ink disabled:opacity-50">
                      Mark posted
                    </button>
                  )}
                </div>
                {gateMsg[c.id] && (
                  <div className="mt-3 rounded-2xl bg-red-400/10 p-3 ring-1 ring-red-400/30">
                    <p className="text-sm text-red-300">{gateMsg[c.id]}</p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void doExport(c, true)}
                      className="mt-2 min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-red-300/50 transition-colors hover:ring-red-200 disabled:opacity-50"
                    >
                      Export anyway (I’ll add the original layer before posting)
                    </button>
                  </div>
                )}
                <div className="mt-4 flex flex-wrap items-end gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold tracking-[0.14em] text-fog" htmlFor={`cs-${c.id}`}>Start</label>
                    <input
                      id={`cs-${c.id}`}
                      className={cn(inputCls, "w-24")}
                      value={d.start}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [c.id]: { ...draftFor(c), start: e.target.value } }))}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold tracking-[0.14em] text-fog" htmlFor={`ce-${c.id}`}>End</label>
                    <input
                      id={`ce-${c.id}`}
                      className={cn(inputCls, "w-24")}
                      value={d.end}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [c.id]: { ...draftFor(c), end: e.target.value } }))}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void saveTimes(c)}
                    className="min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-hairline transition-all duration-200 hover:ring-ivory disabled:opacity-50"
                  >
                    Save times
                  </button>
                  <button
                    type="button"
                    disabled={busy || c.exportStatus === "rendering"}
                    onClick={() => void doExport(c)}
                    className="min-h-11 rounded-full bg-signal px-5 text-sm font-bold text-white transition-colors duration-200 hover:bg-signal-ink disabled:opacity-50"
                  >
                    {busy ? "Working…" : c.exportStatus === "ready" ? "Re-export 9:16" : "Export 9:16"}
                  </button>
                  {c.voiceoverFile && (
                    <button
                      type="button"
                      disabled={busy || c.exportStatus === "rendering"}
                      onClick={() => void doExport(c, false, true)}
                      className="min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-hairline transition-all duration-200 hover:ring-ivory disabled:opacity-50"
                    >
                      Export with voiceover
                    </button>
                  )}
                </div>
                {jobMsg[c.id] && <p className="mt-3 text-sm text-fog">{jobMsg[c.id]}</p>}
                {c.exportStatus === "ready" && (
                  <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                    <a href={`/api/exports/${c.id}/clip-9x16.mp4`} target="_blank" rel="noreferrer" className="font-semibold text-ivory underline decoration-signal underline-offset-4">
                      Watch MP4
                    </a>
                    <a href={`/api/exports/${c.id}/clip-9x16.mp4?download=1`} className="font-semibold text-fog transition-colors hover:text-ivory">
                      Download MP4
                    </a>
                    {c.srtFile && (
                      <a href={`/api/exports/${c.id}/captions.srt`} className="font-semibold text-fog transition-colors hover:text-ivory">
                        captions.srt
                      </a>
                    )}
                    {c.srtFile && (
                      <a href={`/api/exports/${c.id}/captions.ass`} className="font-semibold text-fog transition-colors hover:text-ivory">
                        captions.ass
                      </a>
                    )}
                    {c.packFile && (
                      <a href={`/api/exports/${c.id}/pack.json`} target="_blank" rel="noreferrer" className="font-semibold text-fog transition-colors hover:text-ivory">
                        export-pack.json
                      </a>
                    )}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function CaptionStudio({
  clip,
  style,
  dirty,
  busy,
  wordTimed,
  onChange,
  onSave,
}: {
  clip: ClipRecord;
  style: CaptionStyle;
  dirty: boolean;
  busy: boolean;
  wordTimed: boolean;
  onChange: (next: CaptionStyle) => void;
  onSave: () => void;
}) {
  const [previewIndex, setPreviewIndex] = useState(0);
  const previewWords = useMemo(
    () =>
      (clip.selectedHook ?? clip.hookVariants?.[0] ?? clip.title)
        .replace(/\s+/g, " ")
        .trim()
        .split(" ")
        .filter(Boolean)
        .slice(0, 7),
    [clip.hookVariants, clip.selectedHook, clip.title],
  );
  const font = captionFont(style.font);
  const rendering = clip.exportStatus === "rendering";

  useEffect(() => {
    if (style.animation !== "word-pop") {
      setPreviewIndex(0);
      return;
    }
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      setPreviewIndex((i) => (i + 1) % Math.max(1, previewWords.length));
    }, 620);
    return () => clearInterval(timer);
  }, [previewWords.length, style.animation]);

  const activeWord = style.animation === "word-pop" ? previewIndex % Math.max(1, previewWords.length) : -1;

  return (
    <details className="mt-4 rounded-2xl bg-night p-4 ring-1 ring-hairline" open>
      <summary className="cursor-pointer select-none text-sm font-bold">
        Caption Studio
        <span className="ml-2 font-semibold text-fog">
          {font.label} · {style.animation === "word-pop" ? "word-pop" : style.animation}
        </span>
      </summary>
      <div className="mt-4 grid gap-4 sm:grid-cols-[176px_1fr]">
        <div className="relative mx-auto aspect-[9/16] w-[176px] overflow-hidden rounded-2xl bg-night-2 ring-1 ring-hairline sm:mx-0">
          {clip.posterFile && (
            // eslint-disable-next-line @next/next/no-img-element -- local export thumbnail
            <img src={`/api/exports/${clip.id}/poster.jpg`} alt="" className="absolute inset-0 h-full w-full object-cover" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/25" />
          <span className="absolute left-2.5 top-2.5 rounded-full bg-black/60 px-2 py-1 text-[9px] font-bold tracking-[0.14em] text-white">
            LIVE PREVIEW
          </span>
          <div
            className={cn(
              "absolute inset-x-0 flex justify-center px-3",
              style.position === "center" ? "inset-y-0 items-center" : "bottom-0 items-end pb-8",
            )}
          >
            <p
              className="max-w-[90%] text-center leading-[1.05]"
              style={{
                color: style.primaryColor,
                fontFamily: font.cssFamily,
                fontSize: Math.max(16, Math.round(style.fontSize / 3.4)),
                fontWeight: style.bold ? 700 : 400,
                fontStyle: style.italic ? "italic" : "normal",
                textTransform: style.uppercase ? "uppercase" : "none",
                WebkitTextStroke: `${Math.max(0.5, style.outlineWidth / 3)}px ${style.outlineColor}`,
                paintOrder: "stroke fill",
                textShadow: `0 ${Math.max(1, style.shadow / 2)}px ${Math.max(1, style.shadow * 1.5)}px rgba(0,0,0,.65)`,
              }}
            >
              {previewWords.map((word, index) => (
                <span
                  key={`${word}-${index}`}
                  style={{
                    display: "inline-block",
                    marginRight: "0.24em",
                    color: index === activeWord ? style.highlightColor : style.primaryColor,
                    transform: index === activeWord ? "scale(1.08)" : "scale(1)",
                    transition: "color 120ms ease, transform 120ms ease",
                  }}
                >
                  {word}
                </span>
              ))}
            </p>
          </div>
        </div>
        <fieldset disabled={busy || rendering} className="min-w-0 space-y-4 border-0 p-0">
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-fog">PRESET</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {CAPTION_PRESETS.map((preset) => {
                const selected = style.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.description}
                    onClick={() => onChange({ ...preset.style })}
                    className={cn(
                      "min-h-9 rounded-full px-3 text-xs font-bold transition-colors",
                      selected ? "bg-signal text-white" : "text-fog ring-1 ring-hairline hover:ring-ivory",
                    )}
                  >
                    {preset.name}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11px] font-bold tracking-[0.14em] text-fog">FONT</span>
              <select
                aria-label={`Caption font for ${clip.title}`}
                className={cn(inputCls, "mt-1")}
                value={style.font}
                onChange={(e) => onChange({ ...style, font: e.target.value as CaptionStyle["font"] })}
              >
                {CAPTION_FONTS.map((option) => (
                  <option key={option.id} value={option.id}>{option.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[11px] font-bold tracking-[0.14em] text-fog">MOTION</span>
              <select
                aria-label={`Caption motion for ${clip.title}`}
                className={cn(inputCls, "mt-1")}
                value={style.animation}
                onChange={(e) => onChange({ ...style, animation: e.target.value as CaptionStyle["animation"] })}
              >
                <option value="word-pop">Word pop — moving colour</option>
                <option value="fade">Cinematic fade</option>
                <option value="none">Static</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[11px] font-bold tracking-[0.14em] text-fog">SIZE</span>
              <div className="mt-2 flex items-center gap-3">
                <input
                  aria-label={`Caption size for ${clip.title}`}
                  type="range"
                  min={44}
                  max={104}
                  step={2}
                  value={style.fontSize}
                  onChange={(e) => onChange({ ...style, fontSize: Number(e.target.value) })}
                  className="w-full accent-[#FF3B1F]"
                />
                <span className="w-8 text-right text-xs font-bold text-fog">{style.fontSize}</span>
              </div>
            </label>
            <label className="block">
              <span className="text-[11px] font-bold tracking-[0.14em] text-fog">POSITION</span>
              <select
                aria-label={`Caption position for ${clip.title}`}
                className={cn(inputCls, "mt-1")}
                value={style.position}
                onChange={(e) => onChange({ ...style, position: e.target.value as CaptionStyle["position"] })}
              >
                <option value="lower">Lower third</option>
                <option value="center">Centre</option>
              </select>
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {([
              ["primaryColor", "TEXT"],
              ["highlightColor", "MOVING ACCENT"],
              ["outlineColor", "OUTLINE"],
            ] as const).map(([key, label]) => (
              <label key={key} className="block">
                <span className="text-[11px] font-bold tracking-[0.14em] text-fog">{label}</span>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    aria-label={`${label} colour for ${clip.title}`}
                    value={style[key]}
                    onChange={(e) => onChange({ ...style, [key]: e.target.value.toUpperCase() })}
                    className="h-9 w-11 cursor-pointer rounded-lg border-0 bg-transparent p-0"
                  />
                  <span className="font-mono text-[11px] text-fog">{style[key]}</span>
                </div>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {([
              ["uppercase", "Uppercase"],
              ["bold", "Bold"],
              ["italic", "Italic"],
            ] as const).map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-2 text-sm text-fog">
                <input
                  type="checkbox"
                  checked={style[key]}
                  onChange={(e) => onChange({ ...style, [key]: e.target.checked })}
                  className="h-4 w-4 accent-[#FF3B1F]"
                />
                {label}
              </label>
            ))}
          </div>
          {style.animation === "word-pop" && !wordTimed && (
            <p className="text-xs leading-relaxed text-amber-400">
              No word timings yet for this episode — the export falls back to a soft fade until Whisper has word-level timestamps.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy || rendering || !dirty}
              onClick={onSave}
              className="min-h-11 rounded-full bg-signal px-4 text-sm font-bold text-white transition-colors hover:bg-signal-ink disabled:opacity-50"
            >
              {busy ? "Saving caption style…" : dirty ? "Save caption style" : "Caption style saved"}
            </button>
            {dirty && clip.exportStatus === "ready" && (
              <span className="text-xs text-amber-400">Saving will invalidate the current export; re-export to burn it in.</span>
            )}
            {rendering && <span className="text-xs text-amber-400">Rendering — caption edits unlock when the export finishes.</span>}
          </div>
          <p className="text-xs leading-relaxed text-fog">
            Web preview approximates the burn-in. The MP4 is the source of truth; SRT stays plain text, while the animated
            styling is carried by the MP4 and downloadable <span className="font-semibold text-ivory">captions.ass</span>.
          </p>
        </fieldset>
      </div>
    </details>
  );
}

export default function EpisodeTranscriptPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-[1000px] px-5 py-10 sm:px-8">
          <p className="text-sm text-fog">Loading episode…</p>
        </main>
      }
    >
      <EditorInner />
    </Suspense>
  );
}
