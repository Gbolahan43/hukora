"use client";

/** Projects grid (app shell) — sample projects with workflow status.
 *  Demonstrates loading skeleton, empty and error demo states (?demo=). */
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getClips, getLiveEpisodes, getLiveWorkspaces, getProjects, ingestEpisode } from "@/lib/api";
import type { EpisodeWithCounts, Workspace } from "@/lib/ledger-types";
import type { Clip, ProjectSummary } from "@/lib/mock-data";
import { MiniPoster } from "../../components/MiniPoster";
import { Toast } from "../../components/shared";
import { cn } from "../../components/cn";
import { CardsSkeleton, EmptyState, ErrorState, PageHeader, useDemoParam } from "../components";

const WORKFLOW_STYLES: Record<ProjectSummary["workflow"], string> = {
  Reviewing: "bg-ivory text-night",
  Scheduled: "bg-signal-dark text-white",
  Learning: "bg-emerald-400/15 text-emerald-400",
};

function ProjectsInner() {
  const demo = useDemoParam();
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<"loading" | "error" | "ready">("loading");
  const [summaries, setSummaries] = useState<ProjectSummary[]>([]);
  const [topClips, setTopClips] = useState<Record<string, Clip>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [showIngest, setShowIngest] = useState(false);
  const [liveEps, setLiveEps] = useState<EpisodeWithCounts[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [ingestForm, setIngestForm] = useState({ workspaceId: "", title: "", sourceUrl: "", formatProfile: "two-person" as "two-person" | "talking-head" | "screen", durationMin: "", rightsBasis: "", rightsProofNote: "", attested: false });
  const [ingestBusy, setIngestBusy] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3600);
  }, []);

  const load = useCallback(async () => {
    setState("loading");
    try {
      if (demo === "error") throw new Error("Simulated fetch failure (demo=error).");
      const list = await getProjects();
      setSummaries(demo === "empty" ? [] : list);
      const usable = demo === "empty" ? [] : list;
      const tops: Record<string, Clip> = {};
      await Promise.all(
        usable.map(async (s) => {
          const clips = await getClips(s.project.id);
          if (clips[0]) tops[s.project.id] = clips[0];
        }),
      );
      setTopClips(tops);
      setState("ready");
      try {
        const [wss, eps] = await Promise.all([getLiveWorkspaces(), getLiveEpisodes()]);
        setWorkspaces(wss);
        setLiveEps(eps.filter((e) => e.origin === "ingest"));
        setIngestForm((f) => ({ ...f, workspaceId: f.workspaceId || wss.find((w) => w.id === "ws-demo-sample")?.id || wss[0]?.id || "" }));
      } catch {
        /* live ledger optional in prototype */
      }
    } catch {
      setState("error");
    }
  }, [demo]);

  useEffect(() => {
    void load();
  }, [load]);

  const retry = useCallback(() => {
    if (demo !== null) router.replace(pathname);
    else void load();
  }, [demo, pathname, router, load]);

  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 py-10 sm:px-8">
      <PageHeader
        eyebrow="PROJECTS"
        title="Your episodes"
        body="One long video becomes a ranked week. Open a project to review its clips — episodes you ingest here land in the live ledger below the sample set."
      >
        <button
          type="button"
          aria-expanded={showIngest}
          onClick={() => setShowIngest((v) => !v)}
          className="min-h-11 rounded-full bg-signal px-5 text-sm font-bold text-white transition-colors duration-200 hover:bg-signal-ink"
        >
          {showIngest ? "Close" : "New project"}
        </button>
      </PageHeader>

      {showIngest && (
        <form
          className="mt-8 rounded-3xl bg-night-2 p-6 ring-1 ring-hairline sm:p-8"
          aria-label="Ingest a new episode"
          onSubmit={(e) => {
            e.preventDefault();
            void (async () => {
              if (!ingestForm.rightsBasis || !ingestForm.attested) {
                showToast("Rights first: pick a basis and tick the attestation. No source, no render.");
                return;
              }
              setIngestBusy(true);
              try {
                const ep = await ingestEpisode({
                  workspaceId: ingestForm.workspaceId,
                  title: ingestForm.title,
                  sourceUrl: ingestForm.sourceUrl || undefined,
                  formatProfile: ingestForm.formatProfile,
                  durationSec: ingestForm.durationMin ? Math.round(Number(ingestForm.durationMin) * 60) : undefined,
                  rightsBasis: ingestForm.rightsBasis,
                  rightsProofNote: ingestForm.rightsProofNote || undefined,
                  attested: ingestForm.attested,
                });
                showToast(`Ingested “${ep.title}” into the live ledger.`);
                const eps = await getLiveEpisodes();
                setLiveEps(eps.filter((x) => x.origin === "ingest"));
                setIngestForm((f) => ({ ...f, title: "", sourceUrl: "", durationMin: "" }));
                setShowIngest(false);
              } catch (err) {
                showToast(err instanceof Error ? err.message : "Ingest failed.");
              } finally {
                setIngestBusy(false);
              }
            })();
          }}
        >
          <h2 className="font-display-serif text-2xl">New episode — ingest</h2>
          <p className="mt-1.5 max-w-[62ch] text-sm leading-relaxed text-fog">
            Paste a YouTube link or name the file, pick the format profile — Hukora probes it and queues the
            transcript. Full ingest with transcript lives in the operator console.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[11px] font-bold tracking-[0.16em] text-fog" htmlFor="np-ws">Workspace</label>
              <select id="np-ws" required className="w-full rounded-xl bg-night px-3.5 py-2.5 text-sm text-ivory ring-1 ring-hairline focus:outline-none focus:ring-ivory/60" value={ingestForm.workspaceId} onChange={(e) => setIngestForm({ ...ingestForm, workspaceId: e.target.value })}>
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-bold tracking-[0.16em] text-fog" htmlFor="np-title">Episode title</label>
              <input id="np-title" required className="w-full rounded-xl bg-night px-3.5 py-2.5 text-sm text-ivory ring-1 ring-hairline placeholder:text-fog/60 focus:outline-none focus:ring-ivory/60" value={ingestForm.title} onChange={(e) => setIngestForm({ ...ingestForm, title: e.target.value })} placeholder="Ep. 26 — …" />
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-bold tracking-[0.16em] text-fog" htmlFor="np-url">YouTube URL or file name</label>
              <input id="np-url" className="w-full rounded-xl bg-night px-3.5 py-2.5 text-sm text-ivory ring-1 ring-hairline placeholder:text-fog/60 focus:outline-none focus:ring-ivory/60" value={ingestForm.sourceUrl} onChange={(e) => setIngestForm({ ...ingestForm, sourceUrl: e.target.value })} placeholder="https://youtube.com/watch?v=…" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-[11px] font-bold tracking-[0.16em] text-fog" htmlFor="np-fmt">Format</label>
                <select id="np-fmt" className="w-full rounded-xl bg-night px-3.5 py-2.5 text-sm text-ivory ring-1 ring-hairline focus:outline-none focus:ring-ivory/60" value={ingestForm.formatProfile} onChange={(e) => setIngestForm({ ...ingestForm, formatProfile: e.target.value as typeof ingestForm.formatProfile })}>
                  <option value="two-person">Two-person</option>
                  <option value="talking-head">Talking-head</option>
                  <option value="screen">Screen</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-[11px] font-bold tracking-[0.16em] text-fog" htmlFor="np-dur">Minutes</label>
                <input id="np-dur" inputMode="decimal" className="w-full rounded-xl bg-night px-3.5 py-2.5 text-sm text-ivory ring-1 ring-hairline placeholder:text-fog/60 focus:outline-none focus:ring-ivory/60" value={ingestForm.durationMin} onChange={(e) => setIngestForm({ ...ingestForm, durationMin: e.target.value })} placeholder="45" />
              </div>
            </div>
          </div>
          <div className="mt-5 grid gap-3 rounded-2xl bg-night p-4 ring-1 ring-hairline sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[11px] font-bold tracking-[0.16em] text-signal" htmlFor="np-rights">Rights basis (required)</label>
              <select id="np-rights" className="w-full rounded-xl bg-night-2 px-3.5 py-2.5 text-sm text-ivory ring-1 ring-hairline focus:outline-none focus:ring-ivory/60" value={ingestForm.rightsBasis} onChange={(e) => setIngestForm({ ...ingestForm, rightsBasis: e.target.value })}>
                <option value="" disabled>Select basis…</option>
                <option value="recorded-by-me">I recorded / own this video</option>
                <option value="written-permission">Owner gave written permission</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-bold tracking-[0.16em] text-fog" htmlFor="np-proof">Proof note (optional)</label>
              <input id="np-proof" className="w-full rounded-xl bg-night-2 px-3.5 py-2.5 text-sm text-ivory ring-1 ring-hairline placeholder:text-fog/60 focus:outline-none focus:ring-ivory/60" value={ingestForm.rightsProofNote} onChange={(e) => setIngestForm({ ...ingestForm, rightsProofNote: e.target.value })} placeholder="e.g. permission email, 2026-12-20" />
            </div>
            <label className="flex items-center gap-2.5 text-sm text-fog sm:col-span-2">
              <input type="checkbox" className="h-4 w-4 accent-[#FF3B1F]" checked={ingestForm.attested} onChange={(e) => setIngestForm({ ...ingestForm, attested: e.target.checked })} />
              I attest the basis above is accurate. <span className="font-semibold text-ivory">No source, no render.</span>
            </label>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="submit" disabled={ingestBusy} className="min-h-11 rounded-full bg-signal px-5 text-sm font-bold text-white transition-colors duration-200 hover:bg-signal-ink disabled:opacity-50">
              {ingestBusy ? "Ingesting…" : "Ingest episode"}
            </button>
            <p className="text-xs text-fog">Plan length caps apply — over-cap uploads are blocked with an upgrade path.</p>
          </div>
        </form>
      )}

      {liveEps.length > 0 && (
        <section aria-label="Live ledger episodes" className="mt-10">
          <h2 className="font-display-serif text-2xl">From the live ledger</h2>
          <ul className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {liveEps.map((ep) => (
              <li key={ep.id}>
                <article className="flex h-full flex-col rounded-3xl bg-night-2 p-5 ring-1 ring-hairline transition-all duration-200 hover:ring-ivory/25">
                  <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden rounded-2xl bg-night" aria-hidden="true">
                    <svg viewBox="0 0 24 24" className="h-12 w-12" aria-hidden="true"><circle cx="12" cy="12" r="8.6" fill="none" stroke="#F4EFE6" strokeWidth="1.7" /><polygon points="10.2,8.6 16,12 10.2,15.4" fill="#FF3B1F" /></svg>
                    {ep.durationSec ? (
                      <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-xs font-bold text-white">{Math.round(ep.durationSec / 60)} min</span>
                    ) : null}
                    <span className="absolute right-3 top-3 rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-bold text-emerald-400">Live</span>
                  </div>
                  <p className="mt-5 text-xs font-bold tracking-[0.18em] text-signal">{ep.formatProfile.toUpperCase()}</p>
                  <h3 className="mt-1.5 font-display-serif text-[22px] leading-snug">{ep.title}</h3>
                  <p className="mt-1 text-sm text-fog">{ep.sourceType === "youtube" && ep.youtubeVideoId ? `YouTube ${ep.youtubeVideoId}` : ep.fileName ?? ep.sourceUrl ?? "Direct ingest"} · {ep.status}</p>
                  <p className="mt-3 text-sm text-fog">{ep.clipCount} clips logged · {ep.segmentCount} transcript segments</p>
                  <div className="mt-auto pt-6">
                    <a href="/ops" className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-ivory px-5 text-sm font-bold text-night transition-colors duration-200 hover:bg-ivory/85">
                      Open in operator console
                    </a>
                    <a href={`/app/episodes/${ep.id}`} className="mt-2.5 inline-block text-sm font-semibold text-fog transition-colors hover:text-ivory">
                      Open transcript editor →
                    </a>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-10">
        {state === "loading" && <CardsSkeleton count={3} />}
        {state === "error" && <ErrorState onRetry={retry} />}
        {state === "ready" && summaries.length === 0 && (
          <EmptyState
            title="No projects yet"
            body="Upload a long video and Hukora will turn it into a ranked week of Shorts — clips, hooks and safety checks included."
            actionLabel="See the sample project"
            onAction={() => router.push("/app")}
          />
        )}
        {state === "ready" && summaries.length > 0 && (
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {summaries.map((s) => {
              const top = topClips[s.project.id];
              return (
                <li key={s.project.id}>
                  <article className="flex h-full flex-col rounded-3xl bg-night-2 p-5 ring-1 ring-hairline transition-all duration-200 hover:ring-ivory/25">
                    <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-night-2" aria-hidden="true">
                      {top && <MiniPoster clip={top} />}
                      <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-xs font-bold text-white">
                        {s.project.durationMin} min
                      </span>
                      {s.hasRiskFlag && (
                        <span className="absolute right-3 top-3 rounded-full bg-amber-400/15 px-2.5 py-1 text-xs font-bold text-amber-400">
                          Safety flag
                        </span>
                      )}
                    </div>
                    <p className="mt-5 text-xs font-bold tracking-[0.18em] text-signal">{s.project.episode.toUpperCase()}</p>
                    <h2 className="mt-1.5 font-display-serif text-[22px] leading-snug">{s.project.title}</h2>
                    <p className="mt-1 text-sm text-fog">{s.project.guest} · {s.project.format}</p>
                    <p className="mt-3 text-sm text-fog">
                      {s.clipCount} clips · {s.reviewedCount}/{s.clipCount} reviewed · updated {s.updatedLabel.toLowerCase()}
                    </p>
                    <p className="mt-1 truncate text-sm text-fog">
                      Top clip: <span className="font-semibold text-ivory">“{s.topClipTitle}”</span>
                    </p>
                    <div className="mt-auto flex items-center gap-2.5 pt-6">
                      <a
                        href={`/app?project=${s.project.id}&clip=${s.firstClipId}`}
                        className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-ivory px-5 text-sm font-bold text-night transition-colors duration-200 hover:bg-ivory/85"
                      >
                        Open review
                      </a>
                      <span className={cn("inline-flex min-h-11 items-center rounded-full px-3.5 text-xs font-bold", WORKFLOW_STYLES[s.workflow])}>
                        {s.workflow}
                      </span>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <Toast message={toast} />
    </main>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-[1200px] px-5 py-10 sm:px-8"><CardsSkeleton count={3} /></main>}>
      <ProjectsInner />
    </Suspense>
  );
}
