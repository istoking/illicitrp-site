"""Build the cinematic IRP hero loop from the original brand artwork.

Requires: pillow, numpy, imageio-ffmpeg. Run from the repo root:
    python scripts/build_hero_video.py
Outputs:
    assets/video/hero-loop.mp4
    assets/img/hero-poster.jpg
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets" / "img" / "hero-art.png"
OUT_VIDEO = ROOT / "assets" / "video" / "hero-loop.mp4"
OUT_POSTER = ROOT / "assets" / "img" / "hero-poster.jpg"

W, H = 1280, 720
FPS = 24
DURATION = 8.4
XFADE = 0.45

# (start, end, crop_start, crop_end) in 1920x1080 working space.
SHOTS = [
    (0.0, 2.2, (0, 0, 1920, 1080), (70, 40, 1780, 1042)),
    (2.2, 4.3, (500, 420, 1640, 1080), (430, 372, 1680, 1075)),
    (4.3, 6.3, (660, 150, 1860, 825), (600, 20, 1840, 717)),
    (6.3, 8.4, (110, 62, 1820, 1040), (0, 0, 1920, 1080)),
]


def ease(u: float) -> float:
    u = max(0.0, min(1.0, u))
    return u * u * (3 - 2 * u)


def lerp_box(a, b, u):
    return tuple(int(round(a[i] + (b[i] - a[i]) * u)) for i in range(4))


def prepare_source() -> Image.Image:
    img = Image.open(SOURCE).convert("RGB")
    img = img.resize((1920, 1080), Image.Resampling.LANCZOS)
    # Cinematic teal-and-ember grade.
    img = ImageEnhance.Contrast(img).enhance(1.08)
    img = ImageEnhance.Color(img).enhance(1.12)
    arr = np.asarray(img, dtype=np.float32) / 255.0
    # Lift shadows slightly toward indigo, push highlights toward warm amber.
    luma = arr @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    shadow = np.clip(1.0 - luma * 1.8, 0, 1)[..., None]
    highlight = np.clip(luma * 1.25 - 0.2, 0, 1)[..., None]
    arr = arr + shadow * np.array([-0.012, -0.006, 0.035], dtype=np.float32)
    arr = arr + highlight * np.array([0.045, 0.012, -0.03], dtype=np.float32)
    arr = np.clip(arr, 0, 1)
    return Image.fromarray((arr * 255).astype(np.uint8))


def make_overlays():
    # Vignette.
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    dx = (xx - W / 2) / (W / 2)
    dy = (yy - H / 2) / (H / 2)
    r = np.sqrt(dx * dx + dy * dy)
    vignette = np.clip(1.0 - np.clip((r - 0.45) / 0.85, 0, 1) ** 1.6 * 0.82, 0, 1)
    vignette = vignette[..., None]

    # Readability gradients: darker at the bottom and left (text side).
    vgrad = np.clip((yy - H * 0.38) / (H * 0.62), 0, 1) ** 1.5
    hgrad = np.clip(1.0 - xx / (W * 0.62), 0, 1) ** 1.4
    dark = 1.0 - (0.62 * vgrad + 0.45 * hgrad * (0.35 + 0.65 * vgrad))[..., None]
    return (vignette * dark).astype(np.float32)


def crop_frame(src: Image.Image, box, grain: np.ndarray, overlay: np.ndarray, idx: int) -> np.ndarray:
    x1, y1, x2, y2 = box
    x1 = max(0, min(src.width - 16, x1))
    y1 = max(0, min(src.height - 16, y1))
    x2 = max(x1 + 16, min(src.width, x2))
    y2 = max(y1 + 16, min(src.height, y2))
    frame = src.crop((x1, y1, x2, y2)).resize((W, H), Image.Resampling.BILINEAR)
    arr = np.asarray(frame, dtype=np.float32) / 255.0
    arr = arr * overlay
    # Moving grain tile for organic texture.
    gx = (idx * 17) % 240
    gy = (idx * 29) % 240
    g = grain[gy:gy + H, gx:gx + W]
    arr = np.clip(arr + g, 0, 1)
    return (arr * 255).astype(np.uint8)


def main() -> int:
    if not SOURCE.exists():
        print(f"Missing source artwork: {SOURCE}", file=sys.stderr)
        return 1
    src = prepare_source()
    overlay = make_overlays()
    rng = np.random.default_rng(7)
    grain = rng.normal(0, 0.018, (H + 260, W + 260, 1)).astype(np.float32)

    OUT_VIDEO.parent.mkdir(parents=True, exist_ok=True)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    cmd = [
        ffmpeg, "-y", "-loglevel", "error",
        "-f", "rawvideo", "-vcodec", "rawvideo",
        "-s", f"{W}x{H}", "-pix_fmt", "rgb24", "-r", str(FPS),
        "-i", "-",
        "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "25",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        "-profile:v", "high", "-level", "4.0",
        str(OUT_VIDEO),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    total = int(round(DURATION * FPS))

    def frame_for(t: float, idx: int) -> np.ndarray:
        current = SHOTS[-1]
        for shot in SHOTS:
            if shot[0] <= t < shot[1]:
                current = shot
                break
        start, end, box_a, box_b = current
        u = ease((t - start) / (end - start))
        box = lerp_box(box_a, box_b, u)
        frame = crop_frame(src, box, grain, overlay, idx)

        # Crossfade from previous shot for the first XFADE seconds.
        prev_idx = SHOTS.index(current) - 1
        if prev_idx >= 0 and t - start < XFADE:
            _, prev_end, p_a, p_b = SHOTS[prev_idx]
            p_box = lerp_box(p_a, p_b, 1.0)
            prev_frame = crop_frame(src, p_box, grain, overlay, idx + 5)
            f = ease((t - start) / XFADE)
            frame = (prev_frame.astype(np.float32) * (1 - f) + frame.astype(np.float32) * f).astype(np.uint8)
        return frame

    for i in range(total):
        t = i / FPS
        proc.stdin.write(frame_for(t, i).tobytes())
    proc.stdin.close()
    code = proc.wait()
    if code != 0:
        print("ffmpeg failed", file=sys.stderr)
        return code

    # Export a clean poster frame from the opening shot.
    poster = crop_frame(src, lerp_box(*SHOTS[0][2:], 0.35), grain, overlay, 0)
    Image.fromarray(poster).save(OUT_POSTER, quality=86, optimize=True, progressive=True)
    print(f"Wrote {OUT_VIDEO.relative_to(ROOT)} ({OUT_VIDEO.stat().st_size // 1024} KB)")
    print(f"Wrote {OUT_POSTER.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
