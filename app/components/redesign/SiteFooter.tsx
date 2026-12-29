import { Logo, PlayO } from "../Logo";

const PRODUCT_LINKS = [
  ["Your week", "#week"],
  ["One episode, eight clips", "#episode"],
  ["Predicted vs actual", "#predicted"],
  ["Before you post", "#before"],
  ["How it works", "#how"],
];

const COMPANY_LINKS = [
  ["Done-For-You", "#done-for-you"],
  ["Pricing", "#pricing"],
  ["FAQ", "#faq"],
  ["Open the sample review", "/app"],
  ["Media credits", "/media/CREDITS.md"],
];

export function SiteFooter() {
  return (
    <footer className="border-t border-hairline">
      <div className="mx-auto w-full max-w-[1320px] px-5 pt-16 md:px-8">
        <div className="grid gap-10 pb-14 md:grid-cols-[minmax(0,1.4fr)_1fr_1fr]">
          <div>
            <Logo variant="dark" />
            <p className="mt-4 max-w-xs text-base leading-[1.65] text-fog">
              One long video in. A week of Shorts out — ranked, hooked, checked, and sharper every
              week.
            </p>
            <a
              href="mailto:hello@hukora.app"
              className="mt-4 inline-flex min-h-11 items-center text-base text-ivory underline decoration-ivory/30 underline-offset-4 transition-colors hover:decoration-signal"
            >
              hello@hukora.app
            </a>
          </div>
          <nav aria-label="Product">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-fog">Product</p>
            <ul className="mt-4 space-y-1 text-base">
              {PRODUCT_LINKS.map(([label, href]) => (
                <li key={href}>
                  <a href={href} className="inline-flex min-h-11 items-center text-ivory/85 transition-colors hover:text-ivory">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Company">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-fog">Company</p>
            <ul className="mt-4 space-y-1 text-base">
              {COMPANY_LINKS.map(([label, href]) => (
                <li key={href}>
                  <a href={href} className="inline-flex min-h-11 items-center text-ivory/85 transition-colors hover:text-ivory">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline py-6 text-sm text-fog">
          <span>© {new Date().getFullYear()} Hukora — demo build, sample data throughout.</span>
          <span>Sample footage — performers are stock actors, not customers.</span>
          <span>hukora.app</span>
        </div>

        {/* Wordmark, fully visible */}
        <div className="pb-10 pt-2 text-center">
          <span
            role="img"
            aria-label="Hukora"
            className="font-display-serif text-[clamp(64px,13vw,200px)] leading-[0.95] tracking-[0.01em] text-ivory"
          >
            huk<PlayO ring="#F4EFE6" />ra
          </span>
        </div>
      </div>
    </footer>
  );
}
