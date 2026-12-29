"use client";

import { useEffect, useState } from "react";
import { getScorecard, type ScorecardRow } from "@/lib/api";
import type { LedgerStats } from "@/lib/ledger-types";

const WS = "ws-demo-sample";

function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-3xl bg-night-2 p-5 ring-1 ring-hairline">
      <p className="text-[11px] font-bold tracking-[0.14em] text-fog">{label.toUpperCase()}</p>
      <p className="mt-2 font-display-serif text-4xl">{value}</p>
      {hint && <p className="mt-1 text-sm text-fog">{hint}</p>}
    </div>
  );
}

export default function ScorecardPage() {
  const [stats, setStats] = useState<LedgerStats | null>(null);
  const [rows, setRows] = useState<ScorecardRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getScorecard(WS)
      .then((d) => { setStats(d.stats); setRows(d.rows); })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load scorecard."));
  }, []);

  const withActual = rows.filter((r) => r.actualRetentionPct != null);

  return (
    <main className="mx-auto w-full max-w-[1100px] px-5 py-10 sm:px-8">
      <h1 className="font-display-serif text-4xl">Scorecard</h1>
      <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-fog">
        Prediction vs reality — the loop that makes the next Short better. North star: median actual retention
        trending up. Every prediction was logged before posting; misses are shown, not hidden.
      </p>
      {error && <p className="mt-6 text-sm font-semibold text-red-400">{error}</p>}
      {stats && (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Median actual retention" value={stats.medianActualRetentionPct != null ? `${stats.medianActualRetentionPct}%` : "—"} hint="North star — trend this up" />
          <StatCard label="Mean abs. prediction error" value={stats.meanAbsRetentionError != null ? `${stats.meanAbsRetentionError} pts` : "—"} hint="Lower = predictions you can trust" />
          <StatCard label="Prediction completeness" value={`${stats.predictionCompletenessPct}%`} hint={`${stats.withPrediction}/${stats.clipsLogged} clips logged before posting`} />
          <StatCard label="Outcome completeness" value={`${stats.outcomeCompletenessPct}%`} hint={`${stats.withOutcome}/${stats.clipsLogged} clips with real results`} />
        </div>
      )}
      <h2 className="mt-10 text-xl font-bold">Every clip, predicted vs actual</h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-fog">No clips logged yet.</p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-3xl bg-night-2 ring-1 ring-hairline">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-hairline text-fog">
                <th className="px-4 py-3 font-bold">#</th>
                <th className="px-4 py-3 font-bold">Clip</th>
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3 font-bold">Predicted</th>
                <th className="px-4 py-3 font-bold">Actual</th>
                <th className="px-4 py-3 font-bold">Delta</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.clipId} className="border-b border-hairline/60 last:border-0">
                  <td className="px-4 py-3 text-fog">{r.predictedRank}</td>
                  <td className="px-4 py-3 font-semibold">{r.title}</td>
                  <td className="px-4 py-3 text-fog">{r.status}</td>
                  <td className="px-4 py-3">{r.predictedRetentionPct}%</td>
                  <td className="px-4 py-3">{r.actualRetentionPct != null ? `${r.actualRetentionPct}%` : "—"}</td>
                  <td className={`px-4 py-3 font-bold ${r.retentionDelta == null ? "text-fog" : r.retentionDelta >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                    {r.retentionDelta != null ? `${r.retentionDelta > 0 ? "+" : ""}${r.retentionDelta}` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-4 text-sm text-fog">{withActual.length} clip(s) with real results so far. Sample data in this demo workspace already tells the story — live results replace it once posting starts.</p>
    </main>
  );
}
