#!/usr/bin/env python3
"""Memoria のPWAアイコン / favicon を生成する。

デザイン: 深いエスプレッソの背景に、記憶の「波紋」を表す3重のリングと
琥珀色のコア。マスカブル用はセーフゾーン(中央80%)に収める。
"""
from __future__ import annotations

import os

import numpy as np
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), "..", "public")

TOP = (40, 32, 26)
BOTTOM = (14, 12, 10)
CREAM = (242, 233, 218)
AMBER = (216, 161, 92)


def gradient(size: int) -> Image.Image:
    t = np.linspace(0.0, 1.0, size).reshape(size, 1, 1)
    top = np.array(TOP, dtype=np.float32)[None, None, :]
    bottom = np.array(BOTTOM, dtype=np.float32)[None, None, :]
    arr = (top * (1 - t) + bottom * t).astype(np.uint8)
    arr = np.repeat(arr, size, axis=1)
    return Image.fromarray(arr, mode="RGB")


def rounded_mask(size: int, radius_ratio: float = 0.225) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(mask)
    r = int(size * radius_ratio)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=r, fill=255)
    return mask


def draw_mark(size: int, scale: float) -> Image.Image:
    """背景 + マークを描いた RGBA 画像を返す。"""
    ss = 4  # supersampling
    S = size * ss
    img = gradient(S).convert("RGBA")

    overlay = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)

    c = S / 2
    unit = S * scale  # マークの基準サイズ

    # 外側リング (右側に明確なギャップ = 記憶の更新を表す)
    def ring(radius: float, width: float, color, alpha: int, start=0, end=360):
        r = unit * radius
        box = [c - r, c - r, c + r, c + r]
        d.arc(box, start=start, end=end, fill=color + (alpha,), width=max(1, int(unit * width)))

    ring(0.345, 0.058, CREAM, 120, start=-48, end=312)
    ring(0.205, 0.052, CREAM, 245)

    # 琥珀のコア
    core = unit * 0.092
    d.ellipse([c - core, c - core, c + core, c + core], fill=AMBER + (255,))

    img = Image.alpha_composite(img, overlay)
    return img.resize((size, size), Image.LANCZOS)


def save_png(img: Image.Image, name: str) -> None:
    path = os.path.join(OUT, name)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, "PNG", optimize=True)
    print("wrote", os.path.relpath(path, os.path.join(OUT, "..")), img.size)


def main() -> None:
    os.makedirs(os.path.join(OUT, "icons"), exist_ok=True)

    # --- any (角丸) ---
    for size in (192, 512, 1024):
        base = draw_mark(size, 1.0)
        mask = rounded_mask(size)
        out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        out.paste(base, (0, 0), mask)
        save_png(out, f"icons/icon-{size}.png")

    # --- maskable (全面背景 + セーフゾーン) ---
    for size in (192, 512):
        base = draw_mark(size, 0.72)
        save_png(base, f"icons/maskable-{size}.png")

    # --- apple touch icon (角丸なし / 透過なし) ---
    apple = draw_mark(180, 0.96).convert("RGB")
    save_png(apple, "icons/apple-touch-icon.png")

    # --- favicon ---
    fav = draw_mark(256, 1.02).convert("RGBA")
    fav.resize((64, 64), Image.LANCZOS).save(os.path.join(OUT, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
    print("wrote public/favicon.ico")
    save_png(fav.resize((512, 512), Image.LANCZOS), "icons/favicon-512.png")

    # --- OG image (SNS共有 / 1200x630) ---
    og = Image.new("RGB", (1200, 630), (18, 15, 12))
    og.paste(draw_mark(420, 1.0).convert("RGB"), (90, 105))
    d = ImageDraw.Draw(og)
    d.text((570, 250), "Memoria", fill=(245, 239, 228))
    d.text((570, 320), "忘れないAI", fill=(216, 161, 92))
    d.text((573, 372), "話したことを、長期記憶へ。", fill=(168, 158, 146))
    og.save(os.path.join(OUT, "og.png"), "PNG", optimize=True)
    print("wrote public/og.png")


if __name__ == "__main__":
    main()
