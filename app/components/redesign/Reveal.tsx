"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "../cn";

/**
 * Reveal-once visibility hook. Falls back to revealing after 1.6s so content
 * is never trapped invisible if the observer does not fire.
 */
function useVisible<T extends HTMLElement>(immediate = false, threshold = 0.3) {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (immediate) {
      const raf = requestAnimationFrame(() => setVisible(true));
      const fallback = setTimeout(() => setVisible(true), 1200);
      return () => {
        cancelAnimationFrame(raf);
        clearTimeout(fallback);
      };
    }
    const el = ref.current;
    if (!el) {
      setVisible(true);
      return;
    }
    let done = false;
    const reveal = () => {
      done = true;
      setVisible(true);
    };
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          reveal();
          io.disconnect();
        }
      },
      { threshold, rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    const fallback = setTimeout(() => {
      if (!done) reveal();
    }, 1600);
    return () => {
      io.disconnect();
      clearTimeout(fallback);
    };
  }, [immediate, threshold]);

  return { ref, visible };
}

/** Lines rise out of an overflow mask (900ms, 80ms apart). */
export function MaskedLines({
  lines,
  className,
  immediate = false,
  delay = 0,
}: {
  lines: ReactNode[];
  className?: string;
  immediate?: boolean;
  delay?: number;
}) {
  const { ref, visible } = useVisible<HTMLSpanElement>(immediate, 0.35);
  return (
    <span ref={ref} className={className}>
      {lines.map((line, i) => (
        <span key={i} className="mask-line">
          <span
            className={cn("mask-line-inner", visible && "is-visible")}
            style={{ transitionDelay: `${delay + i * 80}ms` }}
          >
            {line}
          </span>
        </span>
      ))}
    </span>
  );
}

/** Quiet fade/rise for supporting copy. */
export function FadeReveal({
  children,
  className,
  delay = 0,
  immediate = false,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  immediate?: boolean;
}) {
  const { ref, visible } = useVisible<HTMLDivElement>(immediate, 0.2);
  return (
    <div
      ref={ref}
      className={cn("fade-reveal", visible && "is-visible", className)}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}
