"use client";

import { MaskedLines } from "./Reveal";
import { cn, prefersReducedMotion } from "../cn";

const PLANS = [
  {
    name: "Free",
    price: "$0",
    cadence: "",
    features: ["1 video", "Watermarked exports"],
    cta: "Start free",
    action: "try" as const,
    popular: false,
  },
  {
    name: "Creator",
    price: "$19",
    cadence: "/month",
    features: ["4 videos/month"],
    cta: "Go Creator",
    action: "try" as const,
    popular: true,
  },
  {
    name: "Growth",
    price: "$39",
    cadence: "/month",
    features: ["12 videos/month", "Retention coaching"],
    cta: "Go Growth",
    action: "dfy" as const,
    popular: false,
  },
];

/**
 * Pricing: three hairline columns, exactly the published limits — nothing added.
 */
export function Pricing({ onTry }: { onTry: () => void }) {
  const goDfy = () =>
    document.getElementById("done-for-you")?.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "start",
    });

  return (
    <section id="pricing" className="mx-auto w-full max-w-[1320px] scroll-mt-24 px-5 py-[88px] md:px-8 lg:py-40">
      <h2 className="font-display-serif text-[40px] leading-[1.02] text-ivory md:text-[72px]">
        <MaskedLines
          lines={[
            <>Start free.</>,
            <>
              Learn as you <em className="italic">grow</em>.
            </>,
          ]}
        />
      </h2>
      <p className="mt-4 max-w-xl text-base leading-[1.6] text-fog">Pick the pace that matches your show.</p>

      <div className="mt-14 grid md:grid-cols-3 lg:mt-20">
        {PLANS.map((plan, i) => (
          <article
            key={plan.name}
            className={cn(
              "border-t border-hairline px-1 py-10 md:border-t-0 md:border-l md:px-8 md:py-2",
              i === 0 && "md:border-l-0 md:pl-1",
            )}
          >
            <h3 className="text-sm font-medium uppercase tracking-[0.16em] text-fog">{plan.name}</h3>
            <p className="mt-5 flex items-baseline gap-2">
              <span className="font-display-serif text-[56px] leading-none tabular-nums text-ivory">{plan.price}</span>
              {plan.cadence && <span className="text-base text-fog">{plan.cadence}</span>}
            </p>
            <ul className="mt-7 space-y-3 border-t border-hairline pt-7 text-base text-ivory">
              {plan.features.map((f) => (
                <li key={f} className="flex gap-3">
                  <span className="mt-[9px] h-1.5 w-1.5 flex-none rounded-full bg-signal" aria-hidden="true" />
                  {f}
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={plan.action === "try" ? onTry : goDfy}
              className={cn(
                "mt-10 min-h-12 w-full rounded-full text-base font-medium transition-colors duration-300",
                plan.popular
                  ? "bg-signal-dark text-white hover:bg-signal-ink"
                  : "border border-hairline text-ivory hover:border-ivory/50",
              )}
            >
              {plan.cta}
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
