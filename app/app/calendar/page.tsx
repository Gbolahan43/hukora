"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getCalendar, type CalendarItem } from "@/lib/api";

// Sample workspace (same demo data as Projects/Review).
const WS = "ws-demo-sample";

function fmtTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function Row({ item, overdue = false }: { item: CalendarItem; overdue?: boolean }) {
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-2xl bg-night-2 px-4 py-3 ring-1 ring-hairline">
      {item.posterFile && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/exports/${item.clipId}/poster.jpg`} alt="" className="h-14 w-9 rounded-md object-cover ring-1 ring-hairline" loading="lazy" />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{item.title}</p>
        <p className="text-sm text-fog">
          {fmtTime(item.scheduledAt)} · score {item.predictedScore} · pred. retention ≈ {item.predictedRetentionPct}%
        </p>
      </div>
      <span className={`rounded-full px-3 py-1 text-xs font-bold ${overdue ? "bg-red-400/15 text-red-400" : item.status === "posted" ? "bg-emerald-400/15 text-emerald-400" : "bg-night px-0 text-fog ring-1 ring-hairline"}`}>
        {overdue ? "Overdue" : item.status}
      </span>
      <Link href={`/app/episodes/${item.episodeId}`} className="text-sm font-semibold text-ivory underline decoration-signal underline-offset-4">
        Open clip
      </Link>
    </li>
  );
}

export default function CalendarPage() {
  const [scheduled, setScheduled] = useState<CalendarItem[]>([]);
  const [overdue, setOverdue] = useState<CalendarItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getCalendar(WS, 30)
      .then((d) => { setScheduled(d.scheduled); setOverdue(d.overdue); })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load calendar."));
  }, []);

  const groups = new Map<string, CalendarItem[]>();
  for (const item of scheduled) {
    const day = item.scheduledAt.slice(0, 10);
    const list = groups.get(day) ?? [];
    list.push(item);
    groups.set(day, list);
  }

  return (
    <main className="mx-auto w-full max-w-[1000px] px-5 py-10 sm:px-8">
      <h1 className="font-display-serif text-4xl">Posting calendar</h1>
      <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-fog">
        Scheduled Shorts for the next 30 days. Scheduling lives on each clip in the editor — approval is still
        required before anything actually posts (Rule 5).
      </p>
      {error && <p className="mt-6 text-sm font-semibold text-red-400">{error}</p>}
      {overdue.length > 0 && (
        <section className="mt-8" aria-label="Overdue">
          <h2 className="text-lg font-bold text-red-400">Overdue — scheduled but not posted</h2>
          <ul className="mt-3 space-y-2">
            {overdue.map((item) => <Row key={item.clipId} item={item} overdue />)}
          </ul>
        </section>
      )}
      {scheduled.length === 0 && overdue.length === 0 && !error && (
        <p className="mt-6 text-sm text-fog">Nothing scheduled yet — set a schedule on any clip in its editor.</p>
      )}
      {[...groups.entries()].map(([day, items]) => (
        <section key={day} className="mt-8" aria-label={day}>
          <h2 className="text-lg font-bold">{day}</h2>
          <ul className="mt-3 space-y-2">
            {items.map((item) => <Row key={item.clipId} item={item} />)}
          </ul>
        </section>
      ))}
    </main>
  );
}
