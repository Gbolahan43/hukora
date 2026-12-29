"use client";

/** Settings & quota (app shell) — plan usage with length caps, workspace
 *  preferences. Saves go through the stubbed updateSettings API. */
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getSettings, updateSettings } from "@/lib/api";
import type { WorkspaceSettings } from "@/lib/mock-data";
import { Toast } from "../../components/shared";
import { cn } from "../../components/cn";
import { EmptyState, ErrorState, PageHeader, RowsSkeleton, useDemoParam } from "../components";

function QuotaBar({
  label,
  used,
  limit,
  unit,
}: {
  label: string;
  used: number;
  limit: number;
  unit: string;
}) {
  const pct = Math.min(100, Math.round((used / limit) * 100));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold">{label}</span>
        <span className="tabular-nums text-fog">
          <b className="text-ivory">{used}</b> / {limit} {unit}
        </span>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-ivory/10"
        role="progressbar"
        aria-valuenow={used}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-label={`${label}: ${used} of ${limit} ${unit} used`}
      >
        <div className="h-full rounded-full bg-signal transition-[width] duration-400 ease-out" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Switch({
  checked,
  onChange,
  label,
  desc,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  desc?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-hairline py-4 last:border-b-0">
      <div>
        <p className="text-sm font-semibold">{label}</p>
        {desc && <p className="mt-0.5 text-xs leading-relaxed text-fog">{desc}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-7 w-12 flex-none rounded-full transition-colors duration-200",
          checked ? "bg-signal" : "bg-ivory/15",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all duration-200",
            checked ? "left-6" : "left-1",
          )}
        />
      </button>
    </div>
  );
}

function SettingsInner() {
  const demo = useDemoParam();
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<"loading" | "error" | "ready">("loading");
  const [settings, setSettings] = useState<WorkspaceSettings | null>(null);
  const [saving, setSaving] = useState(false);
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
      const d = await getSettings();
      setSettings(demo === "empty" ? null : d);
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

  const set = <K extends keyof WorkspaceSettings>(key: K, value: WorkspaceSettings[K]) => {
    setSettings((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const save = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      const saved = await updateSettings({
        workspaceName: settings.workspaceName,
        captionStyle: settings.captionStyle,
        autoSafetyCheck: settings.autoSafetyCheck,
        burnCaptions: settings.burnCaptions,
        weeklyReportEmail: settings.weeklyReportEmail,
      });
      setSettings(saved);
      showToast("Settings saved (demo).");
    } catch {
      showToast("Couldn’t save — please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 py-10 sm:px-8">
      <PageHeader
        eyebrow="SETTINGS"
        title="Workspace & plan"
        body="Your plan, this month’s quota, and how Hukora behaves by default. Sample workspace."
      />

      <div className="mt-10">
        {state === "loading" && <RowsSkeleton count={4} />}
        {state === "error" && <ErrorState onRetry={retry} />}
        {state === "ready" && settings === null && (
          <EmptyState
            title="No workspace settings"
            body="Settings appear after your first sign-in. This demo workspace loads a sample Creator plan."
          />
        )}
        {state === "ready" && settings && (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* plan & quota */}
            <section className="rounded-3xl bg-night-2 p-7 ring-1 ring-hairline sm:p-9" aria-label="Plan and quota">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold tracking-[0.18em] text-fog">CURRENT PLAN</p>
                  <p className="mt-2 font-display-serif text-4xl">
                    {settings.planName} <span className="text-base font-semibold text-fog">· {settings.planPrice}</span>
                  </p>
                </div>
                <span className="rounded-full bg-emerald-400/15 px-3 py-1.5 text-xs font-bold text-emerald-400">Active</span>
              </div>

              <div className="mt-8 space-y-6">
                <QuotaBar label="Videos processed" used={settings.videosUsed} limit={settings.videosLimit} unit="videos" />
                <QuotaBar label="Source minutes" used={settings.minutesUsed} limit={settings.minutesLimit} unit="min" />
              </div>

              <dl className="mt-8 grid grid-cols-2 gap-4 border-t border-hairline pt-6 text-sm">
                <div>
                  <dt className="text-xs font-bold tracking-[0.16em] text-fog">MAX VIDEO LENGTH</dt>
                  <dd className="mt-1.5 font-bold">{settings.maxVideoMinutes} minutes</dd>
                </div>
                <div>
                  <dt className="text-xs font-bold tracking-[0.16em] text-fog">QUOTA RESETS</dt>
                  <dd className="mt-1.5 font-bold">{settings.resetsOn}</dd>
                </div>
              </dl>

              <button
                type="button"
                onClick={() => showToast("Demo only — plan changes open with billing.")}
                className="mt-8 min-h-11 w-full rounded-full px-5 text-sm font-bold ring-1 ring-hairline transition-all duration-200 hover:ring-ivory"
              >
                Manage plan
              </button>
              <p className="mt-3 text-center text-xs text-fog">Every plan caps video length. Cancel anytime.</p>
            </section>

            {/* preferences */}
            <section className="rounded-3xl bg-night-2 p-7 ring-1 ring-hairline sm:p-9" aria-label="Preferences">
              <h2 className="font-display-serif text-2xl">Defaults for new projects</h2>

              <div className="mt-7">
                <label htmlFor="ws-name" className="text-xs font-bold tracking-[0.16em] text-fog">WORKSPACE NAME</label>
                <input
                  id="ws-name"
                  type="text"
                  value={settings.workspaceName}
                  onChange={(e) => set("workspaceName", e.target.value)}
                  className="mt-2 w-full rounded-xl bg-night px-4 py-3 text-base text-ivory outline-none ring-1 ring-hairline transition-shadow focus:ring-2 focus:ring-signal"
                />
              </div>

              <div className="mt-6">
                <label htmlFor="caption-style" className="text-xs font-bold tracking-[0.16em] text-fog">CAPTION STYLE</label>
                <select
                  id="caption-style"
                  value={settings.captionStyle}
                  onChange={(e) => set("captionStyle", e.target.value)}
                  className="mt-2 w-full rounded-xl bg-night px-4 py-3 text-base text-ivory outline-none ring-1 ring-hairline transition-shadow focus:ring-2 focus:ring-signal"
                >
                  <option>Bottom, word-by-word</option>
                  <option>Bottom, full line</option>
                  <option>Center, word-by-word</option>
                  <option>None — add later</option>
                </select>
              </div>

              <div className="mt-4">
                <Switch
                  label="Automatic safety check"
                  desc="Flag music and claim risks on every clip before posting. Early warnings only — never a guarantee."
                  checked={settings.autoSafetyCheck}
                  onChange={(v) => set("autoSafetyCheck", v)}
                />
                <Switch
                  label="Burn captions into exports"
                  desc="Captions rendered in safe zones, from the corrected transcript."
                  checked={settings.burnCaptions}
                  onChange={(v) => set("burnCaptions", v)}
                />
                <Switch
                  label="Weekly Learn email"
                  desc="Predicted-vs-actual summary and what changes next week."
                  checked={settings.weeklyReportEmail}
                  onChange={(v) => set("weeklyReportEmail", v)}
                />
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() => void save()}
                className="mt-7 min-h-12 w-full rounded-full bg-signal text-base font-bold text-white transition-colors duration-200 hover:bg-signal-ink disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save settings"}
              </button>
            </section>
          </div>
        )}
      </div>
      <Toast message={toast} />
    </main>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-[1200px] px-5 py-10 sm:px-8"><RowsSkeleton count={4} /></main>}>
      <SettingsInner />
    </Suspense>
  );
}
