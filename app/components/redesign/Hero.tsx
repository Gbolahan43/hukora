"use client";

import { useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useRouter } from "next/navigation";
import { SAMPLE_CLIPS } from "@/lib/mock-data";
import { MEDIA_CLIPS } from "./media";
import { ManagedVideo } from "./ManagedVideo";
import { CaptionWords } from "./Caption";
import { FadeReveal, MaskedLines } from "./Reveal";
import { cn, prefersReducedMotion } from "../cn";

const STEPS = ["Reading your episode", "Finding the moments", "Writing the hooks", "Checking risks"];

function isValidLink(v: string): boolean {
  const s = v.trim();
  if (!s) return false;
  try {
    const u = new URL(s);
    if (!/^(https?:)?$/.test(u.protocol)) return false;
    return (
      /(youtube\.com|youtu\.be|vimeo\.com)/.test(u.hostname) ||
      /\.(mp4|mov|webm|m4a|mp3|wav)$/.test(u.pathname.toLowerCase())
    );
  } catch {
    return false;
  }
}

function finePointer(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(hover:hover) and (pointer:fine)").matches &&
    !prefersReducedMotion()
  );
}

export function Hero() {
  const router = useRouter();
  const [link, setLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<number | null>(null);
  const stackRef = useRef<HTMLDivElement | null>(null);
  const lightRef = useRef<HTMLDivElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  const firstClip = SAMPLE_CLIPS[0];
  const hook = firstClip.hooks.find((h) => h.id === firstClip.selectedHookId) ?? firstClip.hooks[0];
  const front = MEDIA_CLIPS[0];
  const backLeft = MEDIA_CLIPS[7]; // face on the left of frame — reads when fanned left
  const backRight = MEDIA_CLIPS[2]; // close-up face — reads when fanned right

  const runDemo = () => {
    setError(null);
    setStep(0);
    let s = 0;
    const id = setInterval(
      () => {
        s += 1;
        if (s > 3) {
          clearInterval(id);
          router.push(`/app?clip=${firstClip.id}`);
        } else {
          setStep(s);
        }
      },
      prefersReducedMotion() ? 160 : 700,
    );
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isValidLink(link)) {
      setError("That doesn’t look like a video link. Paste a YouTube, Vimeo or direct media link — or use “See a sample”.");
      return;
    }
    setError(null);
    runDemo();
  };

  /* Hero stack tilts toward the cursor (max 4°) with a soft light across the
     front card. Direct style writes only — no React re-render per move. */
  const onStackMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!finePointer() || !stackRef.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    stackRef.current.style.transform = `perspective(1200px) rotateY(${(px * 8).toFixed(2)}deg) rotateX(${(-py * 6).toFixed(2)}deg)`;
    if (lightRef.current) {
      const x = ((px + 0.5) * 100).toFixed(1);
      const y = ((py + 0.5) * 100).toFixed(1);
      lightRef.current.style.background = `radial-gradient(ellipse 72% 52% at ${x}% ${y}%, rgba(244,239,230,0.17), rgba(244,239,230,0) 62%)`;
      lightRef.current.style.opacity = "1";
    }
  };

  const onStackLeave = () => {
    if (stackRef.current) stackRef.current.style.transform = "perspective(1200px) rotateY(0deg) rotateX(0deg)";
    if (lightRef.current) lightRef.current.style.opacity = "0";
  };

  /* Primary button drifts up to 6px toward the cursor. */
  const onBtnMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!finePointer() || !btnRef.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    const dx = ((e.clientX - r.left) / r.width - 0.5) * 12;
    const dy = ((e.clientY - r.top) / r.height - 0.5) * 12;
    btnRef.current.style.transform = `translate(${dx.toFixed(1)}px, ${Math.max(-6, Math.min(6, dy)).toFixed(1)}px)`;
  };

  const onBtnLeave = () => {
    if (btnRef.current) btnRef.current.style.transform = "";
  };

  return (
    <section id="top" className="relative overflow-hidden">
      <div className="mx-auto grid w-full max-w-[1320px] items-center gap-10 px-5 pb-16 pt-24 md:px-8 lg:min-h-svh lg:grid-cols-12 lg:gap-10 lg:pb-24 lg:pt-28">
        {/* Copy + entry */}
        <div className="relative z-10 min-w-0 lg:col-span-7">
          <h1 className="font-display-serif text-[46px] leading-[0.98] tracking-[-0.01em] text-ivory sm:text-[64px] lg:text-[92px] lg:leading-[0.95] xl:text-[104px]">
            <MaskedLines
              immediate
              lines={[
                <>One video.</>,
                <>
                  <span className="italic text-signal">A week</span> of Shorts.
                </>,
              ]}
            />
          </h1>

          <FadeReveal immediate delay={240}>
            <p className="mt-5 max-w-[34rem] text-[17px] leading-[1.55] text-fog lg:mt-6 lg:text-[20px]">
              Hukora finds the moments, writes the hooks, cleans the audio and flags risks before
              you post.
            </p>
          </FadeReveal>

          <FadeReveal immediate delay={380}>
            <div id="hero-entry" className="mt-7 max-w-[34rem] lg:mt-9">
              {step === null ? (
                <form onSubmit={onSubmit} noValidate>
                  <label htmlFor="hero-link" className="sr-only">
                    Paste a video link
                  </label>
                  <div
                    className={cn(
                      "flex h-16 items-center gap-2 rounded-full border bg-night-2 p-2 pl-5 transition-colors duration-300",
                      error ? "border-[#ff6b57]" : "border-hairline focus-within:border-ivory/50",
                    )}
                  >
                    <input
                      id="hero-link"
                      type="url"
                      inputMode="url"
                      autoComplete="off"
                      placeholder="Paste a video link"
                      value={link}
                      onChange={(e) => {
                        setLink(e.target.value);
                        if (error) setError(null);
                      }}
                      aria-invalid={!!error}
                      aria-describedby={error ? "hero-link-error" : undefined}
                      className="min-w-0 flex-1 bg-transparent text-base text-ivory outline-none placeholder:text-fog/80 focus-visible:outline-none"
                    />
                    <button
                      ref={btnRef}
                      type="submit"
                      onPointerMove={onBtnMove}
                      onPointerLeave={onBtnLeave}
                      className="h-12 flex-none rounded-full bg-signal-dark px-5 text-sm font-medium text-white transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform hover:bg-signal-ink sm:px-6"
                    >
                      Try it free
                    </button>
                  </div>
                  {error && (
                    <p id="hero-link-error" role="alert" className="mt-3 text-sm text-[#ffa69e]">
                      {error}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-fog lg:mt-4">
                    <button
                      type="button"
                      onClick={runDemo}
                      className="inline-flex min-h-11 items-center underline decoration-ivory/30 underline-offset-4 transition-colors hover:text-ivory hover:decoration-signal"
                    >
                      See a sample
                    </button>
                    <span>Demo uses sample data — nothing is uploaded.</span>
                  </div>
                </form>
              ) : (
                <div role="status" aria-label="Processing your video" className="rounded-[4px] border border-hairline bg-night-2 p-6">
                  <p className="text-sm font-medium text-ivory">Working on your video…</p>
                  <ol className="mt-5 space-y-3">
                    {STEPS.map((label, i) => (
                      <li key={label} className={cn("flex items-center gap-3 text-sm", i <= step ? "text-ivory" : "text-fog/60")}>
                        <span
                          className={cn(
                            "flex h-6 w-6 flex-none items-center justify-center rounded-full border text-[11px] tabular-nums",
                            i < step ? "border-ivory/60 text-ivory" : i === step ? "border-signal text-signal" : "border-hairline text-fog/60",
                          )}
                          aria-hidden="true"
                        >
                          {i < step ? (
                            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
                              <path d="M4 12.5 L9.5 18 L20 6.5" />
                            </svg>
                          ) : (
                            i + 1
                          )}
                        </span>
                        {label}
                      </li>
                    ))}
                  </ol>
                  <p className="mt-5 text-sm leading-relaxed text-fog">Then we’ll open the sample week so you can review it.</p>
                </div>
              )}
            </div>
          </FadeReveal>
        </div>

        {/* One large playing clip, two smaller clips fanned behind at ~60% brightness */}
        <div className="mt-2 min-w-0 lg:mt-0 lg:col-span-5">
          <div
            className="relative h-[470px] sm:h-[610px] lg:h-[74svh] lg:max-h-[780px]"
            onPointerMove={onStackMove}
            onPointerLeave={onStackLeave}
          >
            <div
              ref={stackRef}
              className="absolute inset-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
              style={{ transform: "perspective(1200px)" }}
            >
              <figure aria-hidden="true" className="absolute left-[1%] top-[7%] z-10 aspect-[9/16] w-[44%] rotate-[-5deg] overflow-hidden rounded-[14px] ring-1 ring-white/10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={backLeft.poster} alt="" className="h-full w-full object-cover brightness-[0.62]" />
              </figure>
              <figure aria-hidden="true" className="absolute right-[1%] top-[11%] z-10 aspect-[9/16] w-[44%] rotate-[5deg] overflow-hidden rounded-[14px] ring-1 ring-white/10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={backRight.poster} alt="" className="h-full w-full object-cover brightness-[0.62]" />
              </figure>
              <figure className="absolute left-1/2 top-1/2 z-20 aspect-[9/16] w-[68%] max-w-[330px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[14px] ring-1 ring-white/15 sm:w-[56%]">
                <ManagedVideo src={front.video} poster={front.poster} className="h-full w-full object-cover" />
                <div
                  ref={lightRef}
                  className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300"
                  aria-hidden="true"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/70 via-black/25 to-transparent" aria-hidden="true" />
                <span className="absolute left-4 top-4 rounded-full bg-black/45 px-3 py-1 text-[11px] font-medium tracking-[0.14em] text-ivory">
                  SAMPLE FOOTAGE
                </span>
                {/* Caption: HTML over video, bold Shorts style, current word highlighted */}
                <CaptionWords
                  text={`“${hook.text}”`}
                  className="absolute inset-x-4 bottom-16 line-clamp-2 text-center text-[15px] font-bold leading-[1.3] [text-shadow:0_1px_12px_rgba(0,0,0,0.55)] lg:text-[17px]"
                />
              </figure>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
