"use client";

import type { Clip, ClipStatus, SafetyCheck } from "@/lib/mock-data";
import { PROCESSING_STEPS } from "@/lib/mock-data";
import { cn } from "./cn";

/* ---------- hook score plain words (Fix 2: no bare numbers) ---------- */
export function hookScoreWord(score: number): string {
  if (score >= 85) return "Strongest";
  if (score >= 75) return "Strong";
  if (score >= 65) return "Good";
  return "Okay";
}

export function topHookId(clip: Clip): string {
  return clip.hooks.reduce((best, h) => (h.predictedScore > best.predictedScore ? h : best), clip.hooks[0]).id;
}

/* ---------- status ---------- */
const STATUS_LABEL: Record<ClipStatus, string> = {
  pending: "To review",
  accepted: "Accepted",
  rejected: "Rejected",
  "edit-requested": "Edit requested",
};

export function StatusPill({ status, dark = false }: { status: ClipStatus; dark?: boolean }) {
  const styles: Record<ClipStatus, string> = {
    pending: dark ? "bg-white/10 text-fog" : "bg-ivory/10 text-fog",
    accepted: dark ? "bg-emerald-400/15 text-emerald-400" : "bg-emerald-400/15 text-emerald-400",
    rejected: dark ? "bg-white/5 text-fog line-through" : "bg-ivory/10 text-fog line-through",
    "edit-requested": "bg-amber-400/15 text-amber-400",
  };
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold", styles[status])}>
      {STATUS_LABEL[status]}
    </span>
  );
}

/* ---------- safety list ---------- */
export function SafetyList({ checks, dark = false }: { checks: SafetyCheck[]; dark?: boolean }) {
  return (
    <ul className="space-y-2.5">
      {checks.map((c) => (
        <li key={c.id} className="flex gap-2.5 text-sm leading-snug">
          {c.status === "pass" ? (
            <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 flex-none text-emerald-400" aria-hidden="true">
              <path d="M4 10.5 L8 14 L16 6" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 flex-none text-amber-400" aria-hidden="true">
              <path d="M10 3 L17.5 16 L2.5 16 Z" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" />
              <path d="M10 8.5 V12.5" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
              <circle cx="10" cy="14.6" r="1" fill="currentColor" />
            </svg>
          )}
          <span>
            <b className={dark ? "text-white" : "text-ivory"}>{c.label}.</b>{" "}
            <span className={dark ? "text-fog" : "text-fog"}>{c.detail}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ---------- audio before/after ---------- */
function Meter({ label, value, display, dark }: { label: string; value: number; display: string; dark?: boolean }) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-xs">
        <span className={dark ? "text-fog" : "text-fog"}>{label}</span>
        <span className={cn("font-semibold tabular-nums", dark ? "text-white" : "text-ivory")}>{display}</span>
      </div>
      <div className={cn("h-1.5 overflow-hidden rounded-full", dark ? "bg-white/10" : "bg-ivory/10")} role="presentation">
        <div
          className={cn("h-full rounded-full transition-[width] duration-400 ease-out", dark ? "bg-night-2" : "bg-ivory")}
          style={{ width: `${Math.max(4, Math.min(100, value))}%` }}
        />
      </div>
    </div>
  );
}

export function AudioCompare({
  clip,
  after,
  onChange,
  dark = false,
}: {
  clip: Clip;
  after: boolean;
  onChange: (after: boolean) => void;
  dark?: boolean;
}) {
  const m = after ? clip.audio.after : clip.audio.before;
  const noisePct = ((m.noiseFloorDb + 60) / 30) * 100;
  const loudPct = ((m.loudnessLufs + 24) / 16) * 100;
  return (
    <div>
      <div
        className={cn("inline-flex rounded-full p-1", dark ? "bg-white/10" : "bg-ivory/10")}
        role="group"
        aria-label="Audio cleanup preview"
      >
        {([false, true] as const).map((v) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={after === v}
            onClick={() => onChange(v)}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 ease-out",
              after === v
                ? "bg-ivory text-night shadow-sm dark:bg-night-2 dark:text-ivory"
                : dark
                  ? "text-fog hover:text-white"
                  : "text-fog hover:text-ivory",
            )}
          >
            {v ? "After cleanup" : "Before"}
          </button>
        ))}
      </div>
      <div className="mt-4 space-y-3">
        <Meter label="Room noise floor" value={noisePct} display={`${m.noiseFloorDb} dB`} dark={dark} />
        <Meter label="Loudness" value={loudPct} display={`${m.loudnessLufs} LUFS`} dark={dark} />
      </div>
      <p className={cn("mt-3 text-xs leading-relaxed", dark ? "text-fog" : "text-fog")}>
        {after
          ? "Simulated preview: cleaned voice, even levels, ready-to-post loudness."
          : "The original recording: room tone and uneven levels from the source file."}
      </p>
    </div>
  );
}

/* ---------- processing steps ---------- */
export function ProcessingSteps({ active, dark = false }: { active: number; dark?: boolean }) {
  return (
    <div aria-live="polite">
      <ol className="space-y-3">
        {PROCESSING_STEPS.map((step, i) => {
          const done = i < active;
          const current = i === active;
          return (
            <li key={step} className="flex items-center gap-3 text-sm">
              <span
                className={cn(
                  "flex h-6 w-6 flex-none items-center justify-center rounded-full text-xs font-bold transition-colors duration-300",
                  done && "bg-emerald-400 text-night",
                  current && "bg-signal-dark text-white",
                  !done && !current && (dark ? "bg-white/10 text-fog" : "bg-ivory/10 text-fog"),
                )}
                aria-hidden="true"
              >
                {done ? "✓" : i + 1}
              </span>
              <span
                className={cn(
                  "transition-colors duration-300",
                  done && (dark ? "text-fog" : "text-fog"),
                  current && (dark ? "font-semibold text-white" : "font-semibold text-ivory"),
                  !done && !current && (dark ? "text-fog" : "text-fog/70"),
                )}
                aria-current={current ? "step" : undefined}
              >
                {step}
              </span>
              {current && (
                <span className="ml-1 inline-flex gap-1" aria-hidden="true">
                  {[0, 1, 2].map((d) => (
                    <span
                      key={d}
                      className="h-1.5 w-1.5 animate-pulse rounded-full bg-signal"
                      style={{ animationDelay: `${d * 160}ms` }}
                    />
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <div
        className={cn("mt-5 h-1.5 overflow-hidden rounded-full", dark ? "bg-white/10" : "bg-ivory/10")}
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={PROCESSING_STEPS.length}
        aria-valuenow={Math.min(active + 1, PROCESSING_STEPS.length)}
        aria-label="Processing progress"
      >
        <div
          className="h-full rounded-full bg-signal transition-[width] duration-400 ease-out"
          style={{ width: `${Math.min(100, ((active + 1) / PROCESSING_STEPS.length) * 100)}%` }}
        />
      </div>
    </div>
  );
}

/* ---------- toast ---------- */
export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className="anim-toast fixed bottom-5 left-1/2 z-50 max-w-[92vw] -translate-x-1/2 rounded-full bg-ivory px-4 py-2.5 text-sm font-medium text-night shadow-xl"
    >
      {message}
    </div>
  );
}
