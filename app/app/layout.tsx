"use client";

/**
 * App shell — shared chrome for /app/* (Review, Projects, Learn, DFY, Settings).
 * Warm-black redesign theme. Gentle states only: no trailing dot, no Lenis here.
 * Footer exposes prototype state demos (?demo=empty / ?demo=error) per section.
 */
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Logo } from "../components/Logo";
import { cn } from "../components/cn";

const TABS = [
  { href: "/app", label: "Review" },
  { href: "/app/projects", label: "Projects" },
  { href: "/app/learn", label: "Learn" },
  { href: "/app/calendar", label: "Calendar" },
  { href: "/app/scorecard", label: "Scorecard" },
  { href: "/app/radar", label: "Radar" },
  { href: "/app/dfy", label: "Done-For-You" },
  { href: "/app/settings", label: "Settings" },
];

function isActive(pathname: string, href: string): boolean {
  return href === "/app" ? pathname === "/app" : pathname.startsWith(href);
}

function TabLink({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <a
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex min-h-11 flex-none items-center rounded-full px-4 text-sm font-semibold transition-colors duration-200",
        active ? "bg-ivory text-night" : "text-fog hover:text-ivory",
      )}
    >
      {label}
    </a>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/app";

  return (
    <div className="min-h-screen bg-night text-ivory [color-scheme:dark]">
      <header className="sticky top-0 z-40 border-b border-hairline bg-night/90 backdrop-blur">
        <div className="flex h-16 items-center gap-4 px-5 sm:px-8">
          <a href="/" aria-label="Back to Hukora home" className="min-w-0 flex-none">
            <Logo variant="dark" />
          </a>
          <nav className="ml-4 hidden items-center gap-1 lg:flex" aria-label="App sections">
            {TABS.map((t) => (
              <TabLink key={t.href} {...t} active={isActive(pathname, t.href)} />
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2.5">
            <span className="hidden rounded-full bg-night-2 px-3 py-1.5 text-xs font-bold tracking-wide text-fog ring-1 ring-hairline sm:inline-flex">
              SAMPLE DATA
            </span>
            <a
              href="/ops"
              className="hidden min-h-11 items-center rounded-full px-4 text-sm font-semibold text-fog ring-1 ring-hairline transition-all duration-200 hover:text-ivory hover:ring-ivory sm:inline-flex"
            >
              Operator
            </a>
            <a
              href="/"
              className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold ring-1 ring-hairline transition-all duration-200 hover:ring-ivory"
            >
              View site
            </a>
          </div>
        </div>
        <nav
          className="scroll-slim flex gap-1 overflow-x-auto border-t border-hairline px-5 py-2 lg:hidden"
          aria-label="App sections"
        >
          {TABS.map((t) => (
            <TabLink key={t.href} {...t} active={isActive(pathname, t.href)} />
          ))}
        </nav>
      </header>

      {children}

      <footer className="border-t border-hairline px-5 py-5 sm:px-8">
        <p className="text-xs leading-relaxed text-fog">
          Prototype states for this section:{" "}
          <a href={pathname} className="font-semibold text-ivory underline decoration-ivory/30 underline-offset-4 hover:decoration-signal">
            Normal
          </a>{" "}
          ·{" "}
          <a href={`${pathname}?demo=empty`} className="font-semibold text-ivory underline decoration-ivory/30 underline-offset-4 hover:decoration-signal">
            Empty
          </a>{" "}
          ·{" "}
          <a href={`${pathname}?demo=error`} className="font-semibold text-ivory underline decoration-ivory/30 underline-offset-4 hover:decoration-signal">
            Error
          </a>{" "}
          <span className="text-fog">— applies to Projects, Learn, Done-For-You and Settings. Sample data throughout.</span>
        </p>
      </footer>
    </div>
  );
}
