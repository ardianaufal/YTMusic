#!/usr/bin/env python3
"""Generate macOS app icon (.png, .icns) and Retina menu bar template icons."""

from __future__ import annotations

import io
import math
import struct
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT_DIR = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT_DIR / "assets"


def create_squircle_mask(size: int, box_size: int, exponent: float = 4.6) -> Image.Image:
    """Create a smooth macOS Big Sur+ style superellipse squircle alpha mask."""
    half = box_size / 2.0
    offset = (size - box_size) / 2.0
    mask = Image.new("L", (size, size), 0)
    pixels = mask.load()

    for y in range(size):
        ny = abs((y + 0.5 - offset - half) / half)
        if ny > 1.02:
            continue
        ny_pow = ny ** exponent
        for x in range(size):
            nx = abs((x + 0.5 - offset - half) / half)
            if nx > 1.02:
                continue
            val = nx ** exponent + ny_pow
            # Soft anti-aliased edge around val == 1.0
            dist = (val ** (1.0 / exponent) - 1.0) * half
            if dist <= -0.75:
                pixels[x, y] = 255
            elif dist < 0.75:
                alpha = int(round(255 * (0.75 - dist) / 1.5))
                pixels[x, y] = max(0, min(255, alpha))

    return mask


def create_gradient(size: int) -> Image.Image:
    """Create a vibrant crimson-red diagonal gradient (#FF1744 -> #C4001D)."""
    top_left = (0xFF, 0x17, 0x44)
    bottom_right = (0xC4, 0x00, 0x1D)
    grad = Image.new("RGBA", (size, size))
    pixels = grad.load()
    denom = float((size - 1) * 2)

    for y in range(size):
        for x in range(size):
            t = (x + y) / denom
            r = int(round(top_left[0] + (bottom_right[0] - top_left[0]) * t))
            g = int(round(top_left[1] + (bottom_right[1] - top_left[1]) * t))
            b = int(round(top_left[2] + (bottom_right[2] - top_left[2]) * t))
            pixels[x, y] = (r, g, b, 255)

    return grad


def generate_app_icon(out_png: Path) -> Image.Image:
    """Generate a 1024x1024 macOS app icon using 2x supersampling."""
    ss = 2048
    box = 1648  # 824px at 1024 scale (Apple HIG macOS squircle safe area)

    canvas = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    squircle_mask = create_squircle_mask(ss, box)

    # Subtle native drop shadow under the squircle
    shadow = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    shadow_fill = Image.new("RGBA", (ss, ss), (0, 0, 0, 95))
    shadow.paste(shadow_fill, (0, 28), squircle_mask)
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=34))
    canvas.alpha_composite(shadow)

    # Gradient squircle body
    gradient = create_gradient(ss)
    body = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    body.paste(gradient, (0, 0), squircle_mask)

    # Subtle top-edge specular sheen inside squircle
    sheen = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    sheen_draw = ImageDraw.Draw(sheen)
    sheen_draw.ellipse(
        (ss * 0.1, -ss * 0.25, ss * 0.9, ss * 0.55),
        fill=(255, 255, 255, 36),
    )
    sheen_masked = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    sheen_masked.paste(sheen, (0, 0), squircle_mask)
    body.alpha_composite(sheen_masked)

    canvas.alpha_composite(body)

    # Crisp white music disc ring and centered play triangle
    draw = ImageDraw.Draw(canvas)
    cx = ss / 2.0
    cy = ss / 2.0

    # Outer white ring
    outer_r = box * 0.305
    ring_width = max(1, int(round(box * 0.042)))
    draw.ellipse(
        (cx - outer_r, cy - outer_r, cx + outer_r, cy + outer_r),
        outline=(255, 255, 255, 248),
        width=ring_width,
    )

    # Subtle inner hairline ring for extra polish (YouTube Music motif)
    inner_r = box * 0.222
    inner_width = max(1, int(round(box * 0.014)))
    draw.ellipse(
        (cx - inner_r, cy - inner_r, cx + inner_r, cy + inner_r),
        outline=(255, 255, 255, 110),
        width=inner_width,
    )

    # Optically centered play triangle
    tri_r = box * 0.135
    shift_x = tri_r * 0.14
    p1 = (cx + shift_x + tri_r * 0.92, cy)
    p2 = (cx + shift_x - tri_r * 0.68, cy - tri_r * 0.86)
    p3 = (cx + shift_x - tri_r * 0.68, cy + tri_r * 0.86)
    draw.polygon([p1, p2, p3], fill=(255, 255, 255, 255))

    final_icon = canvas.resize((1024, 1024), Image.Resampling.LANCZOS)
    final_icon.save(out_png, format="PNG")
    return final_icon


def encode_png(image: Image.Image) -> bytes:
    buf = io.BytesIO()
    image.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def generate_icns(base_icon: Image.Image, out_icns: Path) -> None:
    """Write a spec-compliant multi-resolution macOS .icns container."""
    chunk_specs: list[tuple[bytes, int]] = [
        (b"icp4", 16),
        (b"icp5", 32),
        (b"icp6", 64),
        (b"ic07", 128),
        (b"ic08", 256),
        (b"ic09", 512),
        (b"ic10", 1024),
        (b"ic11", 32),   # 16x16@2x
        (b"ic12", 64),   # 32x32@2x
        (b"ic13", 256),  # 128x128@2x
        (b"ic14", 512),  # 256x256@2x
    ]

    cache: dict[int, bytes] = {}
    chunks: list[bytes] = []
    for ostype, size in chunk_specs:
        if size not in cache:
            resized = (
                base_icon
                if size == base_icon.width
                else base_icon.resize((size, size), Image.Resampling.LANCZOS)
            )
            cache[size] = encode_png(resized)
        payload = cache[size]
        chunks.append(struct.pack(">4sI", ostype, 8 + len(payload)) + payload)

    body = b"".join(chunks)
    header = struct.pack(">4sI", b"icns", 8 + len(body))
    out_icns.write_bytes(header + body)


def generate_tray_template(size: int, out_path: Path) -> None:
    """Generate monochrome black template icon for macOS menu bar."""
    ss = size * 8
    canvas = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)

    cx = ss / 2.0
    cy = ss / 2.0
    r = ss * 0.40
    stroke = max(2, int(round(ss * 0.11)))

    draw.ellipse(
        (cx - r, cy - r, cx + r, cy + r),
        outline=(0, 0, 0, 255),
        width=stroke,
    )

    tri_r = ss * 0.19
    shift_x = tri_r * 0.14
    p1 = (cx + shift_x + tri_r * 0.92, cy)
    p2 = (cx + shift_x - tri_r * 0.68, cy - tri_r * 0.86)
    p3 = (cx + shift_x - tri_r * 0.68, cy + tri_r * 0.86)
    draw.polygon([p1, p2, p3], fill=(0, 0, 0, 255))

    result = canvas.resize((size, size), Image.Resampling.LANCZOS)
    result.save(out_path, format="PNG")


def main() -> None:
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    base_icon = generate_app_icon(ASSETS_DIR / "icon.png")
    generate_icns(base_icon, ASSETS_DIR / "icon.icns")
    generate_tray_template(18, ASSETS_DIR / "trayTemplate.png")
    generate_tray_template(36, ASSETS_DIR / "trayTemplate@2x.png")
    print("Generated macOS app and tray icons in", ASSETS_DIR)


if __name__ == "__main__":
    main()
