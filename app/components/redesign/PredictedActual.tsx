"use client";

import { useState } from "react";
import { SAMPLE_CLIPS, SAMPLE_RESULTS } from "@/lib/mock-data";
import { MaskedLines } from "./Reveal";
import { cn } from "../cn";

const actualFor = (clipId: string) =>
  SAMPLE_RESULTS.find((r) => r.clipId === clipId)?.actualRetention ?? 0;

const NEXT_WEEK = [
  "Clip 03’s number hook promised more than the clip delivered — 66% predicted, 57% actual — so number-led hooks drop one place until one beats its prediction.",
  "The two contrarian openers finished above forecast (71% and 74% actual), so that style moves up next week — still written in the speaker’s own words.",
  "Guest clips were predicted less accurately than host clips, so their uncertainty band widens instead of pretending to a precision we don’t have.",
];

/**
 * The page’s single light section. One large chart for the clip that missed,
 * three sentences on what changes next week, and the full table behind a toggle.
 */
export function PredictedActual() {
  const [showAll, setShowAll] = useState(false);
  const miss = SAMPLE_CLIPS[2]; // Clip 03 — the deliberate miss (66 → 57)
  const missActual = actualFor(miss.id);
  const delta = missActual - miss.expectedRetention;
  const SCALE = 80; // % — bar axis maximum

  return (
    <section id="predicted" className="scroll-mt-24 bg-ivory text-night">
      <div className="mx-auto w-full max-w-[1320px] px-5 py-[88px] md:px-8 lg:py-40">
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#6b6457]">Predicted vs actual</p>
        <h2 className="mt-4 font-display-serif text-[40px] leading-[1.02] text-night md:text-[72px]">
          <MaskedLines
            lines={[
              <>
                We say what we <em className="italic">expect</em>.
              </>,
              <>Then we check.</>,
            ]}
          />
        </h2>

        <div className="mt-14 grid gap-12 lg:mt-20 lg:grid-cols-12 lg:gap-14">
          {/* The miss, large */}
          <div className="lg:col-span-7">
            <p className="font-display-serif text-[26px] leading-[1.15] text-night md:text-[32px]">
              “{miss.title}” <span className="text-[#6b6457]">— Clip 03, the miss</span>
            </p>

            <div className="mt-10 space-y-8">
              <div>
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-sm font-medium uppercase tracking-[0.14em] text-[#6b6457]">Predicted</span>
                  <span className="text-2xl tabular-nums text-night">{miss.expectedRetention}%</span>
                </div>
                <div className="mt-3 h-3 w-full rounded-full bg-night/10">
                  <div className="h-full rounded-full bg-night/55" style={{ width: `${(miss.expectedRetention / SCALE) * 100}%` }} />
                </div>
              </div>
              <div>
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-sm font-medium uppercase tracking-[0.14em] text-[#6b6457]">Actual · 7 days</span>
                  <span className="text-2xl tabular-nums text-night">{missActual}%</span>
                </div>
                <div className="mt-3 h-3 w-full rounded-full bg-night/10">
                  <div className="h-full rounded-full bg-signal" style={{ width: `${(missActual / SCALE) * 100}%` }} />
                </div>
              </div>
              <div className="flex items-end justify-between gap-4 border-t border-night/15 pt-6">
                <p className="max-w-xs text-base leading-[1.6] text-[#454033]">
                  Below prediction — and shown, not hidden. This miss is what next week learns from.
                </p>
                <p className="flex-none text-right">
                  <span className="block font-display-serif text-[56px] leading-none text-signal-ink md:text-[72px]">
                    {delta} pts
                  </span>
                  <span className="mt-2 block text-sm uppercase tracking-[0.14em] text-[#6b6457]">vs prediction</span>
                </p>
              </div>
            </div>
          </div>

          {/* What changes */}
          <div className="lg:col-span-5">
            <h3 className="font-display-serif text-[26px] leading-[1.15] text-night md:text-[32px]">What changes next week</h3>
            <ol className="mt-6 space-y-6">
              {NEXT_WEEK.map((s, i) => (
                <li key={i} className="flex gap-4">
                  <span className="font-display-serif text-2xl italic leading-none text-signal-ink" aria-hidden="true">
                    {i + 1}
                  </span>
                  <p className="text-base leading-[1.65] text-[#3e382e]">{s}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Full table behind the toggle */}
        <div className="mt-14 border-t border-night/15 pt-8">
          <button
            type="button"
            aria-expanded={showAll}
            onClick={() => setShowAll((v) => !v)}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-night px-6 text-sm font-medium text-ivory shadow-sm transition-colors duration-300 hover:bg-night/85"
          >
            {showAll ? "Hide all results" : "See all results"}
            <span aria-hidden="true" className={cn("transition-transform duration-300", showAll && "rotate-180")}>
              ↓
            </span>
          </button>

          {showAll && (
            <div className="mt-8 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm sm:text-base">
                <thead>
                  <tr className="border-b border-night/20 text-sm uppercase tracking-[0.12em] text-[#6b6457]">
                    <th scope="col" className="py-3 pr-4 font-medium">Clip</th>
                    <th scope="col" className="py-3 pr-4 font-medium">Predicted</th>
                    <th scope="col" className="py-3 pr-4 font-medium">Actual</th>
                    <th scope="col" className="py-3 font-medium">Difference</th>
                  </tr>
                </thead>
                <tbody>
                  {SAMPLE_CLIPS.map((clip) => {
                    const actual = actualFor(clip.id);
                    const diff = actual - clip.expectedRetention;
                    const isMiss = clip.id === miss.id;
                    return (
                      <tr key={clip.id} className={cn("border-b border-night/10", isMiss && "bg-signal/10")}>
                        <th scope="row" className="py-3.5 pr-4 font-medium text-night">
                          <span className="mr-3 tabular-nums text-[#6b6457]">{String(clip.rank).padStart(2, "0")}</span>
                          {clip.title}
                        </th>
                        <td className="whitespace-nowrap py-3.5 pr-4 tabular-nums">{clip.expectedRetention}%</td>
                        <td className="whitespace-nowrap py-3.5 pr-4 tabular-nums">{actual}%</td>
                        <td className={cn("whitespace-nowrap py-3.5 tabular-nums", diff < 0 ? "text-signal-ink" : "text-night")}>
                          {diff > 0 ? `+${diff}` : diff} pts
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-6 text-sm leading-relaxed text-[#6b6457]">
            Sample week results — first 7 days after posting. Predictions are locked in before posting; actuals replace them after.
          </p>
        </div>
      </div>
    </section>
  );
}
