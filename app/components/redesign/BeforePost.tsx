"use client";

import { useEffect, useRef, useState } from "react";
import { SAMPLE_CLIPS, checksForClip } from "@/lib/mock-data";
import { CaptionWords } from "./Caption";
import { MaskedLines } from "./Reveal";
import { cn } from "../cn";

const audioClip = SAMPLE_CLIPS[1];
const riskClip = SAMPLE_CLIPS[4];
const hook = audioClip.hooks.find((h) => h.id === audioClip.selectedHookId) ?? audioClip.hooks[0];

/**
 * Before you post: one video whose audio switches between the raw take
 * (hiss, muffled) and Voice Clean (cleaned, normalised), plus the safety
 * checklist. The stock footage has no audio track, so the demo line is a
 * synthesized voice — labelled as demonstration audio. The music warning
 * appears exactly once, inside the checklist. Nothing promises claim-free.
 */
export function BeforePost() {
  const [mode, setMode] = useState<"before" | "after">("after");
  const [soundOn, setSoundOn] = useState(false);
  const [inView, setInView] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const checks = checksForClip(riskClip);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => setInView(e.isIntersecting)),
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (!inView) {
      // Off screen: unload entirely so it never decodes in the background.
      v.pause();
      if (v.dataset.src) {
        v.removeAttribute("src");
        v.load();
        delete v.dataset.src;
      }
      return;
    }
    const target = mode === "after" ? "/media/audio-after.mp4" : "/media/audio-before.mp4";
    if (v.dataset.src !== target) {
      v.src = target;
      v.dataset.src = target;
      v.load();
    }
    v.muted = !soundOn; // sound only after an explicit click (video or switch)
    v.play().catch(() => undefined);
  }, [mode, inView, soundOn]);

  const flip = (m: "before" | "after") => {
    setSoundOn(true); // the switch click is a deliberate sound-on gesture
    setMode(m);
  };

  const toggleSound = () => setSoundOn((s) => !s);

  return (
    <section id="before" className="mx-auto w-full max-w-[1320px] scroll-mt-24 px-5 py-[88px] md:px-8 lg:py-40">
      <h2 className="font-display-serif text-[40px] leading-[1.0] text-ivory md:text-[72px]">
        <MaskedLines lines={[<>Before you post.</>]} />
      </h2>
      <p className="mt-4 max-w-xl text-base leading-[1.6] text-fog">
        Risks flagged early — while there is still time to fix them. Flip the switch and hear
        what Voice Clean does.
      </p>

      <div className="mt-14 grid gap-12 lg:mt-20 lg:grid-cols-12 lg:gap-14">
        {/* Video + audio switch */}
        <div className="lg:col-span-5">
          <div ref={wrapRef}>
            <div
              onClick={toggleSound}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  toggleSound();
                }
              }}
              role="button"
              tabIndex={0}
              aria-label={soundOn ? "Mute sample video" : "Unmute sample video"}
              className="relative mx-auto aspect-[9/16] h-[520px] max-h-[62svh] w-auto cursor-pointer overflow-hidden rounded-[14px] bg-night-2 ring-1 ring-white/10 lg:h-[600px] lg:max-h-none"
            >
              <video
                ref={videoRef}
                className="h-full w-full object-cover"
                poster="/media/clip-02.webp"
                muted
                loop
                playsInline
                preload="metadata"
                aria-label="Clip 02 audio demonstration"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/75 via-black/25 to-transparent" aria-hidden="true" />
              <span className="absolute left-4 top-4 rounded-full bg-black/45 px-3 py-1 text-[11px] font-medium tracking-[0.14em] text-ivory">
                SAMPLE FOOTAGE
              </span>
              <span className="pointer-events-none absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1 text-[11px] font-medium tracking-[0.14em] text-ivory">
                {soundOn ? (
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" stroke="none" />
                    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                    <path d="M18.4 5.6a9 9 0 0 1 0 12.8" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" stroke="none" />
                    <path d="m16 9.5 5 5M21 9.5l-5 5" />
                  </svg>
                )}
                {soundOn ? "SOUND ON" : "TAP FOR SOUND"}
              </span>
              <CaptionWords
                text={`“${hook.text}”`}
                className="absolute inset-x-6 bottom-[4rem] line-clamp-2 text-center text-[18px] font-bold leading-[1.3] [text-shadow:0_1px_12px_rgba(0,0,0,0.6)]"
              />
            </div>

            <div className="mx-auto mt-5 max-w-[520px] lg:max-w-none">
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-fog">Voice Clean</p>
              <div className="mt-3 inline-flex rounded-full border border-hairline p-1" role="group" aria-label="Audio before or after Voice Clean">
                {(["before", "after"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={mode === m}
                    onClick={() => flip(m)}
                    className={cn(
                      "min-h-11 rounded-full px-6 text-sm font-medium capitalize transition-colors duration-300",
                      mode === m ? "bg-ivory text-night" : "text-fog hover:text-ivory",
                    )}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-sm leading-relaxed text-fog">
                Demonstration audio — a synthesized voice line over the sample clip; “before” adds
                room hiss, “after” is the cleaned take. Your uploads keep their own sound.
              </p>
              <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-hairline pt-5">
                <div>
                  <dt className="text-[11px] uppercase tracking-[0.14em] text-fog">Noise floor · before</dt>
                  <dd className="mt-1 text-base tabular-nums text-ivory">{audioClip.audio.before.noiseFloorDb} dB</dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-[0.14em] text-fog">Noise floor · after</dt>
                  <dd className="mt-1 text-base tabular-nums text-ivory">{audioClip.audio.after.noiseFloorDb} dB</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        {/* Checklist (music warning lives here, once) */}
        <div className="lg:col-span-7">
          <h3 className="font-display-serif text-[26px] leading-[1.15] text-ivory md:text-[32px]">
            Clip 05 — “{riskClip.title}”
          </h3>
          <ul className="mt-6 border-t border-hairline">
            {checks.map((check) => {
              const isReview = check.status === "review";
              return (
                <li key={check.id} className="flex gap-4 border-b border-hairline py-5">
                  <span
                    className={cn(
                      "mt-0.5 flex h-7 w-7 flex-none items-center justify-center rounded-full border",
                      isReview ? "border-signal text-signal" : "border-ivory/35 text-ivory",
                    )}
                    aria-hidden="true"
                  >
                    {isReview ? (
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
                        <path d="M12 5v9" />
                        <path d="M12 17.5v.5" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 12.5 L9.5 18 L20 6.5" />
                      </svg>
                    )}
                  </span>
                  <div>
                    <p className="text-base font-medium text-ivory">
                      {check.label}
                      <span className={cn("ml-3 text-sm", isReview ? "text-signal" : "text-fog")}>
                        {isReview ? "Needs attention" : "Checked"}
                      </span>
                    </p>
                    <p className="mt-1 max-w-xl text-base leading-[1.6] text-fog">{check.detail}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
