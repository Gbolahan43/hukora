import { MaskedLines } from "./Reveal";

/** One large serif sentence, set wide across 10 of 12 columns in two balanced lines. */
export function Statement() {
  return (
    <section id="statement" className="mx-auto w-full max-w-[1320px] px-5 py-[88px] md:px-8 lg:py-40">
      <div className="grid lg:grid-cols-12">
        <h2 className="font-display-serif text-[38px] leading-[1.04] text-ivory sm:text-[44px] lg:col-span-10 lg:text-[54px] xl:text-[60px]">
          <MaskedLines
            lines={[
              <>Others give you more clips.</>,
              <>
                Hukora tells you which to post, and <em className="italic">checks itself</em>.
              </>,
            ]}
          />
        </h2>
      </div>
    </section>
  );
}
