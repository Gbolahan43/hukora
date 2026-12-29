"use client";

/** Learn (app shell) — predicted vs actual for the latest posted week.
 *  Reuses the landing dumbbell chart with live (stubbed) Learn aggregation:
 *  mean error, bias, hook-type performance, week trend and insights. */
import { Suspense, useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getLearnData, type LearnData } from "@/lib/api";
import { PredictedActual } from "../../components/motion/PredictedActual";
import { cn } from "../../components/cn";
import { EmptyState, ErrorState, PageHeader, RowsSkeleton, StatCard, useDemoParam } from "../components";

function fmtDiff(d: number): string {
  return `${d > 0 ? "+" : ""}${d} pts`;
}

function LearnInner() {
  const demo = useDemoParam();
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<"loading" | "error" | "ready">("loading");
  const [data, setData] = useState<LearnData | null>(null);

  const load = useCallback(async () => {
    setState("loading");
    try {
      if (demo === "error") throw new Error("Simulated fetch failure (demo=error).");
      const d = await getLearnData();
      setData(demo === "empty" ? null : d);
      setState("ready");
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

  const maxTrend = data ? Math.max(...data.trend.map((t) => t.avgError)) : 1;

  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 py-10 sm:px-8">
      <PageHeader
        eyebrow="LEARN"
        title="Predicted vs actual"
        body="Rankings are predictions. Hukora scores how wrong it was — including the miss — then adjusts next week. Sample week: Ep. 24, first 7 days after posting."
      />

      <div className="mt-10">
        {state === "loading" && <RowsSkeleton count={5} />}
        {state === "error" && <ErrorState onRetry={retry} />}
        {state === "ready" && data === null && (
          <EmptyState
            title="No posted results yet"
            body="Once a week of clips has posted, actual retention replaces the predictions here and the misses teach next week’s ranking."
          />
        )}
        {state === "ready" && data && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatCard label="AVERAGE MISS" value={`${data.meanAbsError} pts`} sub="Mean absolute error across 8 clips" />
              <StatCard
                label="BIAS"
                value={fmtDiff(data.meanBias)}
                sub="Positive means clips kept viewers longer than predicted"
              />
              <StatCard
                label="BIGGEST MISS"
                value={fmtDiff(data.biggestMissDiff)}
                sub={`“${data.biggestMissTitle}”`}
                accent
              />
              <StatCard
                label="TOP PICK CALLED"
                value={data.topIsCorrect ? "Yes" : "No"}
                sub={`Predicted #1: “${data.topPredictedTitle}” — also the actual leader`}
              />
            </div>

            <PredictedActual clips={data.rows} />

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-3xl bg-night-2 p-7 ring-1 ring-hairline" aria-label="Hook type performance">
                <h2 className="text-sm font-bold tracking-[0.18em] text-fog">HOOK TYPES</h2>
                <p className="mt-2 text-sm text-fog">How accurate predictions were, by opening style. Sample week.</p>
                <ul className="mt-6 space-y-5">
                  {data.hookTypeStats.map((s0) => (
                    <li key={s0.hookType}>
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="text-sm font-bold">
                          {s0.hookType} <span className="font-medium text-fog">· {s0.clips} {s0.clips === 1 ? "clip" : "clips"}</span>
                        </p>
                        <p className="text-sm tabular-nums text-fog">
                          miss {s0.avgAbsError} pts · <span className={cn(s0.avgDiff < 0 && "font-semibold text-red-400")}>{fmtDiff(s0.avgDiff)}</span>
                        </p>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-ivory/10" role="img" aria-label={`Average miss ${s0.avgAbsError} points for ${s0.hookType} hooks`}>
                        <div
                          className={cn("h-full rounded-full transition-[width] duration-400 ease-out", s0.avgAbsError >= 5 ? "bg-red-400" : "bg-ivory")}
                          style={{ width: `${Math.min(100, (s0.avgAbsError / 10) * 100)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="rounded-3xl bg-night-2 p-7 ring-1 ring-hairline" aria-label="Week over week accuracy">
                <h2 className="text-sm font-bold tracking-[0.18em] text-fog">WEEK OVER WEEK</h2>
                <p className="mt-2 text-sm text-fog">Average prediction miss per episode. Lower is sharper.</p>
                <ul className="mt-8 flex items-end gap-6 sm:gap-10">
                  {data.trend.map((t, i) => (
                    <li key={t.episode} className="flex-1 text-center">
                      <p className="font-display-serif text-2xl tabular-nums">{t.avgError.toFixed(1)}</p>
                      <div className="mx-auto mt-2 flex h-28 w-full max-w-[72px] items-end overflow-hidden rounded-t-xl bg-ivory/10">
                        <div
                          className={cn("w-full rounded-t-xl transition-[height] duration-500 ease-out", i === data.trend.length - 1 ? "bg-signal" : "bg-ivory/25")}
                          style={{ height: `${(t.avgError / maxTrend) * 100}%` }}
                        />
                      </div>
                      <p className="mt-2.5 text-xs font-semibold text-fog">{t.episode}</p>
                    </li>
                  ))}
                </ul>
                <p className="mt-6 text-sm leading-relaxed text-fog">
                  Each week’s actuals retrain the ranking. The miss is published to you, not buried.
                </p>
              </section>
            </div>

            <section className="rounded-3xl bg-ivory p-7 text-night sm:p-9" aria-label="What Hukora adjusted">
              <p className="flex items-center gap-2 text-xs font-bold tracking-[0.22em] text-night/60">
                <span className="h-2 w-2 rounded-full bg-signal" aria-hidden="true" />
                WHAT CHANGES NEXT WEEK
              </p>
              <ol className="mt-6 grid gap-x-10 gap-y-5 md:grid-cols-2">
                {data.insights.map((t, i) => (
                  <li key={t} className="flex gap-4">
                    <span className="font-display-serif text-2xl italic text-signal" aria-hidden="true">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <p className="text-[15px] leading-relaxed text-night/80">{t}</p>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

export default function LearnPage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-[1200px] px-5 py-10 sm:px-8"><RowsSkeleton count={5} /></main>}>
      <LearnInner />
    </Suspense>
  );
}
