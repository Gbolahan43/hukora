/**
 * Link import adapters (Slice 2.5) — official APIs only, server-side only.
 *
 * - Google Drive: Drive API v3. Credentials from env, tried in order:
 *   OAuth refresh token (private files in the connected account), then
 *   API key (files shared "anyone with the link"). Keys/tokens never
 *   leave the server.
 * - Vimeo: official API with the account access token. Only videos the
 *   connected account owns are importable; when the plan/settings expose
 *   no download file, we surface that instead of guessing.
 * - YouTube: metadata only — official oEmbed (no key) or Data API v3
 *   (YOUTUBE_API_KEY). NEVER downloads video (master prompt Rule 2: no
 *   yt-dlp, no scraping, no downloader). The owner attaches the original.
 */
import fs from "node:fs";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { isoDurationToSec } from "./youtube";
import type { ExternalRef } from "./ledger-types";

export class ImportError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/** Stream a fetch response body to disk with a hard byte cap. Returns bytes written. */
export async function streamToFile(
  res: Response,
  dest: string,
  maxBytes: number,
  notOkMessage: string,
): Promise<number> {
  if (!res.ok) {
    throw new ImportError("download_failed", `${notOkMessage} (HTTP ${res.status}).`, res.status === 404 ? 404 : 502);
  }
  if (!res.body) throw new ImportError("empty_response", "Empty response from the provider.", 502);
  let total = 0;
  const counter = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      total += chunk.length;
      if (total > maxBytes) {
        cb(new ImportError("too_large", `File exceeds the ${Math.round(maxBytes / 1048576)} MB import cap for this slice. Split the recording or raise it in production storage.`, 413));
        return;
      }
      cb(null, chunk);
    },
  });
  await pipeline(Readable.fromWeb(res.body as never), counter, fs.createWriteStream(dest));
  return total;
}

/* ---------------- Google Drive ---------------- */

export interface DriveMeta {
  id: string;
  name: string;
  mimeType: string;
  size?: number;
  width?: number;
  height?: number;
  durationSec?: number;
  thumbnailUrl?: string;
  webUrl?: string;
}

export function driveFileIdFromUrl(input: string): string | null {
  const s = input.trim();
  const patterns = [
    /drive\.google\.com\/file\/d\/([\w-]{10,})/,
    /drive\.google\.com\/open\?id=([\w-]{10,})/,
    /drive\.google\.com\/uc\?[^#]*\bid=([\w-]{10,})/,
    /^([\w-]{20,})$/,
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) return m[1];
  }
  return null;
}

const DRIVE_SETUP_HINT =
  "Google Drive import isn't configured on this server yet. Either (a) set GOOGLE_DRIVE_API_KEY (Google Cloud Console → enable 'Google Drive API' → Credentials → API key, restrict to Drive API) for links shared as 'anyone with the link', or (b) set GOOGLE_OAUTH_CLIENT_ID + GOOGLE_OAUTH_CLIENT_SECRET + GOOGLE_OAUTH_REFRESH_TOKEN to import private files from the connected account.";

let cachedOAuth: { token: string; expiresAt: number } | null = null;

async function driveOAuthToken(): Promise<string | null> {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_OAUTH_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) return null;
  if (cachedOAuth && cachedOAuth.expiresAt > Date.now() + 60_000) return cachedOAuth.token;
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new ImportError("drive_oauth_failed", `Drive OAuth refresh failed (HTTP ${res.status}). Check GOOGLE_OAUTH_* env values.`, 502);
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new ImportError("drive_oauth_failed", "Drive OAuth refresh returned no access token.", 502);
  cachedOAuth = { token: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return cachedOAuth.token;
}

/** Returns request auth for Drive calls, or throws the setup guidance. */
async function driveAuth(): Promise<{ headers: Record<string, string>; apiKey?: string }> {
  const token = await driveOAuthToken();
  if (token) return { headers: { Authorization: `Bearer ${token}` } };
  const key = process.env.GOOGLE_DRIVE_API_KEY;
  if (key) return { headers: {}, apiKey: key };
  throw new ImportError("drive_not_configured", DRIVE_SETUP_HINT, 501);
}

export async function driveGetMetadata(fileId: string): Promise<DriveMeta> {
  const auth = await driveAuth();
  const fields = "id,name,mimeType,size,videoMediaMetadata,thumbnailLink,webViewLink";
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=${fields}${auth.apiKey ? `&key=${auth.apiKey}` : ""}`;
  const res = await fetch(url, { headers: auth.headers });
  if (res.status === 404) {
    throw new ImportError(
      "drive_not_found",
      "Drive file not found or not shared with this credential. Share the file as 'anyone with the link' (API key path) or connect the owning account via OAuth.",
      404,
    );
  }
  if (!res.ok) throw new ImportError("drive_api_error", `Drive API metadata request failed (HTTP ${res.status}).`, 502);
  const d = (await res.json()) as {
    id: string; name: string; mimeType: string; size?: string;
    videoMediaMetadata?: { width?: number; height?: number; durationMillis?: string };
    width?: number; height?: number; thumbnailLink?: string; webViewLink?: string;
  };
  return {
    id: d.id,
    name: d.name,
    mimeType: d.mimeType,
    size: d.size ? Number(d.size) : undefined,
    width: d.videoMediaMetadata?.width ?? d.width,
    height: d.videoMediaMetadata?.height ?? d.height,
    durationSec: d.videoMediaMetadata?.durationMillis
      ? Math.round(Number(d.videoMediaMetadata.durationMillis) / 1000)
      : undefined,
    thumbnailUrl: d.thumbnailLink,
    webUrl: d.webViewLink,
  };
}

export async function driveDownloadToFile(fileId: string, dest: string, maxBytes: number): Promise<number> {
  const auth = await driveAuth();
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media${auth.apiKey ? `&key=${auth.apiKey}` : ""}`;
  const res = await fetch(url, { headers: auth.headers, redirect: "follow" });
  return streamToFile(res, dest, maxBytes, "Drive download failed — the file may not be shared with this credential");
}

/* ---------------- Vimeo ---------------- */

export interface VimeoMeta {
  id: string;
  name: string;
  durationSec?: number;
  webUrl?: string;
  thumbnailUrl?: string;
  downloadUrl?: string;
  downloadWidth?: number;
  downloadHeight?: number;
}

export function vimeoVideoIdFromUrl(input: string): string | null {
  const m = input.trim().match(/vimeo\.com\/(?:\d+\/)?(\d{6,})/) ?? input.trim().match(/^(\d{6,})$/);
  return m ? m[1] : null;
}

export const VIMEO_SETUP_HINT =
  "Vimeo import isn't connected on this server yet. Create an app at developer.vimeo.com, generate a personal access token with read/file scopes, and set VIMEO_ACCESS_TOKEN. Imports are limited to videos that account owns.";

export async function vimeoOwnedVideo(videoId: string): Promise<VimeoMeta> {
  const token = process.env.VIMEO_ACCESS_TOKEN;
  if (!token) throw new ImportError("vimeo_not_connected", VIMEO_SETUP_HINT, 501);
  const fields = "name,duration,link,width,height,pictures.sizes,files,uri";
  const res = await fetch(`https://api.vimeo.com/me/videos/${videoId}?fields=${fields}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) {
    throw new ImportError(
      "vimeo_not_owned",
      "That video isn't in the connected Vimeo account. Vimeo import only covers videos your account owns (per the official API).",
      404,
    );
  }
  if (!res.ok) throw new ImportError("vimeo_api_error", `Vimeo API request failed (HTTP ${res.status}).`, 502);
  const d = (await res.json()) as {
    name?: string; duration?: number; link?: string; width?: number; height?: number;
    pictures?: { sizes?: Array<{ width: number; link: string }> };
    files?: Array<{ type?: string; quality?: string; width?: number; height?: number; link?: string }>;
  };
  const files = (d.files ?? [])
    .filter((f) => f.link && (f.type?.startsWith("video") ?? true))
    .sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
  const best = files[0];
  const sizes = d.pictures?.sizes ?? [];
  return {
    id: videoId,
    name: d.name ?? `Vimeo ${videoId}`,
    durationSec: d.duration,
    webUrl: d.link,
    thumbnailUrl: sizes.length ? sizes[sizes.length - 1].link : undefined,
    downloadUrl: best?.link,
    downloadWidth: best?.width ?? d.width,
    downloadHeight: best?.height ?? d.height,
  };
}

export async function downloadUrlToFile(url: string, dest: string, maxBytes: number, notOkMessage: string): Promise<number> {
  const res = await fetch(url, { redirect: "follow" });
  return streamToFile(res, dest, maxBytes, notOkMessage);
}

/* ---------------- YouTube (metadata only) ---------------- */

export function youtubeIdFromInput(input: string): string | null {
  const m = input.trim().match(
    /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/,
  );
  if (m) return m[1];
  return /^[\w-]{11}$/.test(input.trim()) ? input.trim() : null;
}

export async function youtubeImportMeta(input: string): Promise<ExternalRef> {
  const id = youtubeIdFromInput(input);
  if (!id) throw new ImportError("invalid_youtube_url", "Paste a YouTube watch/shorts link (or its 11-character video ID).");
  const webUrl = `https://www.youtube.com/watch?v=${id}`;

  const key = process.env.YOUTUBE_API_KEY;
  if (key) {
    try {
      const res = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${id}&key=${key}`,
        { cache: "no-store" },
      );
      if (res.ok) {
        const data = (await res.json()) as {
          items?: Array<{
            snippet?: { title?: string; channelTitle?: string; thumbnails?: { high?: { url?: string }; medium?: { url?: string } } };
            contentDetails?: { duration?: string };
            statistics?: { viewCount?: string };
          }>;
        };
        const item = data.items?.[0];
        if (item?.snippet) {
          return {
            provider: "youtube",
            externalId: id,
            webUrl,
            title: item.snippet.title,
            channelTitle: item.snippet.channelTitle,
            thumbnailUrl: item.snippet.thumbnails?.high?.url ?? item.snippet.thumbnails?.medium?.url ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
            durationSec: item.contentDetails?.duration ? isoDurationToSec(item.contentDetails.duration) ?? undefined : undefined,
            viewCount: item.statistics?.viewCount ? Number(item.statistics.viewCount) : undefined,
          };
        }
      }
    } catch {
      /* fall through to oEmbed */
    }
  }

  const res = await fetch(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(webUrl)}&format=json`,
    { cache: "no-store" },
  );
  if (res.status === 404) {
    throw new ImportError("youtube_not_found", "YouTube says this video doesn't exist or isn't public (oEmbed 404).", 404);
  }
  if (!res.ok) throw new ImportError("youtube_api_error", `YouTube oEmbed failed (HTTP ${res.status}).`, 502);
  const d = (await res.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
  return {
    provider: "youtube",
    externalId: id,
    webUrl,
    title: d.title,
    channelTitle: d.author_name,
    thumbnailUrl: d.thumbnail_url ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  };
}
