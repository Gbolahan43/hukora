"use client";

import { useState } from "react";
import { MEDIA_CLIPS, type MediaClip } from "./media";
import { cn, prefersReducedMotion } from "../cn";

/**
 * Edge-to-edge strip of real clips drifting slowly (replaces the text marquee).
 * Performance rule: cards show posters only; a card's video decodes solely
 * while it is hovered/focused/tapped, and unloads on leave. Two identical
 * halves; the track loops at -50%.
 */
function StripCard({ clip }: { clip: MediaClip }) {
  const [playing, setPlaying] = useState(false);
  const start = () => {
    if (!prefersReducedMotion()) setPlaying(true);
  };
  const stop = () => setPlaying(false);

  return (
    <figure
      tabIndex={0}
      aria-label="Sample footage — hover plays the clip"
      onMouseEnter={start}
      onMouseLeave={stop}
      onFocus={start}
      onBlur={stop}
      onClick={() => (playing ? stop() : start())}
      className="relative mr-4 aspect-[9/16] h-[240px] flex-none cursor-pointer overflow-hidden rounded-[14px] ring-1 ring-white/10 focus-visible:ring-2 focus-visible:ring-signal md:h-[330px]"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={clip.poster}
        alt=""
        loading="lazy"
        className={cn(
          "absolute inset-0 h-full w-full object-cover transition-opacity duration-300",
          playing && "opacity-0",
        )}
      />
      {playing && (
        <video
          className="absolute inset-0 h-full w-full object-cover"
          src={clip.video}
          poster={clip.poster}
          muted
          loop
          playsInline
          autoPlay
          aria-hidden="true"
          tabIndex={-1}
        />
      )}
    </figure>
  );
}

export function FilmStrip() {
  const doubled = [...MEDIA_CLIPS, ...MEDIA_CLIPS];
  return (
    <section
      aria-label="Sample podcast clips"
      className="mt-14 overflow-hidden border-y border-hairline bg-night py-5 lg:mt-24"
    >
      <div className="filmstrip-track flex w-max">
        {doubled.map((clip, i) => (
          <StripCard key={`${clip.id}-${i}`} clip={clip} />
        ))}
      </div>
    </section>
  );
}
