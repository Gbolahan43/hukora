import { cn } from "./cn";

/** Play-o device: the ringed "o" with the Signal play — shared by wordmark + footer. */
export function PlayO({ ring }: { ring: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      style={{ width: "0.74em", height: "0.74em", verticalAlign: "-0.09em" }}
      className="mx-[0.015em] inline-block"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="8.4" fill="none" stroke={ring} strokeWidth="1.7" />
      <path d="M10.3 8.9v6.2L15.3 12z" fill="#FF3B1F" />
    </svg>
  );
}

/**
 * Brand lockup: A tile + Instrument Serif wordmark with the play-o (font direction B,
 * approved 2026-12-25 — same voice as the landing display serif).
 * variant "dark" = ivory wordmark for dark backgrounds; "light" = ink on light.
 */
export function Logo({
  variant = "dark",
  tile = true,
  className,
}: {
  variant?: "dark" | "light"; // dark = for dark backgrounds (ivory wordmark)
  tile?: boolean;
  className?: string;
}) {
  const ring = variant === "dark" ? "#F4EFE6" : "#131315";
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      {tile && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/brand/icon-tile-512.png"
          alt=""
          className="h-9 w-9 rounded-[9px]"
          width={36}
          height={36}
        />
      )}
      <span
        role="img"
        aria-label="Hukora"
        className={cn(
          "font-display-serif text-[27px] leading-none tracking-[0.01em]",
          variant === "dark" ? "text-ivory" : "text-ink",
        )}
      >
        huk<PlayO ring={ring} />ra
      </span>
    </span>
  );
}
