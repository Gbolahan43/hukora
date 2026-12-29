"use client";

import { useState } from "react";
import Link from "next/link";
import { SAMPLE_CLIPS, type Clip } from "@/lib/mock-data";
import { MEDIA_CLIPS } from "./media";
import { ManagedVideo } from "./ManagedVideo";
import { CaptionWords } from "./Caption";
import { MaskedLines } from "./Reveal";
import { cn, fmtDuration } from "../cn";

function selectedHook(clip: Clip) {
  return clip.hooks.find((h) => h.id === clip.selectedHookId) ?? clip.hooks[0];
}

/**
 * Your week: a quiet index of five clips on hairlines. One large preview sits
 * in a fixed right column, top-aligned with the first row, sticky, and sized
 * to fit the list's height; beneath it only the hook line and the review
 * button (the rows already carry retention, length and start time).
 * Hovering/focusing a row dims the others to 65%, italicises its title, and
 * crossfades the preview (350ms). Only the active preview video decodes.
 */
export function YourWeek() {
  const clips = SAMPLE_CLIPS.slice(0, 5);
  const [active, setActive] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);

  const current = clips[active];
  const currentHook = selectedHook(current);

  const activate = (i: number, fromHover: boolean) => {
    setActive(i);
    if (fromHover) setHovered(i);
  };

  return (
    <section id="week" className="mx-auto w-full max-w-[1320px] scroll-mt-24 px-5 pb-[88px] md:px-8 lg:pb-40">
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-fog">Your week · Sample episode</p>
      <h2 className="mt-4 font-display-serif text-[40px] leading-[1.0] text-ivory md:text-[72px]">
        <MaskedLines
          lines={[
            <>
              Your week, <em className="italic">ranked</em>.
            </>,
          ]}
        />
      </h2>
      <p className="mt-4 max-w-md text-base leading-[1.6] text-fog">
        Ordered by expected retention. Hover or tap a row to preview it.
      </p>

      <div className="mt-12 grid gap-10 lg:mt-16 lg:grid-cols-12 lg:gap-12">
        {/* Index */}
        <div className="order-2 lg:order-1 lg:col-span-7" onMouseLeave={() => setHovered(null)}>
          <div className="border-t border-hairline">
            {clips.map((clip, i) => {
              const media = MEDIA_CLIPS[i];
              const isActive = i === active;
              const dimmed = hovered !== null && i !== hovered;
              return (
                <button
                  key={clip.id}
                  type="button"
                  aria-pressed={isActive}
                  aria-label={`Preview clip ${i + 1}: ${clip.title}`}
                  onMouseEnter={() => activate(i, true)}
                  onFocus={() => activate(i, true)}
                  onClick={() => activate(i, false)}
                  className={cn(
                    "flex min-h-[84px] w-full items-center gap-4 border-b border-hairline py-6 text-left transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:gap-6",
                    dimmed && "opacity-65",
                  )}
                >
                  <span
                    className={cn("w-8 flex-none text-sm tabular-nums", dimmed ? "text-[#e6dfce]" : "text-fog")}
                    aria-hidden="true"
                  >
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={media.poster}
                    alt=""
                    width={40}
                    height={56}
                    loading="lazy"
                    className="h-14 w-10 flex-none rounded-[4px] object-cover ring-1 ring-white/10 lg:hidden"
                  />
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block font-display-serif text-[26px] leading-[1.15] md:text-[32px]",
                        dimmed ? "text-white" : "text-ivory",
                        (isActive || hovered === i) && "italic",
                      )}
                    >
                      {clip.title}
                    </span>
                    <span className={cn("mt-1 block text-sm", dimmed ? "text-[#e6dfce]" : "text-fog")}>
                      {clip.topic} · {fmtDuration(clip.durationSec)}
                      <span className="hidden sm:inline"> · starts {clip.startTime}</span>
                    </span>
                  </span>
                  <span className="flex-none text-right">
                    <span className={cn("block text-lg tabular-nums", dimmed ? "text-white" : "text-ivory")}>
                      {clip.expectedRetention}%
                    </span>
                    <span className={cn("block text-[11px] uppercase tracking-[0.14em]", dimmed ? "text-[#e6dfce]" : "text-fog")}>
                      Expected
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-fog">
            Sample data from “Shipping Small”, Ep. 24. Footage is sample stock — the people shown
            are performers, not customers.
          </p>
          <Link href="/app" className="group mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-ivory">
            <span className="underline decoration-ivory/30 underline-offset-4 transition-colors group-hover:decoration-signal">
              See all eight clips in the sample review
            </span>
            <span aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1">
              →
            </span>
          </Link>
        </div>

        {/* Fixed preview, top-aligned with the first row */}
        <div className="order-1 lg:order-2 lg:col-span-5">
          <div className="sticky top-[84px] lg:top-28">
            <div className="relative mx-auto aspect-[9/16] h-[52svh] max-h-[520px] w-auto overflow-hidden rounded-[14px] bg-night-2 ring-1 ring-white/10 lg:h-[500px] lg:max-h-none">
              {clips.map((clip, i) => {
                const media = MEDIA_CLIPS[i];
                return (
                  <div
                    key={clip.id}
                    aria-hidden={i !== active}
                    className={cn(
                      "absolute inset-0 transition-opacity duration-[350ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
                      i === active ? "opacity-100" : "opacity-0",
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={media.poster} alt="" className="absolute inset-0 h-full w-full object-cover" />
                    <ManagedVideo
                      src={media.video}
                      poster={media.poster}
                      active={i === active}
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  </div>
                );
              })}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/75 via-black/25 to-transparent" aria-hidden="true" />
              <span className="absolute left-4 top-4 z-10 rounded-full bg-black/45 px-3 py-1 text-[11px] font-medium tracking-[0.14em] text-ivory">
                SAMPLE FOOTAGE
              </span>
              <CaptionWords
                key={current.id}
                text={`“${currentHook.text}”`}
                className="absolute inset-x-6 bottom-[4rem] z-10 line-clamp-2 text-center text-[17px] font-bold leading-[1.3] [text-shadow:0_1px_12px_rgba(0,0,0,0.6)]"
              />
            </div>

            <div className="mx-auto mt-5 max-w-[520px] lg:max-w-none">
              <p className="text-base leading-[1.6] text-fog">“{currentHook.text}”</p>
              <Link
                href={`/app?clip=${current.id}`}
                className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-hairline px-5 text-sm font-medium text-ivory transition-colors duration-300 hover:border-ivory/50"
              >
                Open in sample review
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
