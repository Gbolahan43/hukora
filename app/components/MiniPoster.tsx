import type { Clip } from "@/lib/mock-data";

/** Small 9:16 poster used for thumbnails (touch rows, filmstrip). */
export function MiniPoster({ clip }: { clip: Clip }) {
  return (
    <svg viewBox="0 0 360 640" className="h-full w-full" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <rect width="360" height="640" fill="#17171C" />
      <circle cx={90 + ((clip.posterSeed * 29) % 180)} cy={140} r={95} fill="#F8F8F6" opacity={0.06} />
      <rect x={106} y={238} width={24} height={124} fill="#0A0A0C" />
      <path d="M44 482 L62 372 Q116 318 170 372 L188 482 Z" fill="#0A0A0C" />
      <circle cx={116} cy={230} r={31} fill="#0A0A0C" stroke="#FFFFFF" strokeOpacity={0.16} strokeWidth={2} />
      <rect x={226} y={228} width={22} height={114} fill="#0A0A0C" />
      <path d="M172 482 L188 366 Q237 314 286 366 L302 482 Z" fill="#0A0A0C" />
      <circle cx={237} cy={220} r={29} fill="#0A0A0C" stroke="#FFFFFF" strokeOpacity={0.16} strokeWidth={2} />
      <path d="M168 300 L196 316 L168 332 Z" fill="#FF3B1F" opacity={0.9} />
    </svg>
  );
}
