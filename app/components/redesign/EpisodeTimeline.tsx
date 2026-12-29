"use client";

import { useEffect, useRef, useState } from "react";
import { SAMPLE_CLIPS } from "@/lib/mock-data";
import { MEDIA_CLIPS } from "./media";
import { ManagedVideo } from "./ManagedVideo";
import { MaskedLines } from "./Reveal";
import { cn, fmtDuration } from "../cn";

/**
 * One episode, eight clips: a single timeline. The episode still sits in a
 * sticky stage; as each moment row scrolls through center, its clip card
 * lifts out of the frame (only that one video decodes).
 */
export function EpisodeTimeline() {
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = listRef.current;
    if (!root) return;
    const rows = Array.from(root.querySelectorAll<HTMLElement>("[data-ep-row]"));
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.epRow));
        });
      },
      { rootMargin: "-42% 0px -42% 0px", threshold: 0 },
    );
    rows.forEach((r) => io.observe(r));
    return () => io.disconnect();
  }, []);

  const toSec = (t: string) => {
    const [m, s] = t.split(":").map(Number);
    return m * 60 + s;
  };
  const timeline = [...SAMPLE_CLIPS].sort((a, b) => toSec(a.startTime) - toSec(b.startTime));
  const current = timeline[active];
  const media = MEDIA_CLIPS[current.rank - 1];

  return (
    <section id="episode" className="mx-auto w-full max-w-[1320px] scroll-mt-24 px-5 py-[88px] md:px-8 lg:py-40">
      <h2 className="font-display-serif text-[40px] leading-[1.0] text-ivory md:text-[72px]">
        <MaskedLines lines={[<>One episode. Eight clips.</>]} />
      </h2>
      <p className="mt-4 max-w-xl text-base leading-[1.6] text-fog">
        45 minutes in — the markers show where each clip begins. Scroll, and each moment lifts
        into a Short.
      </p>

      <div className="mt-14 grid gap-12 lg:mt-20 lg:grid-cols-12 lg:gap-14">
        {/* Sticky stage */}
        <div className="lg:col-span-5">
          <div className="sticky top-[84px] lg:top-28">
            <div className="relative overflow-hidden rounded-[14px] ring-1 ring-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/media/episode.webp" alt="Two hosts recording in a studio" className="aspect-[16/10] w-full object-cover" />
              <span className="absolute left-4 top-4 rounded-full bg-black/45 px-3 py-1 text-[11px] font-medium tracking-[0.14em] text-ivory">
                SAMPLE FOOTAGE
              </span>
              <div
                key={current.id}
                className="caption-in absolute bottom-4 right-4 aspect-[9/16] w-[34%] overflow-hidden rounded-[10px] ring-1 ring-white/20"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={media.poster} alt="" className="absolute inset-0 h-full w-full object-cover" />
                <ManagedVideo src={media.video} poster={media.poster} className="absolute inset-0 h-full w-full object-cover" />
              </div>
            </div>
            <p className="mt-4 flex items-baseline gap-3 text-sm text-fog">
              <span className="tabular-nums text-signal">{current.startTime}</span>
              <span className="font-display-serif text-xl italic leading-snug text-ivory">{current.title}</span>
            </p>
          </div>
        </div>

        {/* Timeline */}
        <div ref={listRef} className="lg:col-span-7">
          <div className="border-t border-hairline">
            {timeline.map((clip, i) => {
              const isActive = i === active;
              return (
                <div
                  key={clip.id}
                  data-ep-row={i}
                  className="flex min-h-[132px] items-center gap-5 border-b border-hairline py-6 md:gap-8"
                >
                  <span
                    className={cn(
                      "w-14 flex-none text-base tabular-nums transition-colors duration-300",
                      isActive ? "text-signal" : "text-fog",
                    )}
                  >
                    {clip.startTime}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block font-display-serif text-[26px] leading-[1.15] text-ivory transition-all duration-300 md:text-[32px]",
                        isActive && "italic",
                      )}
                    >
                      {clip.title}
                    </span>
                    <span className="mt-1 block text-sm text-fog">
                      {clip.topic} · {fmtDuration(clip.durationSec)} · {clip.speakers}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "hidden h-2 w-2 flex-none rounded-full transition-colors duration-300 sm:block",
                      isActive ? "bg-signal" : "bg-ivory/25",
                    )}
                    aria-hidden="true"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
