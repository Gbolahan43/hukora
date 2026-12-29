"use client";

/**
 * Clip review — Screening Room layout (hybrid choice) in Editorial light theme.
 * One clip large at centre, filmstrip below, details on demand, keyboard-driven.
 * Hook scores are labelled in plain words; the top-scoring hook is preselected.
 * Gentle states only — no cursor effects or smooth-scroll overrides in the app.
 */
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getClips, getProject, selectHook, updateClipStatus } from "@/lib/api";
import { SAMPLE_PROJECT, checksForClip, type Clip, type ClipStatus, type Project } from "@/lib/mock-data";
import { ClipFrame } from "../components/ClipFrame";
import { AudioCompare, SafetyList, StatusPill, Toast, hookScoreWord, topHookId } from "../components/shared";
import { cn, fmtDuration } from "../components/cn";

const PIPELINE = ["Upload", "Clean", "Clips", "Hooks", "Check", "Learn"];

function ReviewScreen() {
  const [project, setProject] = useState<Project>(SAMPLE_PROJECT);
  const [clips, setClips] = useState<Clip[]>([]);
  const [idx, setIdx] = useState(0);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [audioAfter, setAudioAfter] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3600);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const projectId = params.get("project") ?? SAMPLE_PROJECT.id;
    getProject(projectId).then(setProject).catch(() => undefined);
    getClips(projectId)
      .then((data) => {
        // preselect the top-scoring hook on every clip
        const preselected = data.map((c) => ({ ...c, selectedHookId: topHookId(c) }));
        setClips(preselected);
        const wanted = params.get("clip");
        const at = preselected.findIndex((c) => c.id === wanted);
        if (at >= 0) setIdx(at);
      })
      .catch(() => undefined);
    if (window.matchMedia("(min-width: 1024px)").matches) setDetailsOpen(true);
  }, []);

  const clip = clips[idx];
  const reviewed = useMemo(() => clips.filter((c) => c.status !== "pending").length, [clips]);
  const selectedHook = useMemo(
    () => clip?.hooks.find((h) => h.id === clip.selectedHookId) ?? clip?.hooks[0],
    [clip],
  );
  const topId = clip ? topHookId(clip) : null;

  const applyStatus = useCallback(
    async (clipId: string, status: ClipStatus, advance: boolean) => {
      try {
        const updated = await updateClipStatus(clipId, status);
        setClips((prev) => prev.map((c) => (c.id === clipId ? { ...c, status: updated.status } : c)));
        const label = status === "accepted" ? "accepted" : status === "rejected" ? "rejected" : "marked for edit";
        showToast(`Clip ${clips[idx]?.rank ?? ""} ${label}.`);
        if (advance) {
          const next = clips.findIndex((c, i) => i > idx && c.status === "pending");
          const wrap = next === -1 ? clips.findIndex((c) => c.status === "pending") : next;
          if (wrap >= 0) setIdx(wrap);
        }
      } catch {
        showToast("Could not update — please try again.");
      }
    },
    [clips, idx, showToast],
  );

  const chooseHook = useCallback(
    async (clipId: string, hookId: string) => {
      try {
        await selectHook(clipId, hookId);
        setClips((prev) => prev.map((c) => (c.id === clipId ? { ...c, selectedHookId: hookId } : c)));
      } catch {
        showToast("Could not change the hook — please try again.");
      }
    },
    [showToast],
  );

  const openEditor = useCallback(() => {
    setDetailsOpen(true);
    setTimeout(() => document.getElementById(`hook-${clip?.id}-A`)?.focus(), 80);
  }, [clip?.id]);

  useEffect(() => {
    if (!clip) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (e.key === "ArrowRight") setIdx((i) => (i + 1) % clips.length);
      else if (e.key === "ArrowLeft") setIdx((i) => (i - 1 + clips.length) % clips.length);
      else if (k === "a") void applyStatus(clip.id, "accepted", true);
      else if (k === "r") void applyStatus(clip.id, "rejected", true);
      else if (k === "e") openEditor();
      else if (k === "d") setDetailsOpen((o) => !o);
      else if (["1", "2", "3"].includes(k)) {
        const h = clip.hooks[Number(k) - 1];
        if (h) void chooseHook(clip.id, h.id);
      } else if (e.key === " ") { e.preventDefault(); setPlaying((p) => !p); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [clip, clips.length, applyStatus, chooseHook, openEditor]);

  const restart = () => {
    setClips((prev) => prev.map((c) => ({ ...c, status: "pending" as ClipStatus, selectedHookId: topHookId(c) })));
    setIdx(0);
    showToast("Demo reset — sample clips are back to unreviewed, top hooks preselected.");
  };

  const checks = clip ? checksForClip(clip) : [];
  const isAfter = clip ? (audioAfter[clip.id] ?? true) : true;

  return (
    <div className="bg-night text-ivory">
      {clips.length === 0 ? (
        <main className="mx-auto w-full max-w-[1600px] px-5 py-10 sm:px-10" aria-live="polite" aria-label="Loading your week">
          <div aria-hidden="true" className="mx-auto w-full max-w-md">
            <div className="animate-pulse rounded-3xl bg-ivory/10" style={{ aspectRatio: "9/16", maxHeight: "52vh" }} />
            <div className="mt-6 h-4 w-2/3 animate-pulse rounded-lg bg-ivory/10" />
            <div className="mt-2.5 h-3 w-1/2 animate-pulse rounded-lg bg-ivory/10" />
          </div>
          <p className="mt-8 text-center text-sm font-semibold text-fog">Loading your week — fetching clips and hooks…</p>
        </main>
      ) : (
        <main>
          <div
            className={cn(
              "mx-auto grid w-full max-w-[1600px] lg:grid-cols-[208px_minmax(0,1fr)]",
              detailsOpen && "lg:grid-cols-[208px_minmax(0,1fr)_380px]",
            )}
          >
            {/* left rail */}
            <aside className="hidden border-r border-hairline px-5 py-7 lg:block" aria-label="Project progress">
              <p className="text-xs font-bold tracking-[0.2em] text-fog">THIS EPISODE</p>
              <p className="mt-3 text-sm font-semibold leading-snug">{project.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-fog">{project.episode}</p>
              <p className="mt-1 text-xs leading-relaxed text-fog">{project.guest} · {project.durationMin} min · {project.format}</p>

              <p className="mt-8 text-xs font-bold tracking-[0.2em] text-fog">PIPELINE</p>
              <ol className="mt-3 space-y-2.5">
                {PIPELINE.map((s, i) => (
                  <li key={s} className={cn("flex items-center gap-2.5 text-sm", i < 5 ? "text-ivory" : "text-fog")}>
                    <span className={cn("flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold", i < 5 ? "bg-emerald-400 text-night" : "bg-ivory/10 text-fog")} aria-hidden="true">
                      {i < 5 ? "✓" : i + 1}
                    </span>
                    {s}
                    {i === 5 && <span className="text-xs text-fog">— after posting</span>}
                  </li>
                ))}
              </ol>

              <div className="mt-10">
                <p className="text-xs font-bold tracking-[0.2em] text-fog">REVIEWED</p>
                <p className="mt-2 text-2xl font-extrabold">{reviewed}<span className="text-base font-semibold text-fog"> / {clips.length}</span></p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ivory/10" role="progressbar" aria-valuenow={reviewed} aria-valuemax={clips.length} aria-label="Clips reviewed">
                  <div className="h-full rounded-full bg-signal transition-[width] duration-400 ease-out" style={{ width: `${clips.length ? (reviewed / clips.length) * 100 : 0}%` }} />
                </div>
                {reviewed === clips.length && (
                  <p className="mt-3 text-xs leading-relaxed text-emerald-400">Week complete. These clips are ready to schedule.</p>
                )}
              </div>
            </aside>

            {/* centre stage */}
            <section className="px-5 py-7 sm:px-10" aria-label="Clip review">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-0">
                  <h1 ref={headingRef} tabIndex={-1} className="truncate font-display-serif text-3xl leading-tight outline-none sm:text-4xl">
                    {clip?.title}
                  </h1>
                  <p className="mt-1.5 text-sm text-fog">
                    Clip {clip?.rank} of {clips.length} · starts {clip?.startTime} · {clip && fmtDuration(clip.durationSec)} · {clip?.hookType} · Expected retention ≈ {clip?.expectedRetention}%
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {clip && <StatusPill status={clip.status} />}
                  <button
                    type="button"
                    onClick={() => setDetailsOpen((o) => !o)}
                    aria-expanded={detailsOpen}
                    className="min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-hairline transition-all duration-200 hover:ring-ivory"
                  >
                    {detailsOpen ? "Hide details" : "Details"}
                  </button>
                </div>
              </div>

              <p className="mt-4 text-sm text-fog lg:hidden">
                {project.title} · {project.episode}
              </p>

              {clip && selectedHook && (
                <div className="mt-6 flex justify-center">
                  <div style={{ width: "min(360px, 88vw, 34vh)" }}>
                    <ClipFrame
                      key={clip.id}
                      clip={clip}
                      hookText={selectedHook.text}
                      audioAfter={isAfter}
                      playing={playing}
                      onTogglePlay={() => setPlaying((p) => !p)}
                      className="shadow-xl shadow-black/50 ring-hairline"
                    />
                  </div>
                </div>
              )}

              <div className="mx-auto mt-6 flex w-full max-w-md items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => clip && void applyStatus(clip.id, "accepted", true)}
                  className="min-h-11 flex-1 rounded-full bg-signal px-5 text-sm font-bold text-white transition-colors duration-200 hover:bg-signal-ink"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={openEditor}
                  className="min-h-11 flex-1 rounded-full px-5 text-sm font-semibold ring-1 ring-hairline transition-all duration-200 hover:ring-ivory"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => clip && void applyStatus(clip.id, "rejected", true)}
                  className="min-h-11 flex-1 rounded-full px-5 text-sm font-semibold text-fog transition-colors duration-200 hover:text-red-400"
                >
                  Reject
                </button>
              </div>

              <p className="mt-4 hidden text-center text-xs text-fog lg:block">
                ← → navigate · <b className="text-ivory">A</b> accept · <b className="text-ivory">R</b> reject · <b className="text-ivory">E</b> edit hooks · <b className="text-ivory">1–3</b> hooks · <b className="text-ivory">D</b> details · <b className="text-ivory">Space</b> play
              </p>
              <p className="mt-3 text-center text-xs text-fog lg:hidden">Tap a filmstrip frame to switch clips. Sample data.</p>
            </section>

            {/* details panel */}
            {detailsOpen && clip && selectedHook && (
              <aside className="scroll-slim border-t border-hairline bg-night-2 px-6 py-7 lg:sticky lg:top-16 lg:max-h-[calc(100vh-64px)] lg:overflow-y-auto lg:border-l lg:border-t-0" aria-label="Clip details">
                <div className="space-y-8">
                  <section>
                    <h2 className="text-xs font-bold tracking-[0.2em] text-fog">WHY THIS CLIP</h2>
                    <ul className="mt-3 space-y-2">
                      {clip.whyThisClip.map((r) => (
                        <li key={r} className="flex gap-2.5 text-sm leading-relaxed text-ivory/85">
                          <span aria-hidden="true" className="mt-[9px] h-1.5 w-1.5 flex-none rounded-full bg-signal" />
                          {r}
                        </li>
                      ))}
                    </ul>
                    <blockquote className="mt-4 rounded-r-xl border-l-2 border-signal bg-night px-4 py-3 text-sm italic leading-relaxed text-ivory/85">
                      {clip.transcriptExcerpt}
                    </blockquote>
                  </section>

                  <section>
                    <h2 className="text-xs font-bold tracking-[0.2em] text-fog">EXPECTED RETENTION</h2>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="font-display-serif text-4xl tabular-nums">{clip.expectedRetention}%</span>
                      <span className="text-sm text-fog">prediction</span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-ivory/10" role="img" aria-label={`Predicted retention ${clip.expectedRetention} percent`}>
                      <div className="h-full rounded-full bg-ivory transition-[width] duration-400 ease-out" style={{ width: `${clip.expectedRetention}%` }} />
                    </div>
                    <p className="mt-2.5 text-xs leading-relaxed text-fog">
                      Ranked by this number across the week. Hukora compares it with the real curve after posting.
                    </p>
                  </section>

                  <section>
                    <h2 className="text-xs font-bold tracking-[0.2em] text-fog">HOOK OPTIONS</h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-fog">
                      In the speaker&rsquo;s own words. The strongest is preselected — the caption preview follows your pick.
                    </p>
                    <div className="mt-3 space-y-2.5" role="radiogroup" aria-label="Hook options">
                      {clip.hooks.map((h) => {
                        const active = h.id === clip.selectedHookId;
                        const isTop = h.id === topId;
                        return (
                          <button
                            key={h.id}
                            id={`hook-${clip.id}-${h.label}`}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => void chooseHook(clip.id, h.id)}
                            className={cn(
                              "min-h-11 w-full rounded-2xl p-4 text-left ring-1 transition-all duration-200 ease-out",
                              active ? "bg-ivory text-night ring-ivory" : "bg-night ring-hairline hover:ring-ivory/35",
                            )}
                          >
                            <span className="flex items-center justify-between gap-2">
                              <span className={cn("flex h-6 w-6 flex-none items-center justify-center rounded-full text-xs font-bold", active ? "bg-signal-dark text-white" : "bg-ivory/10 text-fog")}>
                                {h.label}
                              </span>
                              <span className={cn("text-xs font-semibold", active ? "text-night/60" : "text-fog")}>
                                {isTop ? "Top pick · " : ""}{hookScoreWord(h.predictedScore)}
                              </span>
                            </span>
                            <span className="mt-2.5 block text-[15px] font-bold leading-snug">“{h.text}”</span>
                            <span className={cn("mt-1.5 block text-xs leading-relaxed", active ? "text-night/60" : "text-fog")}>{h.reason}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section>
                    <h2 className="text-xs font-bold tracking-[0.2em] text-fog">AUDIO CLEANUP</h2>
                    <div className="mt-3">
                      <AudioCompare clip={clip} after={isAfter} onChange={(v) => setAudioAfter((m) => ({ ...m, [clip.id]: v }))} />
                    </div>
                  </section>

                  <section>
                    <h2 className="text-xs font-bold tracking-[0.2em] text-fog">SAFETY CHECK</h2>
                    <div className="mt-3">
                      <SafetyList checks={checks} />
                    </div>
                    {clip.musicRisk && (
                      <p className="mt-4 rounded-xl bg-amber-400/15 px-4 py-3 text-[13px] leading-relaxed text-ivory">
                        <b>Flagged before posting:</b> {clip.musicRiskNote}
                      </p>
                    )}
                  </section>
                </div>
              </aside>
            )}
          </div>

          {/* filmstrip */}
          <section className="border-t border-hairline px-5 py-6 sm:px-10" aria-label="This week's clips">
            <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-4">
              <h2 className="text-sm font-bold tracking-wide">
                This week <span className="ml-2 text-xs font-medium text-fog">{reviewed} of {clips.length} reviewed</span>
              </h2>
              <button type="button" onClick={restart} className="min-h-11 text-xs font-semibold text-fog underline decoration-ivory/25 underline-offset-4 transition-colors hover:text-ivory">
                Restart demo
              </button>
            </div>
            <ul className="scroll-slim mx-auto mt-4 flex w-full max-w-[1600px] snap-x gap-3 overflow-x-auto pb-3">
              {clips.map((c, i) => {
                const active = i === idx;
                return (
                  <li key={c.id} className="snap-start">
                    <button
                      type="button"
                      onClick={() => { setIdx(i); setPlaying(false); }}
                      aria-pressed={active}
                      aria-label={`Clip ${c.rank}: ${c.title}, ${fmtDuration(c.durationSec)}, status ${c.status}`}
                      className={cn(
                        "group relative w-28 overflow-hidden rounded-xl text-left ring-2 transition-all duration-200 ease-out sm:w-32",
                        active ? "ring-signal" : "ring-hairline hover:ring-ivory/30",
                        c.status === "rejected" && "opacity-55",
                      )}
                    >
                      <span className="relative block aspect-[9/16] bg-night-2">
                        <svg viewBox="0 0 360 640" className="absolute inset-0 h-full w-full" aria-hidden="true">
                          <rect width="360" height="640" fill="#17171C" />
                          <circle cx={90 + ((c.posterSeed * 29) % 180)} cy={140} r={95} fill="#F8F8F6" opacity={0.06} />
                          <rect x={106} y={238} width={24} height={124} fill="#0A0A0C" />
                          <path d="M44 482 L62 372 Q116 318 170 372 L188 482 Z" fill="#0A0A0C" />
                          <circle cx={116} cy={230} r={31} fill="#0A0A0C" stroke="#FFFFFF" strokeOpacity={0.16} strokeWidth={2} />
                          <rect x={226} y={228} width={22} height={114} fill="#0A0A0C" />
                          <path d="M172 482 L188 366 Q237 314 286 366 L302 482 Z" fill="#0A0A0C" />
                          <circle cx={237} cy={220} r={29} fill="#0A0A0C" stroke="#FFFFFF" strokeOpacity={0.16} strokeWidth={2} />
                        </svg>
                        <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-xs font-bold text-white">
                          #{String(c.rank).padStart(2, "0")}
                        </span>
                        {c.musicRisk && (
                          <span className="absolute right-2 top-2 rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-bold text-amber-400">Risk</span>
                        )}
                        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2.5 pb-2 pt-8 text-xs font-semibold text-white">
                          {fmtDuration(c.durationSec)}
                        </span>
                      </span>
                    </button>
                    <p className={cn("mt-2 w-28 truncate text-xs font-medium sm:w-32", c.status === "rejected" ? "text-fog line-through" : "text-ivory/85")}>
                      {c.title}
                    </p>
                    <p className="text-xs text-fog">
                      {c.status === "accepted" ? "Accepted" : c.status === "rejected" ? "Rejected" : c.status === "edit-requested" ? "Edit requested" : "To review"}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        </main>
      )}
      <Toast message={toast} />
    </div>
  );
}

export default function ReviewPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-night px-5 py-24 text-center text-sm font-semibold text-fog">Loading your week…</div>}>
      <ReviewScreen />
    </Suspense>
  );
}
