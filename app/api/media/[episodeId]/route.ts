import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { episodeUploadDir, getStore } from "@/lib/store";
import { jsonError } from "@/lib/server-http";

export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = {
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".opus": "audio/opus",
};

/**
 * GET /api/media/:episodeId — stream the uploaded source file with Range
 * support (the transcript editor's <audio>/<video> seek depends on it).
 */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ episodeId: string }> },
) {
  const { episodeId } = await ctx.params;
  const episode = getStore().episodes.find((e) => e.id === episodeId);
  if (!episode?.storedFileName) return jsonError("No media file for this episode.", 404, "not_found");

  const file = path.join(episodeUploadDir(episodeId), episode.storedFileName);
  if (!fs.existsSync(file)) return jsonError("Media file missing on disk.", 404, "not_found");

  const size = fs.statSync(file).size;
  const type = TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream";
  const range = req.headers.get("range");
  const m = range?.match(/bytes=(\d*)-(\d*)/);

  if (m) {
    const start = m[1] ? Number(m[1]) : 0;
    const end = m[2] ? Number(m[2]) : size - 1;
    if (start > end || start >= size) {
      return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    const stream = fs.createReadStream(file, { start, end });
    return new NextResponse(Readable.toWeb(stream) as unknown as BodyInit, {
      status: 206,
      headers: {
        "Content-Type": type,
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Accept-Ranges": "bytes",
        "Content-Length": String(end - start + 1),
      },
    });
  }

  const stream = fs.createReadStream(file);
  return new NextResponse(Readable.toWeb(stream) as unknown as BodyInit, {
    headers: {
      "Content-Type": type,
      "Accept-Ranges": "bytes",
      "Content-Length": String(size),
    },
  });
}
