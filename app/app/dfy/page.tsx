"use client";

/** Done-For-You approval queue (app shell, operator view).
 *  Clips produced for DFY clients await client approval here; approve or
 *  request changes via stubbed API. Demonstrates loading/empty/error. */
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getDfyQueue, updateDfyClipStatus } from "@/lib/api";
import type { DfyClient, DfyItemStatus } from "@/lib/mock-data";
import { Toast } from "../../components/shared";
import { cn, fmtDuration } from "../../components/cn";
import { EmptyState, ErrorState, PageHeader, RowsSkeleton, StatCard, useDemoParam } from "../components";

const FILTERS = [
  { id: "all", label: "All clips" },
  { id: "awaiting", label: "Awaiting approval" },
  { id: "approved", label: "Approved" },
  { id: "changes", label: "Changes requested" },
] as const;

type FilterId = (typeof FILTERS)[number]["id"];

const STATUS_PILL: Record<DfyItemStatus, { label: string; cls: string }> = {
  awaiting: { label: "Awaiting approval", cls: "bg-ivory text-night" },
  approved: { label: "Approved", cls: "bg-emerald-400/15 text-emerald-400" },
  changes: { label: "Changes requested", cls: "bg-amber-400/15 text-amber-400" },
};

function DfyInner() {
  const demo = useDemoParam();
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<"loading" | "error" | "ready">("loading");
  const [clients, setClients] = useState<DfyClient[]>([]);
  const [filter, setFilter] = useState<FilterId>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3600);
  }, []);

  const load = useCallback(async () => {
    setState("loading");
    try {
      if (demo === "error") throw new Error("Simulated fetch failure (demo=error).");
      const data = await getDfyQueue();
      setClients(demo === "empty" ? [] : data);
      setState("ready");
    } catch {
      setState("error");
    }
  }, [demo]);

  useEffect(() => {
    void load();
  }, [load]);

  const retry = useCallback(() => {
    if (demo !== null) router.replace(pathname);
    else void load();
  }, [demo, pathname, router, load]);

  const counts = useMemo(() => {
    const all = clients.flatMap((c) => c.items);
    return {
      awaiting: all.filter((i) => i.status === "awaiting").length,
      approved: all.filter((i) => i.status === "approved").length,
      changes: all.filter((i) => i.status === "changes").length,
    };
  }, [clients]);

  const act = useCallback(
    async (itemId: string, status: DfyItemStatus, title: string) => {
      setBusyId(itemId);
      try {
        const updated = await updateDfyClipStatus(itemId, status);
        setClients((prev) =>
          prev.map((c) => ({
            ...c,
            items: c.items.map((i) => (i.id === itemId ? { ...i, status: updated.status } : i)),
          })),
        );
        showToast(status === "approved" ? `“${title}” approved — scheduled.` : `Changes requested on “${title}”.`);
      } catch {
        showToast("Couldn’t update — please try again.");
      } finally {
        setBusyId(null);
      }
    },
    [showToast],
  );

  const visibleClients = clients
    .map((c) => ({
      ...c,
      items: filter === "all" ? c.items : c.items.filter((i) => i.status === filter),
    }))
    .filter((c) => c.items.length > 0);

  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 py-10 sm:px-8">
      <PageHeader
        eyebrow="DONE-FOR-YOU"
        title="Approval queue"
        body="Clips we produced for DFY clients, awaiting their approval. Nothing posts until the client approves — sample data."
      />

      <a
        href="/ops"
        className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-night-2 px-6 py-5 ring-1 ring-hairline transition-all duration-200 hover:ring-ivory/40"
      >
        <span>
          <span className="block font-display-serif text-xl">Operator console</span>
          <span className="mt-0.5 block text-sm text-fog">Ingest episodes, log predictions, mark posted &amp; record results — the live ledger behind this queue.</span>
        </span>
        <span className="text-sm font-bold text-signal">Open /ops →</span>
      </a>

      <div className="mt-10">
        {state === "loading" && <RowsSkeleton count={5} />}
        {state === "error" && <ErrorState onRetry={retry} />}
        {state === "ready" && clients.length === 0 && (
          <EmptyState
            title="No DFY clients yet"
            body="When a client comes aboard, their episodes land here as a ranked week of clips for approval."
            actionLabel="Open the sample review"
            onAction={() => router.push("/app")}
          />
        )}
        {state === "ready" && clients.length > 0 && (
          <div className="space-y-6">
            <div className="grid grid-cols-3 gap-4">
              <StatCard label="AWAITING APPROVAL" value={String(counts.awaiting)} />
              <StatCard label="APPROVED" value={String(counts.approved)} />
              <StatCard label="CHANGES REQUESTED" value={String(counts.changes)} accent={counts.changes > 0} />
            </div>

            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter clips by status">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={filter === f.id}
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    "min-h-11 rounded-full px-4 text-sm font-semibold transition-colors duration-200",
                    filter === f.id ? "bg-ivory text-night" : "text-fog ring-1 ring-hairline hover:text-ivory hover:ring-ivory",
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {visibleClients.length === 0 ? (
              <EmptyState title="Nothing here" body="No clips match this filter right now." />
            ) : (
              visibleClients.map((client) => (
                <section key={client.id} className="rounded-3xl bg-night-2 p-6 ring-1 ring-hairline sm:p-8" aria-label={`${client.name} — ${client.episode}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display-serif text-2xl">{client.name}</h2>
                      <p className="mt-1 text-sm text-fog">
                        {client.show} · {client.episode} · {client.cadence}
                      </p>
                    </div>
                    <span className="rounded-full bg-night px-3 py-1.5 text-xs font-bold text-ivory ring-1 ring-hairline">
                      {client.dueLabel}
                    </span>
                  </div>

                  <ul className="mt-6 divide-y divide-hairline">
                    {client.items.map((item) => {
                      const pill = STATUS_PILL[item.status];
                      const busy = busyId === item.id;
                      return (
                        <li key={item.id} className="flex flex-col gap-4 py-5 first:pt-0 last:pb-0 lg:flex-row lg:items-center">
                          <div className="min-w-0 flex-1">
                            <p className="font-bold leading-snug">{item.title}</p>
                            <p className="mt-1 text-sm text-fog">
                              Hook: “{item.hookText}”
                            </p>
                            <p className="mt-1 text-xs text-fog">
                              {item.speaker} · {fmtDuration(item.durationSec)} · expected retention ≈ {item.expectedRetention}%
                            </p>
                            {item.risk && (
                              <p className="mt-2 text-sm font-medium text-amber-400">
                                {item.status === "changes" ? "Client: " : "Flag: "}
                                {item.risk}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-none flex-wrap items-center gap-2.5">
                            <span className={cn("inline-flex min-h-8 items-center rounded-full px-3 text-xs font-bold", pill.cls)}>
                              {pill.label}
                            </span>
                            {item.status === "awaiting" && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void act(item.id, "approved", item.title)}
                                  className="min-h-11 rounded-full bg-signal px-5 text-sm font-bold text-white transition-colors duration-200 hover:bg-signal-ink disabled:opacity-50"
                                >
                                  {busy ? "Saving…" : "Approve"}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void act(item.id, "changes", item.title)}
                                  className="min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-hairline transition-all duration-200 hover:ring-ivory disabled:opacity-50"
                                >
                                  Request changes
                                </button>
                              </>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))
            )}
          </div>
        )}
      </div>
      <Toast message={toast} />
    </main>
  );
}

export default function DfyPage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-[1200px] px-5 py-10 sm:px-8"><RowsSkeleton count={5} /></main>}>
      <DfyInner />
    </Suspense>
  );
}
