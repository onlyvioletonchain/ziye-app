#!/usr/bin/env python3
"""Draw stylized square covers for stories that do not ship a WebP illustration."""
import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]


def save_cover(img, dest):
    dest.parent.mkdir(parents=True, exist_ok=True)
    img.save(dest, "WEBP", quality=86)
    thumb = img.resize((440, 440), Image.Resampling.LANCZOS)
    thumb_path = dest.parent / "thumbs" / dest.name
    thumb_path.parent.mkdir(parents=True, exist_ok=True)
    thumb.save(thumb_path, "WEBP", quality=78)


def shore():
    img = Image.new("RGB", (1080, 1080), "#8ec6d8")
    draw = ImageDraw.Draw(img)
    draw.rectangle((0, 0, 1080, 520), fill="#f3c98a")
    draw.ellipse((760, 80, 980, 300), fill="#f6e2a8")
    draw.polygon([(0, 500), (280, 430), (620, 540), (1080, 470), (1080, 1080), (0, 1080)], fill="#3f8eaa")
    draw.polygon([(0, 700), (360, 640), (760, 760), (1080, 680), (1080, 1080), (0, 1080)], fill="#2f7390")
    draw.ellipse((430, 620, 620, 760), fill="#d7efe4")
    draw.rectangle((500, 560, 545, 640), fill="#d7efe4")
    draw.polygon([(470, 560), (575, 560), (545, 520), (500, 520)], fill="#efe6c8")
    draw.ellipse((250, 820, 340, 900), fill="#f4d7c3")
    draw.polygon([(220, 900), (370, 900), (340, 1040), (250, 1040)], fill="#e36b8a")
    return img


def time_shop():
    img = Image.new("RGB", (1080, 1080), "#2a2438")
    draw = ImageDraw.Draw(img)
    draw.rectangle((80, 80, 1000, 1000), outline="#d7b07a", width=8)
    for cx, cy, r in ((300, 340, 150), (760, 300, 120), (540, 700, 190), (820, 760, 110)):
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), outline="#d7b07a", width=10)
        draw.ellipse((cx - 12, cy - 12, cx + 12, cy + 12), fill="#f6efe6")
        draw.line((cx, cy, cx, cy - r + 36), fill="#f6efe6", width=8)
        draw.line((cx, cy, cx + r - 48, cy + 20), fill="#e7c27a", width=8)
    return img


def suitcase():
    img = Image.new("RGB", (1080, 1080), "#f0c14a")
    draw = ImageDraw.Draw(img)
    draw.rectangle((0, 620, 1080, 1080), fill="#d9a441")
    draw.rectangle((0, 600, 1080, 640), fill="#3d5a80")
    draw.rounded_rectangle((340, 360, 760, 860), radius=36, fill="#f4efe6")
    draw.rounded_rectangle((470, 300, 630, 380), radius=18, outline="#3d5a80", width=14)
    draw.rectangle((360, 560, 740, 590), fill="#3d5a80")
    draw.ellipse((390, 820, 450, 880), fill="#2b2a28")
    draw.ellipse((650, 820, 710, 880), fill="#2b2a28")
    return img


def gallery():
    img = Image.new("RGB", (1080, 1080), "#efe6d6")
    draw = ImageDraw.Draw(img)
    draw.rectangle((0, 760, 1080, 1080), fill="#d9cbb8")
    frames = [(120, 160, 460, 560, "#c45c6a"), (560, 140, 960, 500, "#3f4c6b"), (300, 520, 780, 860, "#7a8f6a")]
    for x0, y0, x1, y1, color in frames:
        draw.rectangle((x0, y0, x1, y1), fill="#f7f1e6", outline="#2c2624", width=14)
        draw.rectangle((x0 + 36, y0 + 36, x1 - 36, y1 - 36), fill=color)
    draw.ellipse((500, 880, 580, 960), fill="#2c2624")
    draw.polygon([(470, 1080), (610, 1080), (580, 950), (500, 950)], fill="#3f4c6b")
    return img


SCENES = {
    "shore": shore,
    "time": time_shop,
    "suitcase": suitcase,
    "gallery": gallery,
}


def draw_cover(story_id, dest):
    scene = SCENES.get(story_id)
    img = scene() if scene else Image.new("RGB", (1080, 1080), "#2a2430")
    save_cover(img, dest)


def main():
    catalog = json.loads((ROOT / "public/library/catalog.json").read_text())
    covers = ROOT / "public/library/covers"
    made = 0
    for story in catalog["stories"]:
        dest = covers / f"{story['id']}.webp"
        if dest.exists() and story.get("coverSource") in ("kit", "screenshot"):
            thumb = covers / "thumbs" / dest.name
            img = Image.open(dest).convert("RGB")
            thumb.parent.mkdir(parents=True, exist_ok=True)
            img.resize((440, 440), Image.Resampling.LANCZOS).save(thumb, "WEBP", quality=78)
            continue
        if dest.exists() and not story.get("fallbackCover") and story.get("coverSource") != "fallback":
            continue
        draw_cover(story["id"], dest)
        made += 1
    print(f"fallback covers written: {made}")


if __name__ == "__main__":
    main()
