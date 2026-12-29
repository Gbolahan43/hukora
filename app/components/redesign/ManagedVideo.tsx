"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A video that only loads/decodes while it is on screen AND active.
 * Off-screen (or inactive) it unloads its source entirely, which keeps the
 * number of simultaneously-decoding videos within budget: the whole page
 * never decodes more than the hero front clip, one section stage/preview,
 * and one hovered film-strip card at the same time.
 */
export function ManagedVideo({
  src,
  poster,
  active = true,
  className,
}: {
  src: string;
  poster: string;
  active?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => setInView(e.isIntersecting)),
      { threshold: 0.08, rootMargin: "120px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const load = inView && active;

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (load) {
      v.play().catch(() => undefined);
    } else {
      v.pause();
      v.removeAttribute("src");
      v.load();
    }
  }, [load]);

  return (
    <video
      ref={ref}
      className={className}
      src={load ? src : undefined}
      poster={poster}
      muted
      loop
      playsInline
      preload={load ? "metadata" : "none"}
      aria-hidden="true"
      tabIndex={-1}
    />
  );
}
