"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { MaskedLines } from "./Reveal";
import { cn } from "../cn";

const FAQS = [
  {
    q: "Who owns my footage?",
    a: "You do. Hukora processes a copy to produce your clips; your originals and your exports stay yours to use, post and share anywhere.",
  },
  {
    q: "What formats and lengths?",
    a: "MP4, MOV and WebM uploads, plus YouTube and Vimeo links. Hukora is built first for AI and software podcasts, tutorials and webinars.",
  },
  {
    q: "Will my clips be claim-free?",
    a: "Nobody can promise that. Hukora flags likely music and claim risks before you post, so you can swap or mute a segment in time. Platforms run their own checks at upload — a Hukora pass is an early warning, not a guarantee.",
  },
  {
    q: "What does “expected retention” mean?",
    a: "Our prediction of the share of viewers who keep watching a clip to the end. It is how we rank your week. After posting, actual retention replaces the prediction, and next week’s ranking learns from the difference.",
  },
  {
    q: "Do you guarantee views or growth?",
    a: "No. Hukora ranks clips, writes hooks and learns from results — it does not promise reach. What we can promise is honest scoring: predictions shown before posting, actuals shown after.",
  },
];

export function Faq() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  return (
    <section id="faq" className="mx-auto w-full max-w-[1320px] scroll-mt-24 px-5 py-[88px] md:px-8 lg:py-40">
      <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-4">
          <h2 className="font-display-serif text-[40px] leading-[1.02] text-ivory md:text-[56px]">
            <MaskedLines lines={[<>Straight</>, <><em className="italic">answers</em>.</>]} />
          </h2>
        </div>
        <div className="border-t border-hairline lg:col-span-8">
          {FAQS.map((f, i) => {
            const open = openFaq === i;
            return (
              <div key={f.q} className="border-b border-hairline">
                <h3>
                  <button
                    type="button"
                    id={`faq-btn-${i}`}
                    aria-expanded={open}
                    aria-controls={`faq-panel-${i}`}
                    onClick={() => setOpenFaq(open ? null : i)}
                    className="flex min-h-[72px] w-full items-center justify-between gap-4 py-5 text-left text-[20px] font-medium text-ivory"
                  >
                    {f.q}
                    <svg
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                      className={cn("h-5 w-5 flex-none text-signal transition-transform duration-300", open && "rotate-45")}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                    >
                      <path d="M12 4v16M4 12h16" />
                    </svg>
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div
                      id={`faq-panel-${i}`}
                      role="region"
                      aria-labelledby={`faq-btn-${i}`}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <p className="max-w-2xl pb-7 text-base leading-[1.65] text-fog">{f.a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
