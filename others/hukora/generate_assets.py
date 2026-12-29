#!/usr/bin/env python3
"""Generate Hukora brand assets: SVG masters + PNG renders.
Identity: Instrument Serif wordmark (direction B, 2026-12-25) + A Play-O tile."""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = "/home/user"
FONT = os.path.join(ROOT, "hukora/fonts/instrument-serif-400.ttf")
OUT = os.path.join(ROOT, "hukora-brand-assets")
os.makedirs(f"{OUT}/svg", exist_ok=True)
os.makedirs(f"{OUT}/png", exist_ok=True)

INK = (19, 19, 21)        # #131315
SIGNAL = (255, 59, 31)    # #FF3B1F
WHITE = (255, 255, 255)

FS = 900                      # master font size for wordmark renders
TRACKING = 0.0                # serif wordmark: no negative tracking
font = ImageFont.truetype(FONT, FS)

# --- measure lowercase 'o' glyph height to size the ring to x-height ---
ob = font.getbbox("o")
O_H = ob[3] - ob[1]
RING_D = O_H * 1.05
RING_W = RING_D * 0.10        # serif-weight ring
GAP = RING_D * 0.07


def draw_tri(draw, pts, color, r=None):
    draw.polygon(pts, fill=color)
    h = max(y for _, y in pts) - min(y for _, y in pts)
    w = max(2, int(h * 0.09))
    draw.line([pts[0], pts[1], pts[2], pts[0]], fill=color, width=w, joint="curve")


def tri_points(cx, cy, d):
    """Play triangle optically centred in a ring of diameter d."""
    tw, th = d * 0.40, d * 0.42
    left = cx - tw * 0.30           # optical shift right
    return [(left, cy - th / 2), (left + tw, cy), (left, cy + th / 2)]


def render_segment(draw, text, x, baseline, color):
    """Draw text char-by-char with tracking; returns end x."""
    for ch in text:
        draw.text((x, baseline), ch, font=font, fill=color, anchor="ls")
        x += font.getlength(ch) + TRACKING
    return x - TRACKING


def wordmark_master(text_color, play_color):
    """Render wordmark at FS, autocropped. Returns (image, meta)."""
    W = int(font.getlength("huk") + font.getlength("ra") + TRACKING * 3 + RING_D + GAP * 2) + FS
    H = int(FS * 1.9)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    x0 = FS * 0.1
    baseline = FS * 1.15
    x1 = render_segment(d, "huk", x0, baseline, text_color)
    ring_left = x1 + GAP
    overshoot = O_H * 0.02
    ring_top = baseline - RING_D + overshoot
    d.ellipse([ring_left, ring_top, ring_left + RING_D, ring_top + RING_D],
              outline=text_color, width=int(RING_W))
    cx, cy = ring_left + RING_D / 2, ring_top + RING_D / 2
    draw_tri(d, tri_points(cx, cy, RING_D), play_color, RING_D * 0.045)
    x2 = render_segment(d, "ra", ring_left + RING_D + GAP, baseline, text_color)
    # autocrop with padding
    bbox = img.getbbox()
    pad = int(FS * 0.05)
    bbox = (max(0, bbox[0] - pad), max(0, bbox[1] - pad),
            min(W, bbox[2] + pad), min(H, bbox[3] + pad))
    meta = dict(baseline=baseline - bbox[1], ring_left=ring_left - bbox[0] + pad - pad,
                ring_top=ring_top - bbox[1], w=bbox[2] - bbox[0], h=bbox[3] - bbox[1],
                raw_ring_left=ring_left, raw_ring_top=ring_top, crop=bbox)
    return img.crop(bbox), meta


def save_resized(img, path, width):
    h = round(img.height * width / img.width)
    img.resize((width, h), Image.LANCZOS).save(path)


def render_tile(size=1024, bg=INK, ring=WHITE, play=SIGNAL, rounded=True, full_bleed=False, ring_r=0.24):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if full_bleed:
        d.rectangle([0, 0, size, size], fill=bg)
    elif rounded:
        d.rounded_rectangle([0, 0, size - 1, size - 1], radius=size * 0.26, fill=bg)
    else:
        d.rectangle([0, 0, size, size], fill=bg)
    cx = cy = size / 2
    rd = ring_r * size
    d.ellipse([cx - rd, cy - rd, cx + rd, cy + rd], outline=ring, width=int(size * 0.08))
    pts = [(cx - size * 0.055, cy - size * 0.12), (cx + size * 0.155, cy), (cx - size * 0.055, cy + size * 0.12)]
    draw_tri(d, pts, play, size * 0.02)
    return img


def render_bare(size=1024, ring=WHITE, play=SIGNAL):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cx = cy = size / 2
    rd = size * 0.26
    d.ellipse([cx - rd, cy - rd, cx + rd, cy + rd], outline=ring, width=int(size * 0.085))
    pts = [(cx - size * 0.06, cy - size * 0.13), (cx + size * 0.17, cy), (cx - size * 0.06, cy + size * 0.13)]
    draw_tri(d, pts, play, size * 0.022)
    return img


# ================= WORDMARK PNGs =================
masters = {}
for name, tc, pc in [("light", INK, SIGNAL), ("dark", WHITE, SIGNAL),
                     ("mono-black", INK, INK), ("mono-white", WHITE, WHITE)]:
    img, meta = wordmark_master(tc, pc)
    masters[name] = (img, meta)
    for w in (2048, 1024, 512, 256):
        save_resized(img, f"{OUT}/png/wordmark-{name}-{w}.png", w)
    img.save(f"{OUT}/png/wordmark-{name}-master.png")

# ================= ICON / AVATAR / WATERMARK PNGs =================
tile = render_tile(1024)
for w in (1024, 512, 192, 180, 64, 48, 32, 16):
    tile.resize((w, w), Image.LANCZOS).save(f"{OUT}/png/icon-tile-{w}.png")
tile.resize((180, 180), Image.LANCZOS).save(f"{OUT}/png/apple-touch-icon.png")
tile.resize((512, 512), Image.LANCZOS).save(f"{OUT}/png/android-chrome-512.png")
tile.resize((192, 192), Image.LANCZOS).save(f"{OUT}/png/android-chrome-192.png")
tile.save(f"{OUT}/png/favicon.ico", format="ICO", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])

avatar = render_tile(1024, full_bleed=True, ring_r=0.265)
avatar.resize((1024, 1024), Image.LANCZOS).save(f"{OUT}/png/avatar-1024.png")
avatar.resize((512, 512), Image.LANCZOS).save(f"{OUT}/png/avatar-512.png")

for name, ring, play in [("white", WHITE, SIGNAL), ("ink", INK, SIGNAL),
                         ("mono-black", INK, INK), ("mono-white", WHITE, WHITE)]:
    bare = render_bare(1024, ring, play)
    bare.resize((512, 512), Image.LANCZOS).save(f"{OUT}/png/watermark-{name}-512.png")
    bare.resize((256, 256), Image.LANCZOS).save(f"{OUT}/png/watermark-{name}-256.png")

# ================= LOCKUP PNGs (tile + wordmark) =================
def lockup(wm_img, target_w=1400):
    tile_h = 560
    t = render_tile(1024).resize((tile_h, tile_h), Image.LANCZOS)
    wm_h = int(tile_h * 0.62)
    wm = wm_img.resize((round(wm_img.width * wm_h / wm_img.height), wm_h), Image.LANCZOS)
    gap = int(tile_h * 0.32)
    W = tile_h + gap + wm.width
    H = tile_h
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    canvas.alpha_composite(t, (0, 0))
    canvas.alpha_composite(wm, (tile_h + gap, (H - wm_h) // 2))
    return canvas.resize((target_w, round(H * target_w / W)), Image.LANCZOS)

lockup(masters["light"][0]).save(f"{OUT}/png/lockup-horizontal-light.png")
lockup(masters["dark"][0]).save(f"{OUT}/png/lockup-horizontal-dark.png")

# ================= SVG MASTERS =================
def svg_wordmark(text_color, play_color, fname):
    img, m = masters["light" if text_color == INK and play_color == SIGNAL else
                     "dark" if text_color == WHITE and play_color == SIGNAL else
                     "mono-black" if text_color == INK else "mono-white"]
    bl = m["baseline"]
    rl = m["raw_ring_left"] - m["crop"][0]
    rt = m["raw_ring_top"] - m["crop"][1]
    cx, cy = rl + RING_D / 2, rt + RING_D / 2
    pts = tri_points(cx, cy, RING_D)
    pts_s = " ".join(f"{x:.0f},{y:.0f}" for x, y in pts)
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {m["w"]} {m["h"]}" fill="none">
  <text x="0" y="{bl:.0f}" font-family="Instrument Serif, Georgia, serif" font-size="{FS}" font-weight="400" letter-spacing="{TRACKING:.0f}" fill="{text_color}">huk</text>
  <text x="{rl + RING_D + GAP - m['crop'][0] + (m['crop'][0]-0):.0f}" y="{bl:.0f}" font-family="Instrument Serif, Georgia, serif" font-size="{FS}" font-weight="400" letter-spacing="{TRACKING:.0f}" fill="{text_color}"></text>
  <circle cx="{cx:.0f}" cy="{cy:.0f}" r="{RING_D/2:.0f}" stroke="{text_color}" stroke-width="{RING_W:.0f}"/>
  <polygon points="{pts_s}" fill="{play_color}" stroke="{play_color}" stroke-width="{RING_D*0.09:.0f}" stroke-linejoin="round"/>
</svg>'''
    # second text run positioned absolutely (x = ring right edge + gap, relative to crop)
    x_ra = (m["raw_ring_left"] + RING_D + GAP) - m["crop"][0]
    svg = svg.replace("<text x=\"", "<text x=\"", 1)
    import re
    svg = re.sub(r'<text x="[0-9.]+" y="[^"]+" font-family="Instrument Serif[^>]*></text>',
                 f'<text x="{x_ra:.0f}" y="{bl:.0f}" font-family="Instrument Serif, Georgia, serif" font-size="{FS}" font-weight="400" letter-spacing="{TRACKING:.0f}" fill="{text_color}">ra</text>', svg)
    open(f"{OUT}/svg/{fname}", "w").write(svg)


def hexc(c):
    return "#%02X%02X%02X" % c


svg_wordmark("#131315", "#FF3B1F", "hukora-wordmark-light.svg")
svg_wordmark("#FFFFFF", "#FF3B1F", "hukora-wordmark-dark.svg")
svg_wordmark("#131315", "#131315", "hukora-wordmark-mono-black.svg")
svg_wordmark("#FFFFFF", "#FFFFFF", "hukora-wordmark-mono-white.svg")

TILE_SVG = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect x="1" y="1" width="98" height="98" rx="26" fill="#131315"/>
  <circle cx="50" cy="50" r="24" fill="none" stroke="#FFFFFF" stroke-width="8"/>
  <polygon points="44.5,38 65.5,50 44.5,62" fill="#FF3B1F" stroke="#FF3B1F" stroke-width="4" stroke-linejoin="round"/>
</svg>'''
open(f"{OUT}/svg/hukora-tile.svg", "w").write(TILE_SVG)
open(f"{OUT}/svg/favicon.svg", "w").write(TILE_SVG)

AVATAR_SVG = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" fill="#131315"/>
  <circle cx="50" cy="50" r="26.5" fill="none" stroke="#FFFFFF" stroke-width="8.5"/>
  <polygon points="44,37 67,50 44,63" fill="#FF3B1F" stroke="#FF3B1F" stroke-width="4.5" stroke-linejoin="round"/>
</svg>'''
open(f"{OUT}/svg/hukora-avatar.svg", "w").write(AVATAR_SVG)


def bare_svg(ring, play, fname):
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <circle cx="50" cy="50" r="26" fill="none" stroke="{ring}" stroke-width="8.5"/>
  <polygon points="44,37 67,50 44,63" fill="{play}" stroke="{play}" stroke-width="4.5" stroke-linejoin="round"/>
</svg>'''
    open(f"{OUT}/svg/{fname}", "w").write(svg)


bare_svg("#FFFFFF", "#FF3B1F", "hukora-bare-white.svg")
bare_svg("#131315", "#FF3B1F", "hukora-bare-ink.svg")
bare_svg("#131315", "#131315", "hukora-bare-mono-black.svg")
bare_svg("#FFFFFF", "#FFFFFF", "hukora-bare-mono-white.svg")

# lockup SVGs: tile + wordmark group scaled to sit beside it
def lockup_svg(text_color, play_color, fname):
    img, m = masters["light" if text_color == "#131315" else "dark"]
    bl = m["baseline"]; rl = m["raw_ring_left"] - m["crop"][0]; rt = m["raw_ring_top"] - m["crop"][1]
    cx, cy = rl + RING_D / 2, rt + RING_D / 2
    pts = " ".join(f"{x:.0f},{y:.0f}" for x, y in tri_points(cx, cy, RING_D))
    x_ra = (m["raw_ring_left"] + RING_D + GAP) - m["crop"][0]
    H = 560.0
    s = (H * 0.62) / m["h"]
    tx = H + H * 0.32
    ty = (H - m["h"] * s) / 2
    W = tx + m["w"] * s
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W:.0f} {H:.0f}" fill="none">
  <rect x="4" y="4" width="{H-8:.0f}" height="{H-8:.0f}" rx="{H*0.26:.0f}" fill="#131315"/>
  <circle cx="{H/2:.0f}" cy="{H/2:.0f}" r="{H*0.24:.0f}" fill="none" stroke="#FFFFFF" stroke-width="{H*0.08:.0f}"/>
  <polygon points="{H*0.445:.0f},{H*0.38:.0f} {H*0.655:.0f},{H*0.5:.0f} {H*0.445:.0f},{H*0.62:.0f}" fill="#FF3B1F" stroke="#FF3B1F" stroke-width="{H*0.04:.0f}" stroke-linejoin="round"/>
  <g transform="translate({tx:.0f} {ty:.0f}) scale({s:.4f})">
    <text x="0" y="{bl:.0f}" font-family="Instrument Serif, Georgia, serif" font-size="{FS}" font-weight="400" letter-spacing="{TRACKING:.0f}" fill="{text_color}">huk</text>
    <text x="{x_ra:.0f}" y="{bl:.0f}" font-family="Instrument Serif, Georgia, serif" font-size="{FS}" font-weight="400" letter-spacing="{TRACKING:.0f}" fill="{text_color}">ra</text>
    <circle cx="{cx:.0f}" cy="{cy:.0f}" r="{RING_D/2:.0f}" stroke="{text_color}" stroke-width="{RING_W:.0f}"/>
    <polygon points="{pts}" fill="{play_color}" stroke="{play_color}" stroke-width="{RING_D*0.09:.0f}" stroke-linejoin="round"/>
  </g>
</svg>'''
    open(f"{OUT}/svg/{fname}", "w").write(svg)


lockup_svg("#131315", "#FF3B1F", "hukora-lockup-horizontal-light.svg")
lockup_svg("#FFFFFF", "#FF3B1F", "hukora-lockup-horizontal-dark.svg")

# ================= README =================
readme = f"""HUKORA BRAND ASSETS v1.0
Primary wordmark R1 + Standalone Play-O tile (A) · hukora.app

COLOURS
  Ink #131315 · Signal #FF3B1F · Paper #FFFFFF
  Font: Instrument Serif (wordmark); Geist for product text

FILES
  svg/                Vector masters (wordmark references Instrument Serif font)
  png/wordmark-*      R1 wordmark: light (ink/orange), dark (white/orange),
                      mono-black, mono-white — at 256/512/1024/2048px + master
  png/icon-tile-*     Play-O tile icon: 16-1024px, apple-touch, android
  png/favicon.ico     Multi-size favicon (16-256)
  png/avatar-*        Full-bleed avatar (circle-crop safe)
  png/watermark-*     Bare Play-O mark for clip watermarks/overlays
  png/lockup-*        Horizontal lockup (tile + wordmark)

RULES (see styleguide)
  Clear space = height of the 'o' ring. Wordmark min width 110px digital.
  Never stretch, recolour the play, rotate, add effects, or retype the wordmark.
  Gradient (#7C3AED -> #06B6D4) is campaign-only, never the logo.
"""
open(f"{OUT}/README.txt", "w").write(readme)

n = sum(len(f) for _, _, f in os.walk(OUT))
print(f"Done. {n} files in {OUT}")
for root, _, files in os.walk(OUT):
    for f in sorted(files):
        print(" ", os.path.relpath(os.path.join(root, f), OUT))
