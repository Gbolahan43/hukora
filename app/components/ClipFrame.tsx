"use client";

import { useEffect, useId, useMemo, useState } from "react";
import type { Clip } from "@/lib/mock-data";
import { cn, prefersReducedMotion } from "./cn";

/**
 * 9:16 clip preview: deterministic poster art (two-person studio),
 * burned-in style captions synced to the selected hook, play/pause simulation.
 */
export function ClipFrame({
  clip,
  hookText,
  audioAfter,
  playing,
  onTogglePlay,
  staticMode = false,
  className,
}: {
  clip: Clip;
  hookText: string;
  audioAfter: boolean;
  playing: boolean;
  onTogglePlay?: () => void;
  staticMode?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/[:]/g, "");
  const [tick, setTick] = useState(0);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const words = useMemo(() => hookText.split(/\s+/).filter(Boolean), [hookText]);

  useEffect(() => {
    if (!playing || staticMode || reduced) return;
    const id = setInterval(() => setTick((t) => t + 1), 650);
    return () => clearInterval(id);
  }, [playing, staticMode, reduced]);

  useEffect(() => setTick(0), [clip.id, hookText]);

  const active = playing && !reduced && !staticMode ? tick % Math.max(words.length, 1) : -1;
  const progress = staticMode ? 0.35 : ((tick % 28) + 1) / 28;
  const seed = clip.posterSeed;
  const lightX = 70 + ((seed * 37) % 180);
  const guestX = 218 + ((seed * 13) % 40);
  const hostX = 128 + ((seed * 7) % 24);

  return (
    <div
      className={cn(
        "relative aspect-[9/16] w-full overflow-hidden rounded-2xl bg-night-2 shadow-2xl shadow-black/40 ring-1 ring-white/10",
        className,
      )}
      role="img"
      aria-label={`Clip preview: ${clip.title}. Caption reads: ${hookText}`}
    >
      {/* poster art */}
      <svg viewBox="0 0 360 640" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id={`bg-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#26262E" />
            <stop offset="55%" stopColor="#17171C" />
            <stop offset="100%" stopColor="#0B0B0D" />
          </linearGradient>
          <linearGradient id={`fade-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#000" stopOpacity="0" />
            <stop offset="100%" stopColor="#000" stopOpacity="0.55" />
          </linearGradient>
        </defs>
        <rect width="360" height="640" fill={`url(#bg-${uid})`} />
        <circle cx={lightX} cy={140} r={95} fill="#F8F8F6" opacity={0.06} />
        <rect x={lightX - 52} y={34} width={104} height={200} rx={10} fill="#F8F8F6" opacity={0.04} />
        {/* floor line */}
        <rect y={482} width={360} height={1.5} fill="#FFFFFF" opacity={0.08} />
        {/* host silhouette */}
        <g>
          <rect x={hostX - 12} y={232} width={24} height={128} fill="#0A0A0C" />
          <path d={`M ${hostX - 72} 482 L ${hostX - 54} 372 Q ${hostX} 318 ${hostX + 54} 372 L ${hostX + 72} 482 Z`} fill="#0A0A0C" />
          <circle cx={hostX} cy={230} r={31} fill="#0A0A0C" stroke="#FFFFFF" strokeOpacity={0.16} strokeWidth={1.5} />
        </g>
        {/* guest silhouette */}
        <g>
          <rect x={guestX - 11} y={222} width={22} height={118} fill="#0A0A0C" />
          <path d={`M ${guestX - 64} 482 L ${guestX - 48} 366 Q ${guestX} 314 ${guestX + 48} 366 L ${guestX + 64} 482 Z`} fill="#0A0A0C" />
          <circle cx={guestX} cy={220} r={29} fill="#0A0A0C" stroke="#FFFFFF" strokeOpacity={0.16} strokeWidth={1.5} />
        </g>
        {/* mic arms */}
        <path d={`M ${hostX + 30} 318 L ${hostX + 14} 268`} stroke="#3F3F46" strokeWidth={3.5} strokeLinecap="round" />
        <circle cx={hostX + 12} cy={264} r={5} fill="#3F3F46" />
        <path d={`M ${guestX - 28} 310 L ${guestX - 13} 262`} stroke="#3F3F46" strokeWidth={3.5} strokeLinecap="round" />
        <circle cx={guestX - 11} cy={258} r={5} fill="#3F3F46" />
        <rect y={430} width={360} height={210} fill={`url(#fade-${uid})`} />
      </svg>

      {/* top-left meta */}
      <div className="absolute left-3 top-3 flex items-center gap-2">
        <span className="whitespace-nowrap rounded-full bg-black/55 px-2.5 py-1 text-xs font-semibold tracking-wide text-white backdrop-blur-sm">
          #{String(clip.rank).padStart(2, "0")} · {clip.startTime}
        </span>
        {audioAfter && (
          <span className="whitespace-nowrap rounded-full bg-emerald-400/90 px-2.5 py-1 text-xs font-semibold text-night">
            Audio cleaned
          </span>
        )}
      </div>
      {clip.musicRisk && (
        <span className="absolute right-3 top-3 whitespace-nowrap rounded-full bg-amber-400/15 px-2.5 py-1 text-xs font-semibold text-amber-400">
          Music risk
        </span>
      )}

      {/* speaker label */}
      <div className="absolute inset-x-0 bottom-[21%] flex justify-center">
        <span className="rounded-full bg-black/45 px-3 py-1 text-xs font-medium tracking-wide text-white/85 backdrop-blur-sm">
          {clip.speakers}
        </span>
      </div>

      {/* burned-in captions */}
      <div className="absolute inset-x-0 bottom-[7%] flex justify-center px-5" aria-hidden="true">
        <p className="max-w-[92%] rounded-lg bg-black/70 px-3.5 py-2 text-center text-[15px] font-bold leading-snug text-white shadow-lg">
          {words.map((w, i) => (
            <span
              key={i}
              className={cn(
                "transition-colors duration-200 ease-out",
                i === active ? "rounded-sm bg-signal px-1 text-night" : undefined,
              )}
            >
              {w}
              {i < words.length - 1 ? " " : ""}
            </span>
          ))}
        </p>
      </div>

      {/* progress + play control */}
      {!staticMode && onTogglePlay && (
        <>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={playing ? "Pause preview" : "Play preview"}
            aria-pressed={playing}
            className="absolute inset-0 flex items-center justify-center transition-opacity duration-200"
          >
            {!playing && (
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/60 ring-1 ring-white/25 backdrop-blur-sm transition-transform duration-200 hover:scale-105">
                <svg viewBox="0 0 24 24" className="ml-1 h-7 w-7 fill-white" aria-hidden="true">
                  <path d="M7 4.5 L19 12 L7 19.5 Z" stroke="#fff" strokeWidth={2} strokeLinejoin="round" />
                </svg>
              </span>
            )}
          </button>
          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15" aria-hidden="true">
            <div
              className="h-full bg-signal transition-[width] duration-500 ease-out"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        </>
      )}
    </div>
  );
}
