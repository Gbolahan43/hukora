import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hukora — a week of Shorts that learn",
  description:
    "Upload one video. Leave with a week of Shorts. Hukora finds the moments, writes the hooks, cleans the audio and flags risks before you post.",
  icons: { icon: "/brand/avatar-512.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-night font-sans text-ivory antialiased">{children}</body>
    </html>
  );
}
