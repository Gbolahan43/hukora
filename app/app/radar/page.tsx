"use client";

import { useEffect, useState } from "react";
import { createTrend, getDigest, getLiveEpisodes, linkTrend, listTrends, type DigestData } from "@/lib/api";
import type { EpisodeWithCounts, TrendRecord } from "@/lib/ledger-types";
import { cn } from "../../components/cn";

const WS = "ws-demo-sample";
const inputCls =
  "rounded-xl bg-night px-3 py-2 text-ivory ring-1 ring-hairline outline-none placeholder:text-fog/60 focus:ring-fog";

export default function RadarPage() {
  const [trends, setTrends] = useState<TrendRecord[]>([]);
  const [episodes, setEpisodes] = useState<EpisodeWithCounts[]>([]);
  const [title, setTitle] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [note, setNote] = useState("");
  const [tags, setTags] = useState("");
  const [linkFor, setLinkFor] = useState<Record<string, string>>({});
  const [digest, setDigest] = useState<DigestData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    try {
      const [t, eps] = await Promise.all([listTrends(WS), getLiveEpisodes(WS)]);
      setTrends(t);
      setEpisodes(eps);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load Radar.");
    }
  }

  useEffect(() => { void reload(); }, []);

  async function capture(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await createTrend({
        workspaceId: WS,
        title: title.trim(),
        sourceUrl: sourceUrl.trim() || undefined,
        note: note.trim() || undefined,
        tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
      });
      setTitle(""); setSourceUrl(""); setNote(""); setTags("");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t capture trend.");
    } finally {
      setBusy(false);
    }
  }

  async function link(trend: TrendRecord) {
    const episodeId = linkFor[trend.id] ?? episodes[0]?.id;
    if (!episodeId) return;
    setBusy(true);
    try {
      await linkTrend(trend.id, episodeId);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t link trend.");
    } finally {
      setBusy(false);
    }
  }

  async function loadDigest() {
    setBusy(true);
    setError(null);
    try {
      setDigest(await getDigest(WS, 7));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t build digest.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-[1000px] px-5 py-10 sm:px-8">
      <h1 className="font-display-serif text-4xl">Trend Radar</h1>
      <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-fog">
        Capture what&rsquo;s working out there — a format, a hook, a topic — then link it to an episode so the
        idea feeds the pipeline instead of dying in a tab. The weekly digest rolls it all up with your
        prediction-vs-reality numbers.
      </p>
      {error && <p className="mt-4 text-sm font-semibold text-red-400">{error}</p>}

      <form onSubmit={capture} className="mt-8 rounded-3xl bg-night-2 p-5 ring-1 ring-hairline sm:p-6">
        <p className="font-bold">Capture a trend</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title — e.g. “Talking-head explains a system in 30s”" className={cn(inputCls, "sm:col-span-2")} />
          <input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="Source URL (optional)" className={inputCls} />
          <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Tags, comma-separated (optional)" className={inputCls} />
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why it works / how you’d use it (optional)" className={cn(inputCls, "sm:col-span-2")} />
        </div>
        <button type="submit" disabled={busy || !title.trim()} className="mt-4 min-h-11 rounded-full bg-signal px-5 text-sm font-bold text-white transition-colors hover:bg-signal-ink disabled:opacity-50">
          {busy ? "Capturing…" : "Capture trend"}
        </button>
      </form>

      <h2 className="mt-10 text-xl font-bold">Inbox</h2>
      {trends.length === 0 ? (
        <p className="mt-3 text-sm text-fog">Nothing captured yet — the next idea you save here is the first one the pipeline can use.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {trends.map((t) => (
            <li key={t.id} className="rounded-3xl bg-night-2 p-4 ring-1 ring-hairline sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="font-bold leading-snug">{t.title}</p>
                <span className="text-xs text-fog">{t.createdAt.slice(0, 10)}</span>
              </div>
              {t.note && <p className="mt-1 text-sm leading-relaxed text-fog">{t.note}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                {t.tags.map((tag) => (
                  <span key={tag} className="rounded-full bg-night px-2.5 py-0.5 text-xs font-semibold text-fog ring-1 ring-hairline">{tag}</span>
                ))}
                {t.sourceUrl && (
                  <a href={t.sourceUrl} target="_blank" rel="noreferrer" className="font-semibold text-ivory underline decoration-signal underline-offset-4">Source</a>
                )}
              </div>
              {t.usedForEpisodeId ? (
                <p className="mt-3 text-sm font-semibold text-emerald-400">✓ Linked to an episode — feeding the pipeline.</p>
              ) : (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Episode for ${t.title}`}
                    value={linkFor[t.id] ?? episodes[0]?.id ?? ""}
                    onChange={(e) => setLinkFor((prev) => ({ ...prev, [t.id]: e.target.value }))}
                    className={cn(inputCls, "max-w-[320px] text-sm")}
                  >
                    {episodes.length === 0 && <option value="">No episodes yet</option>}
                    {episodes.map((ep) => (
                      <option key={ep.id} value={ep.id}>{ep.title.slice(0, 60)}</option>
                    ))}
                  </select>
                  <button type="button" disabled={busy || episodes.length === 0} onClick={() => void link(t)} className="min-h-10 rounded-full px-4 text-sm font-semibold ring-1 ring-hairline transition-all hover:ring-ivory disabled:opacity-50">
                    Link to episode
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <section className="mt-12 rounded-3xl bg-night-2 p-5 ring-1 ring-hairline sm:p-6" aria-label="Weekly digest">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Weekly digest</h2>
            <p className="mt-1 text-sm text-fog">Posted · predictions vs reality · queue · trends. Email delivery via SES is gated until AWS is configured — preview works now.</p>
          </div>
          <button type="button" disabled={busy} onClick={() => void loadDigest()} className="min-h-11 rounded-full bg-signal px-5 text-sm font-bold text-white transition-colors hover:bg-signal-ink disabled:opacity-50">
            {busy ? "Building…" : "Generate digest"}
          </button>
        </div>
        {digest && (
          <>
            <p className="mt-4 text-sm font-semibold">{digest.subject}</p>
            <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-2xl bg-night p-4 text-sm leading-relaxed text-fog ring-1 ring-hairline">{digest.body}</pre>
          </>
        )}
      </section>
    </main>
  );
}
