"use client";

import { useEffect, useState } from "react";
import { cn, prefersReducedMotion } from "../cn";

/**
 * Shorts-style karaoke caption: bold, two lines max (clamp via className),
 * current word highlighted in Signal. The sample footage is muted, so the
 * highlight cycles at speaking pace rather than following real audio.
 * Under reduced motion nothing cycles and no word is highlighted.
 */
export function CaptionWords({
  text,
  className,
  intervalMs = 430,
}: {
  text: string;
  className?: string;
  intervalMs?: number;
}) {
  const words = text.split(/\s+/).filter(Boolean);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setActive(-1);
      return;
    }
    const id = setInterval(() => setActive((a) => (a + 1) % (words.length + 3)), intervalMs);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    <p className={className} aria-label={text.replace(/[“”]/g, "")}>
      {words.map((w, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={cn("transition-colors duration-200", i === active ? "text-signal" : "text-ivory/85")}
        >
          {w}
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </p>
  );
}
