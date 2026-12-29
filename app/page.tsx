"use client";

/**
 * Hukora landing — REDESIGN (screening room). Warm black, serif display,
 * real sample footage. Sections: hero, film strip, statement, Your week,
 * one episode, predicted vs actual (the one light section), before you post,
 * how it works, Done-For-You, pricing, FAQ, closing CTA, footer.
 * Lenis smooth scroll runs on this page only.
 * Performance: at most ~3 videos decode at once (hero front clip, one
 * section stage/preview, one hovered strip card); everything else is a poster.
 */
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import Lenis from "lenis";
import { Logo } from "./components/Logo";
import { Hero } from "./components/redesign/Hero";
import { FilmStrip } from "./components/redesign/FilmStrip";
import { Statement } from "./components/redesign/Statement";
import { YourWeek } from "./components/redesign/YourWeek";
import { EpisodeTimeline } from "./components/redesign/EpisodeTimeline";
import { PredictedActual } from "./components/redesign/PredictedActual";
import { BeforePost } from "./components/redesign/BeforePost";
import { HowItWorks } from "./components/redesign/HowItWorks";
import { DoneForYou } from "./components/redesign/DoneForYou";
import { Pricing } from "./components/redesign/Pricing";
import { Faq } from "./components/redesign/Faq";
import { ClosingCta } from "./components/redesign/ClosingCta";
import { SiteFooter } from "./components/redesign/SiteFooter";
import { cn, prefersReducedMotion } from "./components/cn";

const NAV_LINKS = [
  { label: "Your week", href: "#week" },
  { label: "How it works", href: "#how" },
  { label: "Pricing", href: "#pricing" },
];

export default function LandingPage() {
  const lenisRef = useRef<Lenis | null>(null);
  const [showBar, setShowBar] = useState(false);
  const [formVisible, setFormVisible] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);

  /* Lenis — landing page only, off for reduced motion */
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const lenis = new Lenis({ duration: 1.15, smoothWheel: true });
    lenisRef.current = lenis;
    let raf = 0;
    const loop = (t: number) => {
      lenis.raf(t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  /* Mobile sticky bar: only after the hero, and never while a form is on
     screen (the mobile header shows no CTA, so only one "Try it free"
     is ever visible at a time). */
  useEffect(() => {
    const onScroll = () => setShowBar(window.scrollY > window.innerHeight * 0.95);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const visible = new Set<string>();
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) visible.add(e.target.id);
          else visible.delete(e.target.id);
          setFormVisible(visible.size > 0);
        }),
      { threshold: 0.15 },
    );
    ["hero-entry", "closing-form"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => {
      window.removeEventListener("scroll", onScroll);
      io.disconnect();
    };
  }, []);

  const focusInput = useCallback(() => {
    setMenuOpen(false);
    const input = document.getElementById("hero-link");
    if (!input) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { duration: 1.1 });
      setTimeout(() => input.focus({ preventScroll: true }), 650);
    } else {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
      setTimeout(() => input.focus({ preventScroll: true }), 400);
    }
  }, []);

  const anchor = (e: MouseEvent<HTMLAnchorElement>) => {
    setMenuOpen(false);
    if (lenisRef.current) {
      e.preventDefault();
      lenisRef.current.scrollTo(e.currentTarget.getAttribute("href") ?? "", { offset: -84, duration: 1.2 });
    }
  };

  const barVisible = showBar && !formVisible;

  return (
    <div className="screen-root min-h-screen bg-night font-ui-sans text-ivory antialiased">
      <a
        href="#week"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-ivory focus:px-4 focus:py-2 focus:text-sm focus:text-night"
      >
        Skip to Your week
      </a>

      {/* Quiet fixed header over the hero */}
      <header className="fixed inset-x-0 top-0 z-50 border-b border-hairline bg-night/80 backdrop-blur">
        <div className="mx-auto flex h-[72px] w-full max-w-[1320px] items-center justify-between gap-3 px-5 md:px-8">
          <a href="#top" aria-label="Hukora home" className="min-w-0" onClick={anchor}>
            <Logo variant="dark" />
          </a>
          <nav aria-label="Primary" className="flex items-center gap-2 sm:gap-3">
            {NAV_LINKS.map((l) => (
              <a
                key={l.href}
                href={l.href}
                onClick={anchor}
                className="hidden min-h-11 items-center px-3 text-sm text-fog transition-colors hover:text-ivory md:inline-flex"
              >
                {l.label}
              </a>
            ))}
            <button
              type="button"
              onClick={focusInput}
              className="hidden min-h-11 items-center rounded-full bg-signal-dark px-5 text-sm font-medium text-white transition-colors duration-300 hover:bg-signal-ink md:inline-flex"
            >
              Try it free
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-ivory transition-colors hover:bg-white/5 md:hidden"
            >
              {menuOpen ? (
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              )}
            </button>
          </nav>
        </div>
        {menuOpen && (
          <nav aria-label="Mobile" className="border-t border-hairline bg-night/95 backdrop-blur md:hidden">
            <div className="mx-auto w-full max-w-[1320px] px-5 pb-5 pt-2 md:px-8">
              {NAV_LINKS.map((l) => (
                <a key={l.href} href={l.href} onClick={anchor} className="flex min-h-12 items-center border-b border-hairline text-base text-ivory">
                  {l.label}
                </a>
              ))}
              <button
                type="button"
                onClick={focusInput}
                className="mt-4 min-h-12 w-full rounded-full bg-signal-dark text-base font-medium text-white transition-colors duration-300 hover:bg-signal-ink"
              >
                Try it free
              </button>
            </div>
          </nav>
        )}
      </header>

      <main>
        <Hero />
        <FilmStrip />
        <Statement />
        <YourWeek />
        <EpisodeTimeline />
        <PredictedActual />
        <BeforePost />
        <HowItWorks />
        <DoneForYou />
        <Pricing onTry={focusInput} />
        <Faq />
        <ClosingCta />
      </main>

      <SiteFooter />
      {/* Clearance so the footer wordmark is never covered by the mobile sticky bar */}
      <div aria-hidden="true" className="h-[76px] md:hidden" />

      {/* Mobile sticky try bar */}
      <div
        inert={!barVisible}
        aria-hidden={!barVisible}
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-night/90 backdrop-blur transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] md:hidden",
          barVisible ? "translate-y-0" : "pointer-events-none translate-y-full",
        )}
      >
        <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <button
            type="button"
            onClick={focusInput}
            className="min-h-12 w-full rounded-full border border-signal bg-transparent text-base font-medium text-signal transition-colors duration-300 hover:bg-signal/10"
          >
            Try it free
          </button>
        </div>
      </div>
    </div>
  );
}
