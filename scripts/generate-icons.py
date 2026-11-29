from io import BytesIO
from pathlib import Path

import cairosvg
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SVG = ROOT / "public" / "icons" / "munqidh-icon.svg"
OUT = ROOT / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)


def render_svg(size: int) -> Image.Image:
    png = cairosvg.svg2png(url=str(SVG), output_width=size, output_height=size)
    return Image.open(BytesIO(png)).convert("RGBA")


def save_png(image: Image.Image, name: str) -> None:
    image.save(OUT / name, format="PNG", optimize=True, compress_level=9)


# Browser favicon, Apple Home Screen icon, and standard PWA icon sizes.
for size, filename in [
    (32, "favicon-32.png"),
    (180, "apple-touch-icon.png"),
    (192, "icon-192.png"),
    (512, "icon-512.png"),
]:
    save_png(render_svg(size), filename)

# Maskable icons keep the artwork inside the central safe area.
maskable = Image.new("RGBA", (512, 512), (6, 22, 58, 255))
artwork = render_svg(384)
maskable.alpha_composite(artwork, ((512 - 384) // 2, (512 - 384) // 2))
save_png(maskable, "icon-512-maskable.png")

print("Generated Munqidh icons:")
for filename in [
    "favicon-32.png",
    "apple-touch-icon.png",
    "icon-192.png",
    "icon-512.png",
    "icon-512-maskable.png",
]:
    path = OUT / filename
    print(f"- {path.relative_to(ROOT)} ({path.stat().st_size} bytes)")
