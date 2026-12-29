"use client";

/**
 * Shared app-shell UI: page header, loading skeletons, empty/error states,
 * stat cards, and the ?demo=empty|error prototype-state reader.
 * In production the error state surfaces real fetch failures; here
 * ?demo=error simulates one so states can be reviewed.
 */
import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { cn } from "../components/cn";

export type DemoState = "empty" | "error" | null;

export function useDemoParam(): DemoState {
  const params = useSearchParams();
  const v = params?.get("demo");
  return v === "empty" || v === "error" ? v : null;
}

export function PageHeader({
  eyebrow,
  title,
  body,
  children,
}: {
  eyebrow: string;
  title: string;
  body?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-2xl">
        <p className="text-xs font-bold tracking-[0.22em] text-signal">{eyebrow}</p>
        <h1 className="mt-3 font-display-serif text-4xl leading-[1.05] sm:text-5xl">{title}</h1>
        {body && <p className="mt-3 text-base leading-relaxed text-fog">{body}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sub,
  accent = false,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-3xl bg-night-2 p-6 ring-1 ring-hairline">
      <p className="text-xs font-bold tracking-[0.18em] text-fog">{label}</p>
      <p className={cn("mt-2 font-display-serif text-4xl tabular-nums", accent && "text-signal")}>
        {value}
      </p>
      {sub && <p className="mt-1.5 text-sm leading-relaxed text-fog">{sub}</p>}
    </div>
  );
}

function pulse(className: string) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-xl bg-ivory/10", className)} />;
}

export function CardsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div aria-live="polite" aria-label="Loading" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-3xl bg-night-2 p-5 ring-1 ring-hairline">
          {pulse("aspect-[16/9] w-full")}
          {pulse("mt-5 h-4 w-2/3")}
          {pulse("mt-2.5 h-3 w-1/2")}
          {pulse("mt-5 h-9 w-28 rounded-full")}
        </div>
      ))}
    </div>
  );
}

export function RowsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div aria-live="polite" aria-label="Loading" className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 rounded-2xl bg-night-2 p-4 ring-1 ring-hairline">
          {pulse("h-12 w-12 flex-none rounded-full")}
          <div className="min-w-0 flex-1">
            {pulse("h-4 w-1/3")}
            {pulse("mt-2 h-3 w-1/2")}
          </div>
          {pulse("h-9 w-24 flex-none rounded-full")}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  actionLabel,
  onAction,
}: {
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div role="status" className="rounded-3xl border border-dashed border-hairline bg-night-2 px-6 py-16 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-night" aria-hidden="true">
        <svg viewBox="0 0 24 24" className="h-6 w-6 text-fog" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 9h18M8 5v14" opacity="0.45" />
        </svg>
      </span>
      <h2 className="mt-5 font-display-serif text-2xl">{title}</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-fog">{body}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-6 min-h-11 rounded-full bg-signal px-6 text-sm font-bold text-white transition-colors duration-200 hover:bg-signal-ink"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorState({ body, onRetry }: { body?: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-3xl bg-red-400/10 px-6 py-16 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-night-2" aria-hidden="true">
        <svg viewBox="0 0 24 24" className="h-6 w-6 text-red-400" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
          <path d="M12 5v8" />
          <circle cx="12" cy="17.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      </span>
      <h2 className="mt-5 font-display-serif text-2xl">Something went wrong</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ivory/75">
        {body ?? "We couldn’t load this section. Check your connection and try again."}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-6 min-h-11 rounded-full bg-ivory px-6 text-sm font-bold text-night transition-colors duration-200 hover:bg-ivory/85"
      >
        Try again
      </button>
    </div>
  );
}
