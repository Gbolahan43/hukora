"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { SAMPLE_CLIPS } from "@/lib/mock-data";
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

export function ClosingCta() {
  const router = useRouter();
  const [link, setLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<number | null>(null);

  const runDemo = () => {
    setError(null);
    setStep(0);
    let s = 0;
    const id = setInterval(
      () => {
        s += 1;
        if (s > 3) {
          clearInterval(id);
          router.push(`/app?clip=${SAMPLE_CLIPS[0].id}`);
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

  return (
    <section id="start" className="mx-auto w-full max-w-[1320px] scroll-mt-24 px-5 py-[88px] md:px-8 lg:py-40">
      <h2 className="max-w-[24ch] font-display-serif text-[44px] leading-[1.02] text-ivory md:text-[72px]">
        <MaskedLines
          lines={[
            <>Your next episode is</>,
            <>
              a week of <span className="italic text-signal">Shorts</span>.
            </>,
          ]}
        />
      </h2>
      <FadeReveal delay={160}>
        <p className="mt-5 max-w-xl text-[18px] leading-[1.55] text-fog lg:text-[20px]">
          Paste a link and see the ranked week it could become — hooks, checks and all.
        </p>
      </FadeReveal>

      <FadeReveal delay={260}>
        <div className="mt-10 max-w-[34rem]">
          {step === null ? (
            <form id="closing-form" onSubmit={onSubmit} noValidate>
              <label htmlFor="closing-link" className="sr-only">
                Paste a video link
              </label>
              <div
                className={cn(
                  "flex h-16 items-center gap-2 rounded-full border bg-night-2 p-2 pl-5 transition-colors duration-300",
                  error ? "border-[#ff6b57]" : "border-hairline focus-within:border-ivory/50",
                )}
              >
                <input
                  id="closing-link"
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
                  aria-describedby={error ? "closing-link-error" : undefined}
                  className="min-w-0 flex-1 bg-transparent text-base text-ivory outline-none placeholder:text-fog/80 focus-visible:outline-none"
                />
                <button
                  type="submit"
                  className="h-12 flex-none rounded-full bg-signal-dark px-5 text-sm font-medium text-white transition-colors duration-300 hover:bg-signal-ink sm:px-6"
                >
                  Try it free
                </button>
              </div>
              {error && (
                <p id="closing-link-error" role="alert" className="mt-3 text-sm text-[#ffa69e]">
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
    </section>
  );
}
