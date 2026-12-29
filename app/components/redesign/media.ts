/**
 * Real sample footage for the redesign. Files live in /public/media and are
 * credited in /public/media/CREDITS.md (machine-readable copy: manifest.json).
 * The people shown are stock performers — never present them as customers.
 */
export interface MediaClip {
  id: string;
  video: string;
  poster: string;
}

export const MEDIA_CLIPS: MediaClip[] = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
  const id = `clip-${String(n).padStart(2, "0")}`;
  return { id, video: `/media/${id}.mp4`, poster: `/media/${id}.webp` };
});
