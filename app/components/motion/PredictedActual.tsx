"use client";

/**
 * Section 7 — predicted vs actual retention (the memorable chart).
 * Dumbbell rows: hollow dot = predicted (expected retention), filled dot =
 * actual first-week result. Connectors draw in on scroll. Clip 03 is the
 * highlighted miss. Side panel: "What changes next week" — the learning loop.
 * Sample data, labelled as such.
 */
import { motion } from "motion/react";
import { SAMPLE_RESULTS, type Clip } from "@/lib/mock-data";
import { cn } from "../cn";
import { EASE_OUT, useReducedMotionState } from "./Reveal";

const DOMAIN_MIN = 40;
const DOMAIN_MAX = 80;
const pos = (v: number) => ((v - DOMAIN_MIN) / (DOMAIN_MAX - DOMAIN_MIN)) * 100;

const LEARNINGS = [
  "Clip 03’s number-led hook missed by 9 points — cold viewers skimmed the setup.",
  "Next week, number/result hooks rank lower until one beats its prediction.",
  "Contrarian openers beat theirs twice, so they move up the order.",
];

export function PredictedActual({ clips }: { clips: Clip[] }) {
  const reduced = useReducedMotionState();
  const actualOf = (id: string) =>
    SAMPLE_RESULTS.find((r) => r.clipId === id)?.actualRetention ?? 0;

  const rows = clips.map((clip) => {
    const expected = clip.expectedRetention;
    const actual = actualOf(clip.id);
    const diff = actual - expected;
    return { clip, expected, actual, diff, miss: Math.abs(diff) >= 5 };
  });
  const avgMiss = rows.reduce((sum, r) => sum + Math.abs(r.diff), 0) / rows.length;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
      {/* chart card */}
      <div className="rounded-3xl bg-night-2 p-6 ring-1 ring-hairline sm:p-9">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-fog">
            <span className="flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-full border-2 border-fog bg-night-2" aria-hidden="true" />
              Predicted (expected retention)
            </span>
            <span className="flex items-center gap-2">
              <span className="inline-block h-3.5 w-3.5 rounded-full bg-ivory" aria-hidden="true" />
              Actual · first 7 days
            </span>
          </div>
          <span className="rounded-full bg-ivory px-3 py-1 text-xs font-bold tracking-wide text-night">
            SAMPLE WEEK
          </span>
        </div>

        <ul className="mt-4 divide-y divide-hairline">
          {rows.map(({ clip, expected, actual, diff, miss }, i) => {
            const ePct = pos(expected);
            const aPct = pos(actual);
            const lo = Math.min(ePct, aPct);
            const width = Math.abs(aPct - ePct);
            return (
              <li
                key={clip.id}
                className="grid py-5 lg:grid-cols-[240px_minmax(0,1fr)_76px] lg:items-center lg:gap-8"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-bold leading-snug">
                      <span className="mr-2 tabular-nums text-fog">
                        {String(clip.rank).padStart(2, "0")}
                      </span>
                      {clip.title}
                      {miss && (
                        <span className="ml-2 rounded-full bg-red-400/10 px-2 py-0.5 align-middle text-xs font-bold text-red-400">
                          Biggest miss
                        </span>
                      )}
                    </p>
                    <p className="mt-1 text-xs text-fog">
                      {clip.hookType} hook · predicted {expected}% · actual {actual}%
                    </p>
                  </div>
                  <span
                    className={cn(
                      "flex-none rounded-full px-2.5 py-1 text-xs font-bold tabular-nums lg:hidden",
                      miss ? "bg-red-400/10 text-red-400" : "bg-ivory/10 text-fog",
                    )}
                    aria-label={`Difference ${diff > 0 ? "plus" : "minus"} ${Math.abs(diff)} points`}
                  >
                    {diff > 0 ? `+${diff}` : diff} pts
                  </span>
                </div>

                <div className="relative mx-1 mt-4 h-12 lg:mt-0" aria-hidden="true">
                  <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-ivory/10" />
                  <motion.span
                    className={cn("absolute top-1/2 h-[3px] rounded-full", miss ? "bg-red-400" : "bg-ivory/25")}
                    style={{
                      left: `${lo}%`,
                      width: `${Math.max(width, 0.6)}%`,
                      y: "-50%",
                      transformOrigin: actual >= expected ? "left center" : "right center",
                    }}
                    initial={reduced ? false : { scaleX: 0 }}
                    whileInView={{ scaleX: 1 }}
                    viewport={{ once: true, margin: "-40px" }}
                    transition={{ duration: 0.7, ease: EASE_OUT, delay: reduced ? 0 : 0.15 + i * 0.08 }}
                  />
                  <motion.span
                    className="absolute top-1/2 block h-3 w-3 rounded-full border-2 border-fog bg-night-2"
                    style={{ left: `${ePct}%`, x: "-50%", y: "-50%" }}
                    initial={reduced ? false : { opacity: 0, scale: 0.3 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true, margin: "-40px" }}
                    transition={{ duration: 0.4, ease: EASE_OUT, delay: reduced ? 0 : 0.1 + i * 0.08 }}
                  />
                  <span
                    className="absolute top-0 -translate-x-1/2 text-xs font-medium tabular-nums text-fog"
                    style={{ left: `${ePct}%` }}
                  >
                    {expected}%
                  </span>
                  <motion.span
                    className={cn(
                      "absolute top-1/2 block h-3.5 w-3.5 rounded-full shadow-sm ring-2 ring-night-2",
                      miss ? "bg-red-400" : "bg-ivory",
                    )}
                    style={{ left: `${aPct}%`, x: "-50%", y: "-50%" }}
                    initial={reduced ? false : { opacity: 0, scale: 0.3 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true, margin: "-40px" }}
                    transition={{ duration: 0.4, ease: EASE_OUT, delay: reduced ? 0 : 0.3 + i * 0.08 }}
                  />
                  <span
                    className={cn(
                      "absolute bottom-0 -translate-x-1/2 text-xs font-bold tabular-nums",
                      miss ? "text-red-400" : "text-ivory",
                    )}
                    style={{ left: `${aPct}%` }}
                  >
                    {actual}%
                  </span>
                </div>

                <span
                  className={cn(
                    "hidden justify-self-end rounded-full px-2.5 py-1 text-xs font-bold tabular-nums lg:inline-flex",
                    miss ? "bg-red-400/10 text-red-400" : "bg-ivory/10 text-fog",
                  )}
                  aria-hidden="true"
                >
                  {diff > 0 ? `+${diff}` : diff} pts
                </span>
              </li>
            );
          })}
        </ul>

        <div className="mt-2 flex flex-wrap gap-x-8 gap-y-3 border-t border-hairline pt-5 text-sm">
          <p>
            <span className="font-extrabold tabular-nums">{avgMiss.toFixed(1)} pts</span>{" "}
            <span className="text-fog">average miss across the week</span>
          </p>
          <p>
            <span className="font-extrabold">Clip 01</span>{" "}
            <span className="text-fog">called correctly at #1</span>
          </p>
        </div>
      </div>

      {/* what changes next week */}
      <aside className="flex flex-col rounded-3xl bg-ivory p-7 text-night sm:p-8" aria-label="What changes next week">
        <p className="flex items-center gap-2 text-xs font-bold tracking-[0.22em] text-night/60">
          <span className="h-2 w-2 rounded-full bg-signal" aria-hidden="true" />
          WHAT CHANGES NEXT WEEK
        </p>
        <h3 className="mt-4 text-2xl font-extrabold leading-tight tracking-tight">
          Clip 03 was the lesson.
        </h3>
        <ul className="mt-5 space-y-4 text-[15px] leading-relaxed text-night/80">
          {LEARNINGS.map((t) => (
            <li key={t} className="flex gap-3">
              <span className="mt-[9px] h-1.5 w-1.5 flex-none rounded-full bg-signal" aria-hidden="true" />
              {t}
            </li>
          ))}
        </ul>
        <p className="mt-auto pt-8 text-sm leading-relaxed text-night/55">
          Predictions are scored, not hidden. Next week’s ranking starts from this week’s evidence.
        </p>
      </aside>
    </div>
  );
}
