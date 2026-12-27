"""Generate photorealistic key art for the Illicit Roleplay site with local ComfyUI (Z-Image Turbo).

Usage:
    python scripts/comfy_generate.py [--host http://127.0.0.1:8189] [--only civilian|gang|leo]

Requires ComfyUI running locally with the Z-Image Turbo model files:
    diffusion_models/z_image_turbo_int8_convrot.safetensors
    text_encoders/qwen_3_4b_fp8_mixed.safetensors
    vae/ae.safetensors
"""

from __future__ import annotations

import argparse
import io
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
IMG_DIR = ROOT / "assets" / "img"

NEGATIVE = (
    "cartoon, illustration, vector art, anime, painting, drawing, 3d render, cgi, "
    "low quality, blurry, oversaturated, text, watermark, signature, logo, username, "
    "deformed, extra wheels, bad proportions"
)

STYLE_SUFFIX = (
    " Shot on 35mm Kodak Vision3 500T film, anamorphic lens, shallow depth of field, "
    "cinematic neo-noir color grade, warm ember and crimson highlights against deep "
    "purple-black shadows, fine film grain, photorealistic, hyper detailed, no text, no watermark."
)

JOBS = [
    {
        "name": "hero",
        "out": "hero-photoreal.jpg",
        "seed": 7264100,
        "width": 1344,
        "height": 768,
        "out_size": (1920, 1080),
        "prompt": (
            "Photorealistic cinematic film still: low-angle front three-quarter view of a black 1969 "
            "fastback muscle car parked on an empty palm-lined Los Angeles boulevard at golden hour, "
            "a huge amber-orange sun sinking behind a hazy downtown skyline and distant hills, chrome "
            "trim glinting, street lamps and power lines, long shadows across cracked asphalt, heat "
            "haze, palm fronds silhouetted against a violet and crimson sky, epic 1990s crime-saga "
            "movie poster composition, no people."
        ),
        "negative": NEGATIVE,
        "staging": "staging/hero-photoreal-raw",
    },
    {
        "name": "civilian",
        "out": "art-civilian.jpg",
        "seed": 7264101,
        "width": 1344,
        "height": 1008,
        "out_size": (1200, 900),
        "prompt": (
            "Photorealistic cinematic film still: rear three-quarter view of a black 1969 fastback "
            "muscle car cruising down a sun-drenched palm-lined Los Angeles boulevard at golden hour, "
            "huge amber-orange sun low behind a downtown skyline, tall palms lining the street, chrome "
            "wheels, warm evening haze, street lamps and shop signs glowing, reflections on smooth "
            "asphalt, aspirational west-coast city life, no people."
        ),
        "negative": NEGATIVE,
        "staging": "staging/art-civilian-raw",
    },
    {
        "name": "gang",
        "out": "art-gang.jpg",
        "seed": 7264102,
        "width": 1344,
        "height": 1008,
        "out_size": (1200, 900),
        "prompt": (
            "Photorealistic cinematic film still: night in a gritty industrial warehouse district, "
            "two silhouetted men in dark jackets seen from behind standing beside a matte-black 1960s "
            "muscle car, single overhead sodium work lamp pouring a warm amber pool of light, deep "
            "crimson neon reflection on wet concrete floor, drifting smoke and dust, stacked tires, "
            "chain-link fence and brick walls swallowed by shadow, crime-saga heist atmosphere, no "
            "visible faces."
        ),
        "negative": NEGATIVE,
        "staging": "staging/art-gang-raw",
    },
    {
        "name": "leo",
        "out": "art-leo.jpg",
        "seed": 7264103,
        "width": 1344,
        "height": 1008,
        "out_size": (1200, 900),
        "prompt": (
            "Photorealistic cinematic film still: unbranded modern American police cruiser sedan "
            "with red and blue emergency lights blazing on a rain-soaked Los Angeles street at night, "
            "crimson and sapphire light streaking across wet asphalt, tall palm silhouettes and "
            "downtown skyscrapers dissolving into bokeh, light rain in the air, steam rising from a "
            "manhole, dramatic pursuit atmosphere, no readable lettering or badges on the car, no "
            "people."
        ),
        "negative": NEGATIVE,
        "staging": "staging/art-leo-raw",
    },
]


def http_json(url: str, payload: dict | None = None, timeout: int = 30) -> dict:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"} if data is not None else {},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def http_bytes(url: str, timeout: int = 120) -> bytes:
    with urllib.request.urlopen(url, timeout=timeout) as resp:
        return resp.read()


def build_workflow(job: dict) -> dict:
    return {
        "1": {
            "class_type": "UNETLoader",
            "inputs": {
                "unet_name": "z_image_turbo_int8_convrot.safetensors",
                "weight_dtype": "default",
            },
        },
        "2": {
            "class_type": "CLIPLoader",
            "inputs": {
                "clip_name": "qwen_3_4b_fp8_mixed.safetensors",
                "type": "lumina2",
                "device": "default",
            },
        },
        "3": {
            "class_type": "VAELoader",
            "inputs": {"vae_name": "ae.safetensors"},
        },
        "4": {
            "class_type": "CLIPTextEncode",
            "inputs": {"text": job["prompt"] + STYLE_SUFFIX, "clip": ["2", 0]},
        },
        "5": {
            "class_type": "CLIPTextEncode",
            "inputs": {"text": job.get("negative", NEGATIVE), "clip": ["2", 0]},
        },
        "6": {
            "class_type": "ConditioningZeroOut",
            "inputs": {"conditioning": ["5", 0]},
        },
        "7": {
            "class_type": "EmptyLatentImage",
            "inputs": {
                "width": job.get("width", 1024),
                "height": job.get("height", 768),
                "batch_size": 1,
            },
        },
        "8": {
            "class_type": "ModelSamplingAuraFlow",
            "inputs": {"model": ["1", 0], "shift": 3.0},
        },
        "9": {
            "class_type": "KSampler",
            "inputs": {
                "seed": job.get("seed", 7264101),
                "steps": 8,
                "cfg": 1.0,
                "sampler_name": "euler",
                "scheduler": "simple",
                "denoise": 1.0,
                "model": ["8", 0],
                "positive": ["4", 0],
                "negative": ["6", 0],
                "latent_image": ["7", 0],
            },
        },
        "10": {
            "class_type": "VAEDecode",
            "inputs": {"samples": ["9", 0], "vae": ["3", 0]},
        },
        "11": {
            "class_type": "SaveImage",
            "inputs": {
                "filename_prefix": job.get("staging", f"staging/art-{job['name']}-raw"),
                "images": ["10", 0],
            },
        },
    }


def queue_prompt(base: str, workflow: dict) -> str:
    result = http_json(f"{base}/prompt", {"prompt": workflow, "client_id": "illicitrp-site-gen"})
    if "prompt_id" not in result:
        raise RuntimeError(f"Queue rejected: {result}")
    return result["prompt_id"]


def wait_for_result(base: str, prompt_id: str, timeout_s: int = 900) -> dict:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        history = http_json(f"{base}/history/{prompt_id}")
        if prompt_id in history:
            entry = history[prompt_id]
            status = entry.get("status", {})
            if status.get("status_str") == "error":
                raise RuntimeError(f"ComfyUI error: {json.dumps(status)[:1200]}")
            if entry.get("outputs"):
                return entry
        time.sleep(2)
    raise TimeoutError(f"Timed out waiting for prompt {prompt_id}")


def download_output(base: str, entry: dict) -> Image.Image:
    outputs = entry.get("outputs", {})
    for node_out in outputs.values():
        for img in node_out.get("images", []):
            if img.get("type") == "temp":
                continue
            params = urllib.parse.urlencode(
                {"filename": img["filename"], "subfolder": img.get("subfolder", ""), "type": img.get("type", "output")}
            )
            raw = http_bytes(f"{base}/view?{params}")
            return Image.open(io.BytesIO(raw)).convert("RGB")
    raise RuntimeError("No image found in ComfyUI output")


def save_optimized(image: Image.Image, dest: Path, size: tuple[int, int] = (1200, 900)) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if image.size != size:
        image = image.resize(size, Image.Resampling.LANCZOS)
    if dest.suffix.lower() in (".jpg", ".jpeg"):
        image.save(dest, "JPEG", quality=86, optimize=True, progressive=True)
    else:
        image.save(dest, "PNG", optimize=True)


def run_job(base: str, job: dict) -> None:
    workflow = build_workflow(job)
    prompt_id = queue_prompt(base, workflow)
    print(f"[{job['name']}] queued {prompt_id}", flush=True)
    started = time.time()
    entry = wait_for_result(base, prompt_id)
    image = download_output(base, entry)
    dest = IMG_DIR / job["out"]
    save_optimized(image, dest, job.get("out_size", (1200, 900)))
    print(f"[{job['name']}] saved {dest} ({dest.stat().st_size // 1024} KB) in {time.time() - started:.1f}s", flush=True)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="http://127.0.0.1:8189")
    parser.add_argument("--only", action="append", choices=[j["name"] for j in JOBS])
    args = parser.parse_args()
    base = args.host.rstrip("/")

    try:
        stats = http_json(f"{base}/system_stats", timeout=10)
    except (urllib.error.URLError, OSError) as exc:
        print(f"ComfyUI is not reachable at {base}: {exc}", file=sys.stderr)
        return 1
    print(f"ComfyUI {stats.get('system', {}).get('comfyui_version')} ready at {base}", flush=True)

    selected = [j for j in JOBS if not args.only or j["name"] in args.only]
    failed = 0
    for job in selected:
        try:
            run_job(base, job)
        except Exception as exc:  # noqa: BLE001 - report per job and continue batch
            failed += 1
            print(f"[{job['name']}] FAILED: {exc}", file=sys.stderr, flush=True)
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
