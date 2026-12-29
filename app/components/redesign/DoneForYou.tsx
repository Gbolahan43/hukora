"use client";

import { useState, type FormEvent } from "react";
import { MaskedLines } from "./Reveal";

/**
 * Done-For-You, invitation style. From $300/month. Makes no claim about
 * client numbers or reply times.
 */
export function DoneForYou() {
  const [sentName, setSentName] = useState<string | null>(null);

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setSentName(String(data.get("dfy-name") ?? "").trim() || "there");
  };

  const inputCls =
    "mt-2 w-full rounded-[4px] border border-hairline bg-night px-4 py-3.5 text-base text-ivory outline-none transition-colors placeholder:text-fog/60 focus:border-ivory/50";
  const labelCls = "text-xs font-medium uppercase tracking-[0.14em] text-fog";

  return (
    <section id="done-for-you" className="mx-auto w-full max-w-[1320px] scroll-mt-24 px-5 py-[88px] md:px-8 lg:py-40">
      <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-5">
          <div className="relative overflow-hidden rounded-[14px] ring-1 ring-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/media/dfy.webp" alt="An editor’s mixing console" className="aspect-[4/5] w-full object-cover" />
          </div>
          <p className="mt-3 text-sm text-fog">Sample footage</p>
        </div>

        <div className="lg:col-span-7">
          <p className="font-display-serif text-xl italic text-fog">An invitation to hand over the editing.</p>
          <h2 className="mt-4 font-display-serif text-[40px] leading-[1.02] text-ivory md:text-[64px]">
            <MaskedLines
              lines={[
                <>We run it,</>,
                <>
                  you <em className="italic">approve</em>.
                </>,
              ]}
            />
          </h2>
          <p className="mt-5 max-w-xl text-base leading-[1.65] text-fog">
            Send us your episode. We return a ranked week — hooks written in your own words, audio
            cleaned, risks flagged — and nothing posts without your approval.
          </p>
          <p className="mt-8 flex items-baseline gap-2">
            <span className="font-display-serif text-[44px] leading-none text-ivory">from $300</span>
            <span className="text-base text-fog">/month</span>
          </p>

          {sentName !== null ? (
            <div role="status" className="mt-10 max-w-xl rounded-[4px] border border-hairline bg-night-2 p-8">
              <h3 className="font-display-serif text-[28px] leading-tight text-ivory">Thanks, {sentName}.</h3>
              <p className="mt-2 text-base leading-relaxed text-fog">
                We’ll be in touch about your show. (Demo form — nothing was sent.)
              </p>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="mt-10 max-w-xl space-y-5">
              <div>
                <label htmlFor="dfy-name" className={labelCls}>Your name</label>
                <input id="dfy-name" name="dfy-name" type="text" required autoComplete="name" placeholder="Maya Chen" className={inputCls} />
              </div>
              <div>
                <label htmlFor="dfy-email" className={labelCls}>Email</label>
                <input id="dfy-email" name="dfy-email" type="email" required autoComplete="email" placeholder="maya@yourshow.com" className={inputCls} />
              </div>
              <div>
                <label htmlFor="dfy-show" className={labelCls}>Your show (link)</label>
                <input id="dfy-show" name="dfy-show" type="url" required inputMode="url" placeholder="youtube.com/@yourshow" className={inputCls} />
              </div>
              <button
                type="submit"
                className="min-h-12 w-full rounded-full bg-signal-dark px-8 text-base font-medium text-white transition-colors duration-300 hover:bg-signal-ink sm:w-auto"
              >
                Apply — from $300/month
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
