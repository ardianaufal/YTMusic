#!/usr/bin/env python3
"""Generate crisp official YouTube Music icons (.svg, .png, .icns, and Retina tray PNGs)."""

from __future__ import annotations

import io
import math
import shutil
import struct
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image, ImageFilter

ROOT_DIR = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT_DIR / "assets"

YT_RED = (0xFF, 0x00, 0x00)
WHITE = (0xFF, 0xFF, 0xFF)

# Official YouTube Music 24x24 vector geometry
OFFICIAL_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1024" height="1024">
  <circle cx="12" cy="12" r="12" fill="#FF0000"/>
  <path fill="#FFFFFF" d="M12 4.896c-3.924 0-7.104 3.18-7.104 7.104s3.18 7.104 7.104 7.104 7.104-3.18 7.104-7.104-3.18-7.104-7.104-7.104zm0 13.332c-3.432 0-6.228-2.796-6.228-6.228S8.568 5.772 12 5.772s6.228 2.796 6.228 6.228-2.796 6.228-6.228 6.228z"/>
  <polygon fill="#FFFFFF" points="9.684,8.46 9.684,15.54 15.816,12"/>
</svg>
"""


def clamp01(value: float) -> float:
    if value <= 0.0:
        return 0.0
    if value >= 1.0:
        return 1.0
    return value


def triangle_sdf(
    px: float,
    py: float,
    p0: tuple[float, float],
    p1: tuple[float, float],
    p2: tuple[float, float],
) -> float:
    """Exact signed Euclidean distance to triangle (negative inside, positive outside)."""
    e0x, e0y = p1[0] - p0[0], p1[1] - p0[1]
    e1x, e1y = p2[0] - p1[0], p2[1] - p1[1]
    e2x, e2y = p0[0] - p2[0], p0[1] - p2[1]

    v0x, v0y = px - p0[0], py - p0[1]
    v1x, v1y = px - p1[0], py - p1[1]
    v2x, v2y = px - p2[0], py - p2[1]

    def seg_dist_sq(ex: float, ey: float, vx: float, vy: float) -> float:
        ee = ex * ex + ey * ey
        t = clamp01((vx * ex + vy * ey) / ee) if ee > 0.0 else 0.0
        dx = vx - ex * t
        dy = vy - ey * t
        return dx * dx + dy * dy

    d2 = min(
        seg_dist_sq(e0x, e0y, v0x, v0y),
        seg_dist_sq(e1x, e1y, v1x, v1y),
        seg_dist_sq(e2x, e2y, v2x, v2y),
    )

    orient = 1.0 if (e0x * e1y - e0y * e1x) >= 0.0 else -1.0
    s0 = (e0x * v0y - e0y * v0x) * orient
    s1 = (e1x * v1y - e1y * v1x) * orient
    s2 = (e2x * v2y - e2y * v2x) * orient
    inside = min(s0, s1, s2) >= 0.0
    dist = math.sqrt(d2)
    return -dist if inside else dist


def render_yt_music_logo(
    size: int,
    radius: float,
    ring_inner_ratio: float = 0.519,
    ring_outer_ratio: float = 0.592,
    with_shadow: bool = False,
) -> Image.Image:
    """Render the YouTube Music logo using exact SDF coverage + stratified corner sampling."""
    cx = size / 2.0
    cy = size / 2.0
    r_inner = radius * ring_inner_ratio
    r_outer = radius * ring_outer_ratio

    p0 = (cx - 0.193 * radius, cy - 0.295 * radius)
    p1 = (cx - 0.193 * radius, cy + 0.295 * radius)
    p2 = (cx + 0.318 * radius, cy)

    tri_min_x = max(0, int(math.floor(min(p0[0], p1[0], p2[0]) - 2.0)))
    tri_max_x = min(size - 1, int(math.ceil(max(p0[0], p1[0], p2[0]) + 2.0)))
    tri_min_y = max(0, int(math.floor(min(p0[1], p1[1], p2[1]) - 2.0)))
    tri_max_y = min(size - 1, int(math.ceil(max(p0[1], p1[1], p2[1]) + 2.0)))

    # 4x4 stratified offsets for subpixel-crisp triangle vertices/edges
    sub_offsets = (
        (-0.375, -0.375), (-0.125, -0.375), (0.125, -0.375), (0.375, -0.375),
        (-0.375, -0.125), (-0.125, -0.125), (0.125, -0.125), (0.375, -0.125),
        (-0.375,  0.125), (-0.125,  0.125), (0.125,  0.125), (0.375,  0.125),
        (-0.375,  0.375), (-0.125,  0.375), (0.125,  0.375), (0.375,  0.375),
    )

    logo = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    pixels = logo.load()

    r_limit = radius + 1.5
    for y in range(size):
        py = y + 0.5
        dy = py - cy
        if abs(dy) > r_limit:
            continue
        in_tri_y = tri_min_y <= y <= tri_max_y
        for x in range(size):
            px = x + 0.5
            dx = px - cx
            dist = math.hypot(dx, dy)
            if dist > r_limit:
                continue

            alpha_cov = clamp01(radius + 0.5 - dist)
            if alpha_cov <= 0.0:
                continue

            ring_cov = max(
                0.0,
                clamp01(r_outer + 0.5 - dist) - clamp01(r_inner + 0.5 - dist),
            )

            tri_cov = 0.0
            if in_tri_y and tri_min_x <= x <= tri_max_x:
                sdf = triangle_sdf(px, py, p0, p1, p2)
                if sdf <= -1.2:
                    tri_cov = 1.0
                elif sdf < 1.2:
                    hits = 0
                    for ox, oy in sub_offsets:
                        if triangle_sdf(px + ox, py + oy, p0, p1, p2) <= 0.0:
                            hits += 1
                    tri_cov = hits / 16.0

            white_cov = clamp01(max(ring_cov, tri_cov))
            r_col = int(round(YT_RED[0] * (1.0 - white_cov) + WHITE[0] * white_cov))
            g_col = int(round(YT_RED[1] * (1.0 - white_cov) + WHITE[1] * white_cov))
            b_col = int(round(YT_RED[2] * (1.0 - white_cov) + WHITE[2] * white_cov))
            a_col = int(round(255.0 * alpha_cov))
            pixels[x, y] = (r_col, g_col, b_col, a_col)

    if not with_shadow or size < 64:
        return logo

    shadow_offset_y = max(1, int(round(size * 0.014)))
    shadow_blur = max(1.0, size * 0.020)
    shadow_alpha = Image.new("L", (size, size), 0)
    sh_pixels = shadow_alpha.load()
    for y in range(size):
        py = y + 0.5 - shadow_offset_y
        dy = py - cy
        if abs(dy) > r_limit:
            continue
        for x in range(size):
            px = x + 0.5
            dist = math.hypot(px - cx, dy)
            cov = clamp01(radius + 0.5 - dist)
            if cov > 0.0:
                sh_pixels[x, y] = int(round(90.0 * cov))

    shadow_rgba = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    shadow_rgba.paste((0, 0, 0, 255), (0, 0), shadow_alpha)
    shadow_rgba = shadow_rgba.filter(ImageFilter.GaussianBlur(radius=shadow_blur))
    shadow_rgba.alpha_composite(logo)
    return shadow_rgba


def render_app_icon_size(size: int) -> Image.Image:
    """Render an app icon frame at exact target resolution."""
    if size >= 64:
        # 880px diameter inside 1024px canvas (~440/1024 = 0.4297) matches macOS Dock sizing
        return render_yt_music_logo(
            size=size,
            radius=size * (440.0 / 1024.0),
            ring_inner_ratio=0.519,
            ring_outer_ratio=0.592,
            with_shadow=True,
        )
    # Crisp edge-to-edge small Finder/UI icons (16px, 32px) with slightly heavier ring
    return render_yt_music_logo(
        size=size,
        radius=size * 0.46,
        ring_inner_ratio=0.512,
        ring_outer_ratio=0.602,
        with_shadow=False,
    )


def encode_png(image: Image.Image) -> bytes:
    buf = io.BytesIO()
    image.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def generate_icns_native_mac(out_icns: Path) -> bool:
    """Use Apple's iconutil on macOS when available for native LaunchServices fidelity."""
    if sys.platform != "darwin" or not shutil.which("iconutil"):
        return False

    iconset_specs: list[tuple[str, int]] = [
        ("icon_16x16.png", 16),
        ("icon_16x16@2x.png", 32),
        ("icon_32x32.png", 32),
        ("icon_32x32@2x.png", 64),
        ("icon_128x128.png", 128),
        ("icon_128x128@2x.png", 256),
        ("icon_256x256.png", 256),
        ("icon_256x256@2x.png", 512),
        ("icon_512x512.png", 512),
        ("icon_512x512@2x.png", 1024),
    ]

    cache: dict[int, bytes] = {}
    with tempfile.TemporaryDirectory() as tmp:
        iconset_dir = Path(tmp) / "AppIcon.iconset"
        iconset_dir.mkdir(parents=True, exist_ok=True)
        for filename, px in iconset_specs:
            if px not in cache:
                cache[px] = encode_png(render_app_icon_size(px))
            (iconset_dir / filename).write_bytes(cache[px])

        subprocess.run(
            ["iconutil", "-c", "icns", str(iconset_dir), "-o", str(out_icns)],
            check=True,
        )
    return True


def generate_icns(out_icns: Path) -> None:
    """Write standard macOS .icns container using exact Apple chunk types."""
    if generate_icns_native_mac(out_icns):
        return

    chunk_specs: list[tuple[bytes, int]] = [
        (b"icp4", 16),
        (b"ic11", 32),   # 16x16@2x
        (b"icp5", 32),
        (b"ic12", 64),   # 32x32@2x
        (b"ic07", 128),
        (b"ic13", 256),  # 128x128@2x
        (b"ic08", 256),
        (b"ic14", 512),  # 256x256@2x
        (b"ic09", 512),
        (b"ic10", 1024), # 512x512@2x
    ]

    cache: dict[int, bytes] = {}
    chunks: list[bytes] = []
    for ostype, size in chunk_specs:
        if size not in cache:
            cache[size] = encode_png(render_app_icon_size(size))
        payload = cache[size]
        chunks.append(struct.pack(">4sI", ostype, 8 + len(payload)) + payload)

    body = b"".join(chunks)
    header = struct.pack(">4sI", b"icns", 8 + len(body))
    out_icns.write_bytes(header + body)


def generate_tray_icons() -> None:
    """Generate crisp 1x/2x/3x full-color YouTube Music menu bar PNGs."""
    specs = [
        ("tray.png", 18),
        ("tray@2x.png", 36),
        ("tray@3x.png", 54),
    ]
    for filename, size in specs:
        img = render_yt_music_logo(
            size=size,
            radius=size * 0.445,
            ring_inner_ratio=0.512,
            ring_outer_ratio=0.602,
            with_shadow=False,
        )
        img.save(ASSETS_DIR / filename, format="PNG", optimize=True)


def main() -> None:
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    (ASSETS_DIR / "icon.svg").write_text(OFFICIAL_SVG, encoding="utf-8")

    icon_1024 = render_app_icon_size(1024)
    icon_1024.save(ASSETS_DIR / "icon.png", format="PNG", optimize=True)

    generate_icns(ASSETS_DIR / "icon.icns")
    generate_tray_icons()
    print("Generated crisp YouTube Music icons in", ASSETS_DIR)


if __name__ == "__main__":
    main()
