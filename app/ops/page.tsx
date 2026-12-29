"use client";

/**
 * Operator console (V1 DFY beachhead) — the human side of the pipeline.
 * Ingest episodes, log clips with immutable predictions, mark them posted,
 * and append measured results. Everything lands in the clip ledger; the
 * scorecard the client sees is just a read view over this data.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  addClipResults,
  createLedgerClip,
  createWorkspace,
  getLedger,
  getLiveEpisodes,
  getJob,
  getLiveWorkspaces,
  getOpsStatus,
  importDriveEpisode,
  importVimeoEpisode,
  importYoutubeEpisode,
  ingestEpisode,
  startTranscription,
  uploadEpisodeFile,
  markClipPosted,
  pullYouTubeResults,
  unlockOps,
} from "@/lib/api";
import type {
  AuditEntry,
  EpisodeWithCounts,
  FormatProfile,
  LedgerRow,
  LedgerStats,
  JobRecord,
  PlanId,
  PlatformId,
  RightsBasis,
  SourceVideo,
  Workspace,
} from "@/lib/ledger-types";
import { RUBRIC_VERSION } from "@/lib/rubric";
import { parseTimeToSec, secToClock } from "@/lib/transcript";
import { Logo } from "../components/Logo";
import { Toast } from "../components/shared";
import { cn } from "../components/cn";

const inputCls =
  "w-full rounded-xl bg-night px-3.5 py-2.5 text-sm text-ivory ring-1 ring-hairline placeholder:text-fog/60 focus:outline-none focus:ring-ivory/60";
const labelCls = "mb-1.5 block text-[11px] font-bold tracking-[0.16em] text-fog";
const btnPrimary =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-signal px-5 text-sm font-bold text-white transition-colors duration-200 hover:bg-signal-ink disabled:opacity-50";
const btnGhost =
  "inline-flex min-h-10 items-center justify-center rounded-full px-4 text-sm font-semibold ring-1 ring-hairline transition-all duration-200 hover:ring-ivory disabled:opacity-50";
const FORMAT_LABEL: Record<FormatProfile, string> = {
  "talking-head": "Talking-head",
  "two-person": "Two-person",
  screen: "Screen recording",
};

function Panel({
  title,
  blurb,
  children,
}: {
  title: string;
  blurb?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-3xl bg-night-2 p-6 ring-1 ring-hairline sm:p-8" aria-label={title}>
      <h2 className="font-display-serif text-2xl">{title}</h2>
      {blurb && <p className="mt-1.5 max-w-[62ch] text-sm leading-relaxed text-fog">{blurb}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-3xl bg-night-2 p-5 ring-1 ring-hairline">
      <p className="text-[11px] font-bold tracking-[0.18em] text-fog">{label}</p>
      <p className="mt-2 font-display-serif text-4xl leading-none">{value}</p>
      {sub && <p className="mt-2 text-xs leading-relaxed text-fog">{sub}</p>}
    </div>
  );
}

function deltaPill(delta: number | null) {
  if (delta === null)
    return <span className="rounded-full bg-night px-3 py-1 text-xs font-bold text-fog ring-1 ring-hairline">no outcome yet</span>;
  const good = delta >= -2;
  const ok = delta >= -5;
  return (
    <span
      className={cn(
        "rounded-full px-3 py-1 text-xs font-bold",
        good ? "bg-emerald-400/15 text-emerald-400" : ok ? "bg-amber-400/15 text-amber-400" : "bg-red-400/10 text-red-400",
      )}
    >
      {delta >= 0 ? "+" : ""}
      {delta} pts
    </span>
  );
}

function RowActions({
  row,
  onDone,
  toast,
}: {
  row: LedgerRow;
  onDone: () => void;
  toast: (m: string) => void;
}) {
  const [mode, setMode] = useState<null | "post" | "results">(null);
  const [busy, setBusy] = useState(false);
  const [postUrl, setPostUrl] = useState("");
  const [platform, setPlatform] = useState<PlatformId>("youtube-shorts");
  const [form, setForm] = useState({ views: "", retentionPct: "", avgViewDurationSec: "", likes: "", commentsCount: "", shares: "" });

  const num = (v: string) => (v.trim() === "" ? undefined : Number(v));

  async function submitPost() {
    setBusy(true);
    try {
      await markClipPosted(row.clip.id, { platform, url: postUrl || undefined });
      toast(`“${row.clip.title}” marked posted.`);
      setMode(null);
      onDone();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn’t save.");
    } finally {
      setBusy(false);
    }
  }

  async function submitResults() {
    setBusy(true);
    try {
      await addClipResults(row.clip.id, {
        views: num(form.views),
        retentionPct: num(form.retentionPct),
        avgViewDurationSec: num(form.avgViewDurationSec),
        likes: num(form.likes),
        commentsCount: num(form.commentsCount),
        shares: num(form.shares),
      });
      toast(`Results appended for “${row.clip.title}” — history kept, nothing overwritten.`);
      setMode(null);
      onDone();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn’t save.");
    } finally {
      setBusy(false);
    }
  }

  async function pullYt() {
    setBusy(true);
    try {
      await pullYouTubeResults(row.clip.id);
      toast("YouTube stats pulled and appended.");
      onDone();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Pull failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-2">
        {!row.post && (
          <button type="button" className={btnGhost} disabled={busy} onClick={() => setMode(mode === "post" ? null : "post")}>
            Mark posted
          </button>
        )}
        {row.post && (
          <>
            <button type="button" className={btnGhost} disabled={busy} onClick={() => setMode(mode === "results" ? null : "results")}>
              Add results
            </button>
            {row.post.platform === "youtube-shorts" && (
              <button type="button" className={btnGhost} disabled={busy} onClick={() => void pullYt()}>
                {busy ? "Working…" : "Pull from YouTube"}
              </button>
            )}
          </>
        )}
      </div>

      {mode === "post" && (
        <form
          className="mt-4 grid gap-3 sm:grid-cols-[180px_1fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            void submitPost();
          }}
        >
          <div>
            <label className={labelCls} htmlFor={`pf-${row.clip.id}`}>Platform</label>
            <select id={`pf-${row.clip.id}`} className={inputCls} value={platform} onChange={(e) => setPlatform(e.target.value as PlatformId)}>
              <option value="youtube-shorts">YouTube Shorts</option>
              <option value="tiktok">TikTok</option>
              <option value="instagram-reels">Instagram Reels</option>
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor={`pu-${row.clip.id}`}>Post URL (YouTube links auto-fill the video ID)</label>
            <input id={`pu-${row.clip.id}`} className={inputCls} value={postUrl} onChange={(e) => setPostUrl(e.target.value)} placeholder="https://youtube.com/shorts/…" />
          </div>
          <button type="submit" className={btnPrimary} disabled={busy}>{busy ? "Saving…" : "Save post"}</button>
        </form>
      )}

      {mode === "results" && (
        <form
          className="mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submitResults();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ["views", "Views"],
                ["retentionPct", "Retention % (actual)"],
                ["avgViewDurationSec", "Avg view (sec)"],
                ["likes", "Likes"],
                ["commentsCount", "Comments"],
                ["shares", "Shares"],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label className={labelCls} htmlFor={`r-${row.clip.id}-${key}`}>{label}</label>
                <input
                  id={`r-${row.clip.id}-${key}`}
                  className={inputCls}
                  inputMode="numeric"
                  value={form[key]}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                  placeholder="—"
                />
              </div>
            ))}
          </div>
          <button type="submit" className={cn(btnPrimary, "mt-4")} disabled={busy}>
            {busy ? "Appending…" : "Append snapshot"}
          </button>
        </form>
      )}
    </div>
  );
}

export default function OpsPage() {
  const [auth, setAuth] = useState<"checking" | "open" | "locked">("checking");
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [wsId, setWsId] = useState<string>("");
  const [episodes, setEpisodes] = useState<EpisodeWithCounts[]>([]);
  const [rows, setRows] = useState<LedgerRow[]>([]);
  const [stats, setStats] = useState<LedgerStats | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const s = await getOpsStatus();
        setAuthRequired(s.authRequired);
        setAuth(s.authRequired && !s.authed ? "locked" : "open");
      } catch {
        setAuth("open");
      }
    })();
  }, []);

  const reload = useCallback(async (targetWs?: string) => {
    setLoading(true);
    try {
      const wss = await getLiveWorkspaces();
      setWorkspaces(wss);
      const chosen = targetWs && wss.some((w) => w.id === targetWs) ? targetWs : wsId || wss[0]?.id || "";
      if (chosen && chosen !== wsId) setWsId(chosen);
      if (chosen) {
        const [eps, led] = await Promise.all([getLiveEpisodes(chosen), getLedger(chosen)]);
        setEpisodes(eps);
        setRows(led.rows);
        setStats(led.stats);
        setAudit(led.audit);
      } else {
        setEpisodes([]);
        setRows([]);
        setStats(null);
        setAudit([]);
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Couldn’t load the ledger.");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsId]);

  useEffect(() => {
    if (auth === "open") void reload();
  }, [auth, reload]);

  async function unlock() {
    setPinError(null);
    try {
      await unlockOps(pin);
      setAuth("open");
    } catch (e) {
      setPinError(e instanceof Error ? e.message : "Wrong PIN.");
    }
  }

  /* forms */
  const [wsForm, setWsForm] = useState({ name: "", niche: "", plan: "dfy" as PlanId });
  const [wsBusy, setWsBusy] = useState(false);
  const [ingest, setIngest] = useState({
    title: "",
    sourceUrl: "",
    formatProfile: "two-person" as FormatProfile,
    durationMin: "",
    transcriptText: "",
  });
  const [ingestBusy, setIngestBusy] = useState(false);
  const [clipForm, setClipForm] = useState({
    episodeId: "",
    title: "",
    start: "",
    end: "",
    topics: "",
    predRetention: "",
    predScore: "",
    hookText: "",
    hookType: "bold claim",
  });
  const [clipBusy, setClipBusy] = useState(false);

  /* Rights-first shared attestation (master prompt Rule 1) */
  const [rights, setRights] = useState<{ basis: RightsBasis | ""; proofNote: string; attestedBy: string; attested: boolean }>({
    basis: "",
    proofNote: "",
    attestedBy: "operator",
    attested: false,
  });
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadFormat, setUploadFormat] = useState<FormatProfile>("two-person");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadedEp, setUploadedEp] = useState<SourceVideo | null>(null);
  const [uploadJob, setUploadJob] = useState<JobRecord | null>(null);
  const [importSource, setImportSource] = useState<"drive" | "vimeo" | "youtube">("youtube");
  const [importUrl, setImportUrl] = useState("");
  const [importFormat, setImportFormat] = useState<FormatProfile>("screen");
  const [importBusy, setImportBusy] = useState(false);
  const [importedEp, setImportedEp] = useState<SourceVideo | null>(null);
  const [importJob, setImportJob] = useState<JobRecord | null>(null);

  async function submitWorkspace(e: React.FormEvent) {
    e.preventDefault();
    setWsBusy(true);
    try {
      const ws = await createWorkspace({ name: wsForm.name, niche: wsForm.niche, plan: wsForm.plan });
      showToast(`Workspace “${ws.name}” created.`);
      setWsForm({ name: "", niche: "", plan: "dfy" });
      setWsId(ws.id);
      await reload(ws.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Couldn’t create workspace.");
    } finally {
      setWsBusy(false);
    }
  }

  async function submitIngest(e: React.FormEvent) {
    e.preventDefault();
    setIngestBusy(true);
    try {
      if (!rights.basis || !rights.attested) {
        throw new Error("Rights first: pick a rights basis and tick the attestation. No source, no render.");
      }
      const ep = await ingestEpisode({
        workspaceId: wsId,
        title: ingest.title,
        sourceUrl: ingest.sourceUrl || undefined,
        formatProfile: ingest.formatProfile,
        durationSec: ingest.durationMin ? Math.round(Number(ingest.durationMin) * 60) : undefined,
        transcriptText: ingest.transcriptText || undefined,
        rightsBasis: rights.basis,
        rightsProofNote: rights.proofNote || undefined,
        attestedBy: rights.attestedBy || undefined,
        attested: rights.attested,
      });
      showToast(
        ep.segmentCount > 0
          ? `Ingested “${ep.title}” — ${ep.segmentCount} transcript segments (${ep.transcriptSource}).`
          : `Ingested “${ep.title}” — awaiting ASR (paste a transcript next time for instant segments).`,
      );
      setIngest({ title: "", sourceUrl: "", formatProfile: "two-person", durationMin: "", transcriptText: "" });
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Ingest failed.");
    } finally {
      setIngestBusy(false);
    }
  }

  async function submitClip(e: React.FormEvent) {
    e.preventDefault();
    const startSec = parseTimeToSec(clipForm.start);
    const endSec = parseTimeToSec(clipForm.end);
    if (startSec === null || endSec === null || endSec <= startSec) {
      showToast("Give a valid start and end (e.g. 12:04 → 12:46, or seconds).");
      return;
    }
    setClipBusy(true);
    try {
      const episodeId = clipForm.episodeId || episodes[0]?.id;
      if (!episodeId) throw new Error("Ingest an episode first.");
      await createLedgerClip({
        episodeId,
        title: clipForm.title,
        startSec,
        endSec,
        topicTags: clipForm.topics ? clipForm.topics.split(",").map((t) => t.trim()).filter(Boolean) : [],
        predictedRetentionPct: clipForm.predRetention ? Number(clipForm.predRetention) : undefined,
        predictedScore: clipForm.predScore ? Number(clipForm.predScore) : undefined,
        hookText: clipForm.hookText || undefined,
        hookType: clipForm.hookType,
      });
      showToast(`Clip “${clipForm.title}” logged with its prediction (${RUBRIC_VERSION}).`);
      setClipForm({ episodeId: "", title: "", start: "", end: "", topics: "", predRetention: "", predScore: "", hookText: "", hookType: "bold claim" });
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Couldn’t log the clip.");
    } finally {
      setClipBusy(false);
    }
  }

  async function submitImport(e: React.FormEvent) {
    e.preventDefault();
    if (!rights.basis || !rights.attested) {
      showToast("Rights first: pick a basis and tick the attestation. No source, no render.");
      return;
    }
    setImportBusy(true);
    try {
      const input = {
        url: importUrl,
        workspaceId: wsId,
        formatProfile: importFormat,
        rightsBasis: rights.basis,
        rightsProofNote: rights.proofNote || undefined,
        attestedBy: rights.attestedBy || undefined,
        attested: rights.attested,
      };
      const ep =
        importSource === "drive"
          ? await importDriveEpisode(input)
          : importSource === "vimeo"
            ? await importVimeoEpisode(input)
            : await importYoutubeEpisode(input);
      setImportedEp(ep);
      showToast(
        ep.storedFileName
          ? `Imported “${ep.title}” — file downloaded and probed. Ready to transcribe.`
          : `Imported metadata for “${ep.title}” — attach the original file in the editor to process it.`,
      );
      setImportUrl("");
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setImportBusy(false);
    }
  }

  async function transcribeImported() {
    if (!importedEp) return;
    try {
      const job = await startTranscription(importedEp.id);
      setImportJob(job);
      const done = await pollJob(job.id, setImportJob);
      showToast(done?.status === "done" ? (done.message ?? "Transcription done.") : `Transcription failed: ${done?.message ?? "unknown error"}`);
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Couldn’t start transcription.");
    }
  }

  const rightsFields = (
    <div className="rounded-2xl bg-night p-4 ring-1 ring-hairline">
      <p className="text-[11px] font-bold tracking-[0.16em] text-signal">RIGHTS — REQUIRED BEFORE ANY PROCESSING</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label className={labelCls} htmlFor="rights-basis">Rights basis</label>
          <select id="rights-basis" className={inputCls} value={rights.basis} onChange={(e) => setRights({ ...rights, basis: e.target.value as RightsBasis | "" })}>
            <option value="" disabled>Select basis…</option>
            <option value="recorded-by-me">I recorded / own this video</option>
            <option value="written-permission">Owner gave written permission</option>
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="rights-proof">Proof note (optional)</label>
          <input id="rights-proof" className={inputCls} value={rights.proofNote} onChange={(e) => setRights({ ...rights, proofNote: e.target.value })} placeholder="e.g. permission email from Maya, 2026-12-20" />
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2.5">
        <input id="rights-attest" type="checkbox" className="h-4 w-4 accent-[#FF3B1F]" checked={rights.attested} onChange={(e) => setRights({ ...rights, attested: e.target.checked })} />
        <label htmlFor="rights-attest" className="text-sm text-fog">
          I attest the basis above is accurate. <span className="font-semibold text-ivory">No source, no render.</span>
        </label>
      </div>
    </div>
  );

  async function pollJob(jobId: string, onUpdate: (j: JobRecord) => void) {
    for (let i = 0; i < 240; i++) {
      const job = await getJob(jobId);
      onUpdate(job);
      if (job.status === "done" || job.status === "failed") return job;
      await new Promise((r) => setTimeout(r, 2500));
    }
    return null;
  }

  async function submitUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadFile) {
      showToast("Choose a recording file first.");
      return;
    }
    if (!rights.basis || !rights.attested) {
      showToast("Rights first: pick a basis and tick the attestation. No source, no render.");
      return;
    }
    setUploadBusy(true);
    try {
      const ep = await uploadEpisodeFile({
        file: uploadFile,
        workspaceId: wsId,
        title: uploadTitle || uploadFile.name,
        formatProfile: uploadFormat,
        rightsBasis: rights.basis,
        rightsProofNote: rights.proofNote || undefined,
        attestedBy: rights.attestedBy || undefined,
      });
      setUploadedEp(ep);
      showToast(`Uploaded “${ep.title}”${ep.durationSec ? ` — ${Math.round(ep.durationSec / 60)} min probed` : ""}. Ready to transcribe.`);
      setUploadFile(null);
      setUploadTitle("");
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadBusy(false);
    }
  }

  async function transcribeUploaded() {
    if (!uploadedEp) return;
    try {
      const job = await startTranscription(uploadedEp.id);
      setUploadJob(job);
      showToast("Transcription queued — Whisper is running locally.");
      const done = await pollJob(job.id, setUploadJob);
      if (done?.status === "done") {
        showToast(done.message ?? "Transcription done.");
      } else if (done?.status === "failed") {
        showToast(`Transcription failed: ${done.message ?? "unknown error"}`);
      }
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Couldn’t start transcription.");
    }
  }

  return (
    <div className="min-h-screen bg-night font-ui-sans text-ivory antialiased [color-scheme:dark]">
      <header className="border-b border-hairline">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-4 px-5 sm:px-8">
          <a href="/app" aria-label="Back to the app" className="flex-none">
            <Logo variant="dark" />
          </a>
          <span className="hidden rounded-full bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-amber-400 sm:inline-flex">
            OPERATOR ONLY
          </span>
          <a href="/app/dfy" className="ml-auto text-sm font-semibold text-fog transition-colors hover:text-ivory">
            Client approval queue →
          </a>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1200px] px-5 py-10 sm:px-8">
        {auth === "checking" && <p className="text-sm text-fog">Checking operator session…</p>}

        {auth === "locked" && (
          <div className="mx-auto max-w-md rounded-3xl bg-night-2 p-8 ring-1 ring-hairline">
            <h1 className="font-display-serif text-3xl">Operator console</h1>
            <p className="mt-2 text-sm leading-relaxed text-fog">
              This is the internal DFY workspace — ingest, ledger and results. Enter the operator PIN to continue.
            </p>
            <form
              className="mt-6"
              onSubmit={(e) => {
                e.preventDefault();
                void unlock();
              }}
            >
              <label className={labelCls} htmlFor="op-pin">Operator PIN</label>
              <input
                id="op-pin"
                type="password"
                className={inputCls}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                autoComplete="current-password"
              />
              {pinError && <p className="mt-2 text-sm font-medium text-red-400">{pinError}</p>}
              <button type="submit" className={cn(btnPrimary, "mt-4 w-full")}>Unlock console</button>
            </form>
          </div>
        )}

        {auth === "open" && (
          <>
            <p className="text-xs font-bold tracking-[0.22em] text-signal">DONE-FOR-YOU · OPERATOR</p>
            <h1 className="mt-3 font-display-serif text-5xl leading-[1.05]">The week-pack factory</h1>
            <p className="mt-4 max-w-[66ch] leading-relaxed text-fog">
              Ingest a long video, log each clip with its prediction <em>before</em> anyone sees the numbers,
              then append measured results as they arrive. If it isn’t in the ledger, it didn’t happen — rubric{" "}
              <span className="font-semibold text-ivory">{RUBRIC_VERSION}</span>.
            </p>

            <div className="mt-8 flex flex-wrap items-end gap-3">
              <div className="min-w-[260px] flex-1">
                <label className={labelCls} htmlFor="ws-select">Workspace</label>
                <select
                  id="ws-select"
                  className={inputCls}
                  value={wsId}
                  onChange={(e) => {
                    setWsId(e.target.value);
                    void reload(e.target.value);
                  }}
                >
                  {workspaces.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} · {w.plan}
                    </option>
                  ))}
                </select>
              </div>
              <span className="rounded-full bg-night-2 px-3 py-1.5 text-xs font-bold text-fog ring-1 ring-hairline">
                {authRequired ? "PIN required — unlocked" : "Auth: PIN off here — set HUKORA_OPERATOR_PIN in production"}
              </span>
            </div>

            {stats && (
              <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-5">
                <Stat label="CLIPS LOGGED" value={String(stats.clipsLogged)} sub="Every clip ever logged to the ledger." />
                <Stat label="PREDICTION LOGGED" value={`${stats.predictionCompletenessPct}%`} sub="V1 exit gate: 100% of clips carry a prediction." />
                <Stat label="WITH OUTCOMES" value={`${stats.outcomeCompletenessPct}%`} sub={`${stats.withOutcome} clips have measured results.`} />
                <Stat
                  label="MEAN |ERROR|"
                  value={stats.meanAbsRetentionError === null ? "—" : `${stats.meanAbsRetentionError} pts`}
                  sub="Mean absolute retention error vs prediction."
                />
                <Stat
                  label="MEDIAN ACTUAL"
                  value={stats.medianActualRetentionPct === null ? "—" : `${stats.medianActualRetentionPct}%`}
                  sub="Median actual retention across logged outcomes."
                />
              </div>
            )}

            <div className="mt-8 space-y-6">
              <Panel title="New client workspace" blurb="Each DFY client gets an isolated workspace. Ledger history never pools across clients.">
                <form className="grid gap-3 sm:grid-cols-[1fr_1fr_180px_auto] sm:items-end" onSubmit={(e) => void submitWorkspace(e)}>
                  <div>
                    <label className={labelCls} htmlFor="ws-name">Client / workspace name</label>
                    <input id="ws-name" className={inputCls} required value={wsForm.name} onChange={(e) => setWsForm({ ...wsForm, name: e.target.value })} placeholder="Northbeam Media" />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="ws-niche">Niche</label>
                    <input id="ws-niche" className={inputCls} value={wsForm.niche} onChange={(e) => setWsForm({ ...wsForm, niche: e.target.value })} placeholder="AI / software podcast" />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="ws-plan">Plan</label>
                    <select id="ws-plan" className={inputCls} value={wsForm.plan} onChange={(e) => setWsForm({ ...wsForm, plan: e.target.value as PlanId })}>
                      <option value="dfy">Done-For-You</option>
                      <option value="growth">Growth $39</option>
                      <option value="creator">Creator $19</option>
                      <option value="free">Free</option>
                    </select>
                  </div>
                  <button type="submit" className={btnPrimary} disabled={wsBusy}>{wsBusy ? "Creating…" : "Create workspace"}</button>
                </form>
              </Panel>

              <Panel
                title="Ingest an episode"
                blurb="YouTube/Vimeo URL or file name + format profile (all three formats are in V1). Paste an SRT/VTT/transcript for instant timed segments; without one, the episode queues for ASR."
              >
                <form className="space-y-3" onSubmit={(e) => void submitIngest(e)}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className={labelCls} htmlFor="ing-title">Episode title</label>
                      <input id="ing-title" className={inputCls} required value={ingest.title} onChange={(e) => setIngest({ ...ingest, title: e.target.value })} placeholder="Ep. 26 — Shipping Small: AI Products" />
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="ing-url">Source URL (YouTube link auto-detected)</label>
                      <input id="ing-url" className={inputCls} value={ingest.sourceUrl} onChange={(e) => setIngest({ ...ingest, sourceUrl: e.target.value })} placeholder="https://youtube.com/watch?v=… or leave for upload" />
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="ing-format">Format profile</label>
                      <select id="ing-format" className={inputCls} value={ingest.formatProfile} onChange={(e) => setIngest({ ...ingest, formatProfile: e.target.value as FormatProfile })}>
                        <option value="two-person">Two-person podcast</option>
                        <option value="talking-head">Talking-head</option>
                        <option value="screen">Screen recording</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="ing-dur">Duration (minutes, optional)</label>
                      <input id="ing-dur" className={inputCls} inputMode="decimal" value={ingest.durationMin} onChange={(e) => setIngest({ ...ingest, durationMin: e.target.value })} placeholder="45 (cap depends on plan)" />
                    </div>
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="ing-transcript">Transcript (optional — SRT / VTT / plain lines)</label>
                    <textarea
                      id="ing-transcript"
                      className={cn(inputCls, "min-h-[110px] font-mono text-xs leading-relaxed")}
                      value={ingest.transcriptText}
                      onChange={(e) => setIngest({ ...ingest, transcriptText: e.target.value })}
                      placeholder={"1\n00:12:04,000 --> 00:12:46,000\nMaya Chen: Nobody believes the demo. They believe the deploy."}
                    />
                  </div>
                  {rightsFields}
                  <button type="submit" className={btnPrimary} disabled={ingestBusy || !wsId}>
                    {ingestBusy ? "Ingesting…" : "Ingest episode"}
                  </button>
                </form>
              </Panel>

              <Panel
                title="Import a video (link)"
                blurb="Official APIs only — keys stay server-side. Drive downloads the file into Hukora; Vimeo imports only videos your connected account owns; YouTube saves metadata + embed and you attach the original file (we never download from YouTube links)."
              >
                <form className="space-y-3" onSubmit={(e) => void submitImport(e)}>
                  <div className="grid gap-3 sm:grid-cols-[180px_1fr_200px]">
                    <div>
                      <label className={labelCls} htmlFor="imp-source">Source</label>
                      <select id="imp-source" className={inputCls} value={importSource} onChange={(e) => setImportSource(e.target.value as "drive" | "vimeo" | "youtube")}>
                        <option value="youtube">YouTube (metadata)</option>
                        <option value="drive">Google Drive (file)</option>
                        <option value="vimeo">Vimeo (owned only)</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="imp-url">
                        {importSource === "drive" ? "Drive file link" : importSource === "vimeo" ? "Vimeo video link" : "YouTube link"}
                      </label>
                      <input id="imp-url" className={inputCls} value={importUrl} onChange={(e) => setImportUrl(e.target.value)} placeholder={importSource === "drive" ? "https://drive.google.com/file/d/…" : importSource === "vimeo" ? "https://vimeo.com/…" : "https://youtu.be/…"} />
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="imp-format">Format profile</label>
                      <select id="imp-format" className={inputCls} value={importFormat} onChange={(e) => setImportFormat(e.target.value as FormatProfile)}>
                        <option value="screen">Screen recording</option>
                        <option value="two-person">Two-person podcast</option>
                        <option value="talking-head">Talking-head</option>
                      </select>
                    </div>
                  </div>
                  {rightsFields}
                  <button type="submit" className={btnPrimary} disabled={importBusy || !wsId}>
                    {importBusy ? "Importing…" : "Import link"}
                  </button>
                </form>
                {importedEp && (
                  <div className="mt-5 rounded-2xl bg-night p-4 ring-1 ring-hairline">
                    <p className="text-sm">
                      <span className="font-semibold">{importedEp.title}</span>{" "}
                      <span className="text-fog">
                        · {importedEp.external?.provider ?? importedEp.sourceType}
                        {importedEp.external?.channelTitle ? ` · ${importedEp.external.channelTitle}` : ""}
                        {importedEp.durationSec ? ` · ${Math.round(importedEp.durationSec / 60)} min` : ""}
                      </span>
                    </p>
                    <p className="mt-1.5 text-sm text-fog">
                      {importedEp.storedFileName
                        ? "File in Hukora and probed — transcribe next, then open the editor."
                        : "Metadata only. Open the editor to attach the original file you own (upload or Drive link)."}
                    </p>
                    {importJob && (
                      <p className="mt-2 text-sm text-fog">Job {importJob.status}: {importJob.message}</p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {importedEp.storedFileName && importedEp.transcriptSource !== "asr" && (
                        <button type="button" className={btnGhost} onClick={() => void transcribeImported()} disabled={importJob?.status === "running" || importJob?.status === "queued"}>
                          {importJob?.status === "running" || importJob?.status === "queued" ? "Transcribing…" : "Transcribe (Whisper base)"}
                        </button>
                      )}
                      <a href={`/app/episodes/${importedEp.id}`} className={btnGhost}>
                        Open transcript editor →
                      </a>
                    </div>
                  </div>
                )}
              </Panel>

              <Panel
                title="Upload a recording"
                blurb="Files you recorded (or have written permission for) are processed locally: FFmpeg probe, then Whisper transcription with word timings. Links above are metadata-only — we never download video from them."
              >
                <form className="space-y-3" onSubmit={(e) => void submitUpload(e)}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className={labelCls} htmlFor="upl-file">Recording file (video/audio)</label>
                      <input id="upl-file" type="file" accept=".mp4,.mov,.webm,.mkv,.mp3,.wav,.m4a,.ogg,.opus" className={cn(inputCls, "file:mr-3 file:rounded-full file:border-0 file:bg-ivory file:px-3 file:py-1 file:text-xs file:font-bold file:text-night")} onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)} />
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="upl-title">Title (optional)</label>
                      <input id="upl-title" className={inputCls} value={uploadTitle} onChange={(e) => setUploadTitle(e.target.value)} placeholder="Defaults to the file name" />
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="upl-format">Format profile</label>
                      <select id="upl-format" className={inputCls} value={uploadFormat} onChange={(e) => setUploadFormat(e.target.value as FormatProfile)}>
                        <option value="two-person">Two-person podcast</option>
                        <option value="talking-head">Talking-head</option>
                        <option value="screen">Screen recording</option>
                      </select>
                    </div>
                  </div>
                  {rightsFields}
                  <button type="submit" className={btnPrimary} disabled={uploadBusy || !wsId}>
                    {uploadBusy ? "Uploading…" : "Upload recording"}
                  </button>
                </form>
                {uploadedEp && (
                  <div className="mt-5 rounded-2xl bg-night p-4 ring-1 ring-hairline">
                    <p className="text-sm">
                      <span className="font-semibold">{uploadedEp.title}</span>{" "}
                      <span className="text-fog">
                        · {uploadedEp.fileName} · {uploadedEp.durationSec ? `${Math.round(uploadedEp.durationSec / 60)} min` : "duration unclear"} · {uploadedEp.transcriptSource === "asr" ? "transcribed" : "awaiting transcription"}
                      </span>
                    </p>
                    {uploadJob && (
                      <p className="mt-2 text-sm text-fog">
                        Job {uploadJob.status}: {uploadJob.message}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" className={btnGhost} onClick={() => void transcribeUploaded()} disabled={uploadJob?.status === "running" || uploadJob?.status === "queued"}>
                        {uploadJob?.status === "running" || uploadJob?.status === "queued" ? "Transcribing…" : "Transcribe with Whisper"}
                      </button>
                      <a href={`/app/episodes/${uploadedEp.id}`} className={btnGhost}>
                        Open transcript editor →
                      </a>
                    </div>
                  </div>
                )}
              </Panel>

              <Panel
                title="Log a clip + prediction"
                blurb="The prediction is written now, immutably, before results exist. That discipline is the whole moat — the scorecard only works because nobody can edit history."
              >
                <form className="space-y-3" onSubmit={(e) => void submitClip(e)}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className={labelCls} htmlFor="clip-ep">Episode</label>
                      <select id="clip-ep" className={inputCls} value={clipForm.episodeId} onChange={(e) => setClipForm({ ...clipForm, episodeId: e.target.value })}>
                        {episodes.map((ep) => (
                          <option key={ep.id} value={ep.id}>{ep.title}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="clip-title">Clip title</label>
                      <input id="clip-title" className={inputCls} required value={clipForm.title} onChange={(e) => setClipForm({ ...clipForm, title: e.target.value })} placeholder="The deploy is the demo" />
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="clip-start">Start (mm:ss or sec)</label>
                      <input id="clip-start" className={inputCls} required value={clipForm.start} onChange={(e) => setClipForm({ ...clipForm, start: e.target.value })} placeholder="12:04" />
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="clip-end">End (mm:ss or sec)</label>
                      <input id="clip-end" className={inputCls} required value={clipForm.end} onChange={(e) => setClipForm({ ...clipForm, end: e.target.value })} placeholder="12:46" />
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="clip-topics">Topic tags (comma-separated)</label>
                      <input id="clip-topics" className={inputCls} value={clipForm.topics} onChange={(e) => setClipForm({ ...clipForm, topics: e.target.value })} placeholder="agents, demos" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className={labelCls} htmlFor="clip-predret">Pred. retention %</label>
                        <input id="clip-predret" className={inputCls} inputMode="decimal" value={clipForm.predRetention} onChange={(e) => setClipForm({ ...clipForm, predRetention: e.target.value })} placeholder="72" />
                      </div>
                      <div>
                        <label className={labelCls} htmlFor="clip-predscore">Pred. score 0–100</label>
                        <input id="clip-predscore" className={inputCls} inputMode="decimal" value={clipForm.predScore} onChange={(e) => setClipForm({ ...clipForm, predScore: e.target.value })} placeholder="88" />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="clip-hook">Chosen hook (speaker’s own words)</label>
                      <input id="clip-hook" className={inputCls} value={clipForm.hookText} onChange={(e) => setClipForm({ ...clipForm, hookText: e.target.value })} placeholder="Nobody believes the demo. They believe the deploy." />
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="clip-hooktype">Hook type</label>
                      <select id="clip-hooktype" className={inputCls} value={clipForm.hookType} onChange={(e) => setClipForm({ ...clipForm, hookType: e.target.value })}>
                        <option>bold claim</option>
                        <option>contrarian</option>
                        <option>question</option>
                        <option>number/result</option>
                        <option>story open</option>
                        <option>mistake warning</option>
                      </select>
                    </div>
                  </div>
                  <button type="submit" className={btnPrimary} disabled={clipBusy || episodes.length === 0}>
                    {clipBusy ? "Logging…" : "Log clip + prediction"}
                  </button>
                </form>
              </Panel>

              <Panel title="Clip ledger" blurb="Predicted vs actual, newest first. Results append — pull from YouTube where connected, enter manually otherwise.">
                {loading ? (
                  <p className="text-sm text-fog">Loading ledger…</p>
                ) : rows.length === 0 ? (
                  <p className="text-sm text-fog">No clips logged in this workspace yet. Ingest an episode above, then log the first clip.</p>
                ) : (
                  <ul className="divide-y divide-hairline">
                    {rows.map((row) => {
                      const snap = row.latestSnapshot;
                      return (
                        <li key={row.clip.id} className="py-5 first:pt-0 last:pb-0">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <p className="font-bold leading-snug">
                                <span className="text-fog">#{row.predictedRank}</span> {row.clip.title}
                              </p>
                              <p className="mt-1 text-sm text-fog">
                                {row.episodeTitle} · {FORMAT_LABEL[row.formatProfile]} · {secToClock(row.clip.startSec)}–{secToClock(row.clip.endSec)} ({row.clip.durationSec}s)
                                {row.clip.topicTags.length > 0 && <> · {row.clip.topicTags.join(", ")}</>}
                              </p>
                              {row.chosenHook && (
                                <p className="mt-1 text-sm text-fog">Hook ({row.chosenHook.hookType}): “{row.chosenHook.text}”</p>
                              )}
                              <p className="mt-1 text-xs text-fog">
                                Rubric {row.prediction?.rubricVersion ?? "—"} · snapshot source: {snap?.source ?? "—"}
                                {row.snapshotCount > 1 && ` · ${row.snapshotCount} snapshots`}
                              </p>
                            </div>
                            <div className="flex flex-col items-end gap-1.5">
                              <span className="font-display-serif text-xl leading-none">
                                {row.clip.predictedRetentionPct}% <span className="text-fog">→</span>{" "}
                                {snap?.retentionPct != null ? `${snap.retentionPct}%` : "—"}
                              </span>
                              {deltaPill(row.retentionDelta)}
                              {snap?.views != null && <span className="text-xs text-fog">{snap.views.toLocaleString()} views</span>}
                            </div>
                          </div>
                          <RowActions row={row} onDone={() => void reload()} toast={showToast} />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Panel>

              {audit.length > 0 && (
                <Panel title="Audit trail" blurb="Operator actions, logged as first-class training signal (F4.6).">
                  <ul className="space-y-2.5">
                    {audit.map((a) => (
                      <li key={a.id} className="text-sm leading-relaxed text-fog">
                        <span className="font-semibold text-ivory">{a.action}</span> — {a.detail}{" "}
                        <span className="text-xs">· {new Date(a.createdAt).toLocaleString()}</span>
                      </li>
                    ))}
                  </ul>
                </Panel>
              )}
            </div>
          </>
        )}
      </main>
      <Toast message={toast} />
    </div>
  );
}
