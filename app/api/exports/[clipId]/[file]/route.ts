import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { jsonError } from "@/lib/server-http";
import { exportsRoot } from "@/lib/render";

export const dynamic = "force-dynamic";

const FILES: Record<string, string> = {
  "clip-9x16.mp4": "video/mp4",
  "captions.srt": "text/plain; charset=utf-8",
  "captions.ass": "text/plain; charset=utf-8",
  "poster.jpg": "image/jpeg",
  "pack.json": "application/json; charset=utf-8",
  "studio-draft.mp4": "video/mp4",
  "studio-flux.mp4": "video/mp4",
};

/** GET /api/exports/:clipId/:file — serve rendered outputs (range-capable MP4 preview + SRT download). */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ clipId: string; file: string }> },
) {
  const { clipId, file } = await ctx.params;
  const type = FILES[file];
  if (!type) return jsonError("Unknown export file.", 404, "not_found");
  if (!getStore().clips.some((c) => c.id === clipId)) return jsonError("Clip not found.", 404, "not_found");

  const target = path.join(exportsRoot(), clipId, file);
  if (!fs.existsSync(target)) return jsonError("Export not rendered yet.", 404, "not_found");

  const size = fs.statSync(target).size;
  const isText = file.endsWith(".srt") || file.endsWith(".ass");
  const wantsDownload = new URL(req.url).searchParams.get("download") === "1";
  const disposition = isText || wantsDownload ? `attachment; filename="${file}"` : undefined;
  const range = req.headers.get("range");
  const m = range?.match(/bytes=(\d*)-(\d*)/);

  if (m && !isText) {
    const start = m[1] ? Number(m[1]) : 0;
    const end = m[2] ? Number(m[2]) : size - 1;
    if (start > end || start >= size) {
      return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    const stream = fs.createReadStream(target, { start, end });
    return new NextResponse(Readable.toWeb(stream) as unknown as BodyInit, {
      status: 206,
      headers: {
        "Content-Type": type,
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Accept-Ranges": "bytes",
        "Content-Length": String(end - start + 1),
        ...(disposition ? { "Content-Disposition": disposition } : {}),
      },
    });
  }

  const stream = fs.createReadStream(target);
  return new NextResponse(Readable.toWeb(stream) as unknown as BodyInit, {
    headers: {
      "Content-Type": type,
      "Accept-Ranges": "bytes",
      "Content-Length": String(size),
      ...(disposition ? { "Content-Disposition": disposition } : {}),
    },
  });
}
