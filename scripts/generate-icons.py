#!/usr/bin/env python3
"""Generate crisp official YouTube Music icons (.svg, .png, .icns, .ico, tray, and thumbar PNGs)."""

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


def render_windows_icon_size(size: int) -> Image.Image:
    """Render a Windows icon frame at exact target resolution."""
    if size >= 64:
        return render_yt_music_logo(
            size=size,
            radius=size * 0.465,
            ring_inner_ratio=0.519,
            ring_outer_ratio=0.592,
            with_shadow=True,
        )
    return render_yt_music_logo(
        size=size,
        radius=size * 0.47,
        ring_inner_ratio=0.512,
        ring_outer_ratio=0.602,
        with_shadow=False,
    )


def encode_ico_dib(image: Image.Image) -> bytes:
    """Encode an RGBA image as a 32-bit BGRA DIB + 1-bit AND mask for Windows ICO."""
    rgba = image.convert("RGBA")
    width, height = rgba.size
    pixels = rgba.load()

    xor_rows = bytearray()
    and_stride = ((width + 31) // 32) * 4
    and_rows = bytearray()

    for y in range(height - 1, -1, -1):
        and_row = bytearray(and_stride)
        for x in range(width):
            r, g, b, a = pixels[x, y]
            xor_rows.extend((b, g, r, a))
            if a == 0:
                and_row[x >> 3] |= 1 << (7 - (x & 7))
        and_rows.extend(and_row)

    header = struct.pack(
        "<IiiHHIIiiII",
        40,              # biSize
        width,           # biWidth
        height * 2,      # biHeight (XOR + AND)
        1,               # biPlanes
        32,              # biBitCount
        0,               # biCompression (BI_RGB)
        len(xor_rows),   # biSizeImage
        0,               # biXPelsPerMeter
        0,               # biYPelsPerMeter
        0,               # biClrUsed
        0,               # biClrImportant
    )
    return header + bytes(xor_rows) + bytes(and_rows)


def generate_ico(out_ico: Path) -> None:
    """Write a multi-resolution Windows .ico (DIB for 16..128, PNG for 256)."""
    sizes = [16, 24, 32, 48, 64, 128, 256]
    entries: list[tuple[int, bytes]] = []
    for size in sizes:
        img = render_windows_icon_size(size)
        payload = encode_png(img) if size >= 256 else encode_ico_dib(img)
        entries.append((size, payload))

    ico_header = struct.pack("<HHH", 0, 1, len(entries))
    offset = 6 + len(entries) * 16
    dir_table = bytearray()
    payload_blobs: list[bytes] = []

    for size, payload in entries:
        b_dim = 0 if size >= 256 else size
        dir_table.extend(
            struct.pack(
                "<BBBBHHII",
                b_dim,          # bWidth
                b_dim,          # bHeight
                0,              # bColorCount
                0,              # bReserved
                1,              # wPlanes
                32,             # wBitCount
                len(payload),   # dwBytesInRes
                offset,         # dwImageOffset
            )
        )
        payload_blobs.append(payload)
        offset += len(payload)

    out_ico.write_bytes(ico_header + bytes(dir_table) + b"".join(payload_blobs))


def box_sdf(
    px: float,
    py: float,
    x0: float,
    y0: float,
    x1: float,
    y1: float,
) -> float:
    """Exact signed distance to axis-aligned rectangle [x0, x1] x [y0, y1]."""
    cx = (x0 + x1) * 0.5
    cy = (y0 + y1) * 0.5
    hx = (x1 - x0) * 0.5
    hy = (y1 - y0) * 0.5
    qx = abs(px - cx) - hx
    qy = abs(py - cy) - hy
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0)


def render_white_sdf(size: int, sdf_fn) -> Image.Image:
    """Render a crisp white-on-transparent icon using 4x4 stratified SDF sampling."""
    sub_offsets = (
        (-0.375, -0.375), (-0.125, -0.375), (0.125, -0.375), (0.375, -0.375),
        (-0.375, -0.125), (-0.125, -0.125), (0.125, -0.125), (0.375, -0.125),
        (-0.375,  0.125), (-0.125,  0.125), (0.125,  0.125), (0.375,  0.125),
        (-0.375,  0.375), (-0.125,  0.375), (0.125,  0.375), (0.375,  0.375),
    )
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    pixels = img.load()
    for y in range(size):
        py = y + 0.5
        for x in range(size):
            px = x + 0.5
            d = sdf_fn(px, py)
            if d <= -1.2:
                cov = 1.0
            elif d >= 1.2:
                cov = 0.0
            else:
                hits = 0
                for ox, oy in sub_offsets:
                    if sdf_fn(px + ox, py + oy) <= 0.0:
                        hits += 1
                cov = hits / 16.0
            if cov > 0.0:
                pixels[x, y] = (255, 255, 255, int(round(255.0 * cov)))
    return img


def generate_thumbar_icons() -> None:
    """Generate crisp 32x32 white taskbar thumbar icons for Windows."""
    size = 32
    icons = {
        "thumbar-play.png": lambda px, py: triangle_sdf(
            px, py, (9.0, 6.0), (9.0, 26.0), (25.0, 16.0)
        ),
        "thumbar-pause.png": lambda px, py: min(
            box_sdf(px, py, 8.0, 6.5, 13.5, 25.5),
            box_sdf(px, py, 18.5, 6.5, 24.0, 25.5),
        ),
        "thumbar-next.png": lambda px, py: min(
            triangle_sdf(px, py, (6.5, 7.0), (6.5, 25.0), (20.5, 16.0)),
            box_sdf(px, py, 21.5, 7.0, 25.5, 25.0),
        ),
        "thumbar-prev.png": lambda px, py: min(
            box_sdf(px, py, 6.5, 7.0, 10.5, 25.0),
            triangle_sdf(px, py, (25.5, 7.0), (25.5, 25.0), (11.5, 16.0)),
        ),
    }
    for filename, sdf_fn in icons.items():
        img = render_white_sdf(size, sdf_fn)
        img.save(ASSETS_DIR / filename, format="PNG", optimize=True)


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
    generate_ico(ASSETS_DIR / "icon.ico")
    generate_tray_icons()
    generate_thumbar_icons()
    print("Generated crisp YouTube Music icons in", ASSETS_DIR)


if __name__ == "__main__":
    main()
