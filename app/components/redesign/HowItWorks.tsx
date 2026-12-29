"use client";

import { useEffect, useRef, useState } from "react";
import { MEDIA_CLIPS } from "./media";
import { MaskedLines } from "./Reveal";
import { cn } from "../cn";

const STEPS = [
  {
    title: "Paste your link",
    body: "One episode in — a YouTube or Vimeo link, or a direct upload. No timeline scrubbing, no folder archaeology.",
    media: "/media/episode.webp",
    alt: "Two hosts recording in a studio",
  },
  {
    title: "Voice Clean",
    body: "Hiss, hum and room echo come off first, so every clip starts from sound you’d happily post.",
    media: MEDIA_CLIPS[1].poster,
    alt: "A broadcaster at a studio microphone",
  },
  {
    title: "Clip Studio finds the moments",
    body: "The episode is read as one argument, and the eight moments that can stand alone — claim, evidence, payoff — come out first.",
    media: MEDIA_CLIPS[6].poster,
    alt: "A guest speaking into a studio microphone",
  },
  {
    title: "Hook Lab writes the hooks",
    body: "Three opening lines per clip, each lifted from the speaker’s own words — never invented clickbait.",
    media: MEDIA_CLIPS[0].poster,
    alt: "A host speaking into a studio microphone",
  },
  {
    title: "Safety Check flags risks",
    body: "Length, format, captions and likely music risks are checked before you post — an early warning, never a guarantee.",
    media: MEDIA_CLIPS[4].poster,
    alt: "A producer at a studio console",
  },
  {
    title: "Retention Coach learns",
    body: "After posting, actual retention replaces the prediction. Next week’s ranking is built from the difference.",
    media: MEDIA_CLIPS[2].poster,
    alt: "A guest mid-sentence at a studio microphone",
  },
];

/**
 * Six steps in one pinned panel: the panel sticks while the step triggers
 * scroll past, and its media + text change to the step in the middle band.
 */
export function HowItWorks() {
  const [active, setActive] = useState(0);
  const zoneRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = zoneRef.current;
    if (!root) return;
    const triggers = Array.from(root.querySelectorAll<HTMLElement>("[data-step-trigger]"));
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.stepTrigger));
        });
      },
      { rootMargin: "-42% 0px -42% 0px", threshold: 0 },
    );
    triggers.forEach((t) => io.observe(t));
    return () => io.disconnect();
  }, []);

  const step = STEPS[active];

  return (
    <section id="how" className="mx-auto w-full max-w-[1320px] scroll-mt-24 px-5 py-[88px] md:px-8 lg:py-40">
      <h2 className="font-display-serif text-[40px] leading-[1.0] text-ivory md:text-[72px]">
        <MaskedLines lines={[<>How it <em className="italic">works</em>.</>]} />
      </h2>
      <p className="mt-4 max-w-xl text-base leading-[1.6] text-fog">Six steps, one sitting. Keep scrolling.</p>

      <div ref={zoneRef} className="relative mt-14 lg:mt-20">
        {/* Pinned panel */}
        <div className="sticky top-[80px] h-[calc(100svh-160px)] max-h-[880px] min-h-[420px] lg:top-24 lg:h-[calc(100svh-180px)]">
          <div className="relative grid h-full grid-rows-[minmax(0,1fr)_auto] overflow-hidden rounded-[4px] border border-hairline bg-night-2 lg:grid-cols-2 lg:grid-rows-1">
            <div className="relative h-full min-h-0 overflow-hidden">
              {STEPS.map((s, i) => (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  key={s.title}
                  src={s.media}
                  alt={i === active ? s.alt : ""}
                  aria-hidden={i !== active}
                  className={cn(
                    "absolute inset-0 h-full w-full object-cover transition-opacity duration-[350ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
                    i === active ? "opacity-100" : "opacity-0",
                  )}
                />
              ))}
              <span className="absolute left-4 top-4 rounded-full bg-black/45 px-3 py-1 text-[11px] font-medium tracking-[0.14em] text-ivory">
                SAMPLE FOOTAGE
              </span>
            </div>
            <div className="flex flex-col justify-center p-7 sm:p-10 lg:p-12">
              <p className="text-sm tabular-nums text-fog">
                Step {active + 1} <span aria-hidden="true">/</span> {STEPS.length}
              </p>
              <h3 key={step.title} className="caption-in mt-4 font-display-serif text-[32px] leading-[1.15] text-ivory lg:text-[40px]">
                {step.title}
              </h3>
              <p className="mt-4 max-w-md text-base leading-[1.65] text-fog">{step.body}</p>
              <div className="mt-8 flex gap-2" aria-hidden="true">
                {STEPS.map((s, i) => (
                  <span
                    key={s.title}
                    className={cn(
                      "h-1 rounded-full transition-all duration-300",
                      i === active ? "w-8 bg-signal" : "w-4 bg-ivory/25",
                    )}
                  />
                ))}
              </div>
            </div>
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute bottom-4 right-5 z-10 flex items-center gap-1.5 text-fog transition-opacity duration-500",
                active === STEPS.length - 1 ? "opacity-0" : "opacity-100",
              )}
            >
              <span className="text-[11px] font-medium uppercase tracking-[0.18em]">Keep scrolling</span>
              <svg viewBox="0 0 24 24" className="h-4 w-4 motion-safe:animate-bounce" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </div>
        </div>

        {/* Scroll triggers */}
        {STEPS.map((s, i) => (
          <div key={s.title} data-step-trigger={i} aria-hidden="true" className="h-[52svh] lg:h-[62svh]" />
        ))}
      </div>
    </section>
  );
}
