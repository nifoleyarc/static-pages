#!/usr/bin/env python3
"""Deploy-time anti-fingerprinting & uniquification engine for selfsteal templates.

Zero external dependencies (Python 3.8+ standard library only).
Every run produces unique:
  - Brand name, title, meta description, JSON-LD structured data, webmanifest, robots.txt
  - Designer-tuned color palette with subtle HSL micro-jitter
  - Renamed CSS custom properties across CSS, HTML, and JS
  - Randomized static asset directory & content-hashed CSS/JS/SVG filenames
  - Framework-style scoped DOM attributes (data-v-xxxxxx) & unique utility classes
  - Subtle realistic jitter on displayed storage/bandwidth metrics
  - Freshly rendered 32x32 PNG-in-ICO favicon.ico & mutated favicon.svg (unique SHA-256 & Shodan MurmurHash3)
"""

import argparse
import base64
import colorsys
import hashlib
import json
import os
import random
import re
import secrets
import shutil
import struct
import sys
import zlib
from datetime import datetime, timezone
from pathlib import Path


ASSET_DIRS = [
    "static",
    "dist",
    "_app",
    "bundles",
    "build",
    "res",
    "assets",
    "pkg",
    "static/v2",
    "_app/immutable",
]
CSS_STEMS = ["app", "main", "bundle", "theme", "style", "ui", "core"]
JS_STEMS = ["app", "bundle", "runtime", "client", "main", "vendor", "boot"]
ICON_STEMS = ["mark", "logo", "icon", "brand", "emblem", "badge"]
SCOPE_PREFIXES = ["data-v-", "data-s-", "data-c-", "data-m-", "data-r-"]


def hex_to_rgb(h: str):
    h = h.strip().lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def rgb_to_hex(r: int, g: int, b: int) -> str:
    return "#{:02X}{:02X}{:02X}".format(
        max(0, min(255, int(round(r)))),
        max(0, min(255, int(round(g)))),
        max(0, min(255, int(round(b)))),
    )


def jitter_hex(hex_color: str, rng: random.Random, h_delta: float = 0.016, l_delta: float = 0.025) -> str:
    r, g, b = hex_to_rgb(hex_color)
    h, l, s = colorsys.rgb_to_hls(r / 255.0, g / 255.0, b / 255.0)
    h = (h + rng.uniform(-h_delta, h_delta)) % 1.0
    l = max(0.05, min(0.96, l + rng.uniform(-l_delta, l_delta)))
    nr, ng, nb = colorsys.hls_to_rgb(h, l, s)
    return rgb_to_hex(nr * 255, ng * 255, nb * 255)


def mmh3_32(data: bytes, seed: int = 0) -> int:
    """Pure-Python MurmurHash3 32-bit signed (matches Shodan http.favicon.hash)."""
    c1 = 0xCC9E2D51
    c2 = 0x1B873593
    length = len(data)
    h1 = seed & 0xFFFFFFFF
    nblocks = length // 4

    for i in range(nblocks):
        k1 = struct.unpack_from("<I", data, i * 4)[0]
        k1 = (k1 * c1) & 0xFFFFFFFF
        k1 = ((k1 << 15) | (k1 >> 17)) & 0xFFFFFFFF
        k1 = (k1 * c2) & 0xFFFFFFFF
        h1 ^= k1
        h1 = ((h1 << 13) | (h1 >> 19)) & 0xFFFFFFFF
        h1 = (h1 * 5 + 0xE6546B64) & 0xFFFFFFFF

    tail_idx = nblocks * 4
    k1 = 0
    rem = length & 3
    if rem == 3:
        k1 ^= data[tail_idx + 2] << 16
    if rem >= 2:
        k1 ^= data[tail_idx + 1] << 8
    if rem >= 1:
        k1 ^= data[tail_idx]
        k1 = (k1 * c1) & 0xFFFFFFFF
        k1 = ((k1 << 15) | (k1 >> 17)) & 0xFFFFFFFF
        k1 = (k1 * c2) & 0xFFFFFFFF
        h1 ^= k1

    h1 ^= length
    h1 ^= h1 >> 16
    h1 = (h1 * 0x85EBCA6B) & 0xFFFFFFFF
    h1 ^= h1 >> 13
    h1 = (h1 * 0xC2B2AE35) & 0xFFFFFFFF
    h1 ^= h1 >> 16

    if h1 & 0x80000000:
        return h1 - 0x100000000
    return h1


def shodan_favicon_hash(ico_bytes: bytes) -> int:
    b64 = base64.encodebytes(ico_bytes)
    return mmh3_32(b64)


def render_png_32x32(bg_hex: str, fg_hex: str, shape: str, rng: random.Random) -> bytes:
    """Render a crisp 32x32 RGBA PNG with rounded corners + geometric glyph + subtle corner noise."""
    w = h = 32
    br, bg_c, bb = hex_to_rgb(bg_hex)
    fr, fg_c, fb = hex_to_rgb(fg_hex)
    pixels = bytearray(w * h * 4)

    def set_px(x: int, y: int, r: int, g: int, b: int, a: int = 255):
        if 0 <= x < w and 0 <= y < h:
            idx = (y * w + x) * 4
            pixels[idx] = max(0, min(255, r))
            pixels[idx + 1] = max(0, min(255, g))
            pixels[idx + 2] = max(0, min(255, b))
            pixels[idx + 3] = max(0, min(255, a))

    radius = 7
    for y in range(h):
        for x in range(w):
            dx = max(radius - x, 0, x - (w - 1 - radius))
            dy = max(radius - y, 0, y - (h - 1 - radius))
            if dx * dx + dy * dy <= radius * radius + 1:
                set_px(x, y, br, bg_c, bb, 255)
            else:
                set_px(x, y, 0, 0, 0, 0)

    def draw_rect(x0, y0, x1, y1, r=fr, g=fg_c, b=fb):
        for y in range(y0, y1):
            for x in range(x0, x1):
                set_px(x, y, r, g, b, 255)

    def draw_circle(cx, cy, rad, r=fr, g=fg_c, b=fb, ring=False):
        for y in range(h):
            for x in range(w):
                d2 = (x - cx) ** 2 + (y - cy) ** 2
                if ring:
                    if (rad - 2.3) ** 2 <= d2 <= (rad + 0.5) ** 2:
                        set_px(x, y, r, g, b, 255)
                else:
                    if d2 <= rad ** 2:
                        set_px(x, y, r, g, b, 255)

    if shape == "play":
        for y in range(9, 23):
            span = int(12 - abs(y - 16) * 1.65)
            draw_rect(11, y, 11 + max(1, span), y + 1)
    elif shape == "bars":
        draw_rect(7, 15, 10, 24)
        draw_rect(12, 9, 15, 24)
        draw_rect(17, 12, 20, 24)
        draw_rect(22, 7, 25, 24)
    elif shape == "grid":
        draw_rect(7, 7, 14, 14)
        draw_rect(18, 7, 25, 14)
        draw_rect(7, 18, 14, 25)
        draw_rect(18, 18, 25, 25)
    elif shape == "blocks":
        draw_rect(7, 17, 15, 24)
        draw_rect(17, 17, 25, 24)
        draw_rect(12, 8, 20, 15)
    elif shape in ("globe", "lens", "aperture"):
        draw_circle(16, 16, 9, ring=True)
        draw_circle(16, 16, 3.3, ring=False)
    elif shape == "wave":
        for x in range(6, 26):
            y = int(16 + 6 * (1 if (x // 4) % 2 == 0 else -1) * (0.5 + 0.5 * ((x % 4) / 3.0)))
            draw_rect(x, y - 1, x + 2, y + 2)
    elif shape == "mic":
        draw_rect(12, 7, 20, 18)
        draw_rect(15, 18, 17, 24)
        draw_rect(11, 23, 21, 25)
    elif shape == "nodes":
        draw_circle(10, 11, 3.2)
        draw_circle(22, 11, 3.2)
        draw_circle(16, 22, 3.6)
    elif shape in ("stack", "cylinder"):
        draw_rect(8, 8, 24, 12)
        draw_rect(8, 14, 24, 18)
        draw_rect(8, 20, 24, 24)
    else:  # cube / hex / cam
        draw_rect(8, 9, 24, 23)
        draw_rect(12, 13, 20, 19, br, bg_c, bb)

    # Subtle 1-2 LSB micro-variation in interior background pixels so every deploy has a unique hash
    for _ in range(6):
        px = rng.randint(5, 26)
        py = rng.randint(5, 26)
        idx = (py * w + px) * 4
        if pixels[idx + 3] == 255:
            pixels[idx] = max(0, min(255, pixels[idx] ^ rng.choice([1, 2])))
            pixels[idx + 2] = max(0, min(255, pixels[idx + 2] ^ rng.choice([1, 2])))

    raw = bytearray()
    for y in range(h):
        raw.append(0)
        row_start = y * w * 4
        raw.extend(pixels[row_start : row_start + w * 4])

    def png_chunk(ctype: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(ctype + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + ctype + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), 9)
    return b"\x89PNG\r\n\x1a\n" + png_chunk(b"IHDR", ihdr) + png_chunk(b"IDAT", idat) + png_chunk(b"IEND", b"")


def build_ico_from_png(png_bytes: bytes) -> bytes:
    header = struct.pack("<HHH", 0, 1, 1)
    entry = struct.pack("<BBBBHHII", 32, 32, 0, 0, 1, 32, len(png_bytes), 22)
    return header + entry + png_bytes


def mutate_svg(svg_text: str, brand: str, build_id: str, old_fg: str, new_fg: str, rng: random.Random) -> str:
    out = svg_text
    if old_fg and new_fg and old_fg.lower() != new_fg.lower():
        out = re.sub(re.escape(old_fg), new_fg, out, flags=re.IGNORECASE)
    dx = round(rng.uniform(-0.08, 0.08), 3)
    dy = round(rng.uniform(-0.08, 0.08), 3)
    meta = f"<title>{brand}</title><desc>rev-{build_id}</desc>"
    out = re.sub(
        r"(<svg\b[^>]*>)",
        lambda m: f'{m.group(1)}\n  {meta}\n  <g transform="translate({dx},{dy})">',
        out,
        count=1,
    )
    out = re.sub(r"</svg>\s*$", "  </g>\n</svg>\n", out)
    return out


def extract_root_vars(css_text: str):
    m = re.search(r":root\s*\{([^}]*)\}", css_text, flags=re.DOTALL)
    if not m:
        return []
    return list(dict.fromkeys(re.findall(r"(--[a-zA-Z0-9_-]+)\s*:", m.group(1))))


def replace_css_var_values(css_text: str, palette: dict) -> str:
    def repl_root(match):
        block = match.group(1)
        for var_name, hex_val in palette.items():
            if not var_name.startswith("--"):
                continue
            block = re.sub(
                rf"({re.escape(var_name)}\s*:\s*)#[0-9a-fA-F]{{3,8}}",
                rf"\g<1>{hex_val}",
                block,
            )
        return ":root {" + block + "}"

    return re.sub(r":root\s*\{([^}]*)\}", repl_root, css_text, count=1, flags=re.DOTALL)


def rename_css_vars(text: str, mapping: dict) -> str:
    if not mapping:
        return text
    # Sort longest first to avoid prefix collisions (--accent-hi before --accent)
    keys = sorted(mapping.keys(), key=len, reverse=True)
    pattern = re.compile(r"(?<![a-zA-Z0-9_-])(" + "|".join(re.escape(k) for k in keys) + r")(?![a-zA-Z0-9_-])")
    return pattern.sub(lambda m: mapping[m.group(1)], text)


def jitter_html_metrics(html_text: str, rng: random.Random) -> str:
    """Subtly vary visible GB/TB/Mbps numbers in text nodes (never inside tags/scripts/styles)."""
    parts = re.split(r"(<script\b[^>]*>.*?</script>|<style\b[^>]*>.*?</style>|<[^>]+>)", html_text, flags=re.DOTALL | re.IGNORECASE)

    def jitter_num(m):
        val = float(m.group(1))
        unit = m.group(2)
        if val <= 1.2:
            return m.group(0)
        factor = rng.uniform(0.91, 1.12)
        nv = val * factor
        if "." in m.group(1):
            dec = len(m.group(1).split(".")[1])
            return f"{nv:.{dec}f} {unit}"
        return f"{int(round(nv))} {unit}"

    metric_re = re.compile(r"\b(\d+(?:\.\d+)?)\s+(GB|TB|MB|Mbps|Gbps)\b")
    for i in range(0, len(parts), 2):
        parts[i] = metric_re.sub(jitter_num, parts[i])
    return "".join(parts)


def mutate_dom_structure(html_text: str, scope_attr: str, util_cls: str, rng: random.Random) -> str:
    """Add Vue/Svelte-style scoped attributes & unique utility class safely without touching JS selectors."""
    target_tags = {"header", "main", "section", "aside", "article", "div", "nav", "footer", "form"}

    def repl_tag(m):
        full = m.group(0)
        tag = m.group(1).lower()
        attrs = m.group(2)
        if tag not in target_tags:
            return full
        out_attrs = attrs
        if rng.random() < 0.78 and scope_attr not in out_attrs:
            out_attrs = f" {scope_attr}" + out_attrs
        if rng.random() < 0.45 and 'class="' in out_attrs:
            out_attrs = re.sub(r'class="([^"]*)"', rf'class="\1 {util_cls}"', out_attrs, count=1)
        return f"<{m.group(1)}{out_attrs}>"

    # Protect <script> and <style> blocks while transforming HTML tags
    blocks = re.split(r"(<script\b[^>]*>.*?</script>|<style\b[^>]*>.*?</style>|<svg\b[^>]*>.*?</svg>)", html_text, flags=re.DOTALL | re.IGNORECASE)
    tag_re = re.compile(r"<([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>")
    for i in range(0, len(blocks), 2):
        blocks[i] = tag_re.sub(repl_tag, blocks[i])
    return "".join(blocks)


def normalize_lang(lang: str) -> str:
    code = (lang or "en").strip().lower()
    if code in ("sv", "se", "sv_se", "sv-se"):
        return "se"
    if code in ("en", "de", "fi", "nl"):
        return code
    return "en"


def load_i18n() -> dict:
    p = Path(__file__).resolve().parent / "i18n.json"
    if p.exists():
        return json.loads(p.read_text(encoding="utf-8"))
    return {"locales": {}, "templates": {}, "phrases": {}}


def localize_html(html_text: str, lang: str, html_lang: str, i18n: dict) -> str:
    html_text = re.sub(r'<html\s+lang="[^"]*"', f'<html lang="{html_lang}"', html_text, count=1)
    phrases = i18n.get("phrases", {}).get(lang)
    if not phrases:
        return html_text

    # Single-pass longest-first regex with word boundaries to prevent partial-word corruption
    keys = sorted(phrases.keys(), key=len, reverse=True)
    parts_re = []
    for k in keys:
        esc = re.escape(k)
        prefix = r"(?<![A-Za-z0-9_])" if k[0].isalnum() else ""
        suffix = r"(?![A-Za-z0-9_])" if k[-1].isalnum() else ""
        parts_re.append(f"{prefix}{esc}{suffix}")
    phrase_re = re.compile("|".join(parts_re))

    def translate_text(s: str) -> str:
        return phrase_re.sub(lambda m: phrases[m.group(0)], s)

    # Translate text nodes outside <script>, <style>, <svg>, and safe UI attributes inside tags
    blocks = re.split(
        r"(<script\b[^>]*>.*?</script>|<style\b[^>]*>.*?</style>|<svg\b[^>]*>.*?</svg>|<[^>]+>)",
        html_text,
        flags=re.DOTALL | re.IGNORECASE,
    )
    attr_re = re.compile(r'((?:placeholder|aria-label|data-label)=")([^"]*)(")')
    for i, blk in enumerate(blocks):
        if i % 2 == 0:
            if blk.strip():
                blocks[i] = translate_text(blk)
        elif blk.startswith("<") and not re.match(r"^<(script|style|svg)\b", blk, flags=re.IGNORECASE):
            blocks[i] = attr_re.sub(lambda m: m.group(1) + translate_text(m.group(2)) + m.group(3), blk)

    return "".join(blocks)


def inject_head_metadata(
    html_text: str,
    brand: str,
    title: str,
    desc: str,
    category: str,
    accent_hex: str,
    domain: str,
    manifest_name: str,
    build_ver: str,
    html_lang: str = "en",
    og_locale: str = "en_US",
) -> str:
    html_text = re.sub(r"<title>.*?</title>", lambda _: f"<title>{title}</title>", html_text, count=1, flags=re.DOTALL)
    html_text = re.sub(
        r'<meta\s+name="description"\s+content="[^"]*">',
        lambda _: f'<meta name="description" content="{desc}">',
        html_text,
        count=1,
    )

    ld = {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        "name": brand,
        "inLanguage": html_lang,
        "applicationCategory": category,
        "operatingSystem": "Web",
        "softwareVersion": build_ver,
        "description": desc,
    }
    if domain:
        ld["url"] = f"https://{domain}/"

    extra_lines = [
        f'  <meta name="theme-color" content="{accent_hex}">',
        f'  <meta name="application-name" content="{brand}">',
        f'  <meta property="og:type" content="website">',
        f'  <meta property="og:locale" content="{og_locale}">',
        f'  <meta property="og:title" content="{title}">',
        f'  <meta property="og:description" content="{desc}">',
        f'  <link rel="manifest" href="{manifest_name}">',
    ]
    if domain:
        extra_lines.append(f'  <link rel="canonical" href="https://{domain}/">')
    extra_lines.append(f'  <script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>')
    extra_block = "\n".join(extra_lines) + "\n</head>"
    return html_text.replace("</head>", extra_block, 1)


def vary_css_formatting(css_text: str, util_cls: str, build_id: str, rng: random.Random) -> str:
    style_mode = rng.choice(["standard", "compact", "airy"])
    out = css_text
    if style_mode == "compact":
        out = re.sub(r"\n{2,}", "\n", out)
    elif style_mode == "airy":
        out = out.replace("}\n.", "}\n\n.")
    tail = (
        f"\n/* build:{build_id} */\n"
        f".{util_cls} {{ --_u: {rng.randint(1, 99)}; }}\n"
    )
    return out + tail


def uniquify_template(
    template_dir: Path,
    out_dir: Path,
    domain: str = "",
    seed_hex: str = "",
    keep_brand: str = "",
    keep_palette_idx: int = -1,
    lang: str = "en",
) -> dict:
    if not seed_hex:
        seed_hex = secrets.token_hex(16)
    rng = random.Random(seed_hex)
    build_id = hashlib.sha256(seed_hex.encode()).hexdigest()[:10]
    build_ver = f"{rng.randint(2, 5)}.{rng.randint(1, 18)}.{rng.randint(0, 29)}"

    lang_code = normalize_lang(lang)
    i18n = load_i18n()
    loc_info = i18n.get("locales", {}).get(lang_code, {"html_lang": "en", "og_locale": "en_US", "label": "English"})
    html_lang = loc_info["html_lang"]
    og_locale = loc_info["og_locale"]

    manifest_path = template_dir / "template.json"
    if manifest_path.exists():
        meta = json.loads(manifest_path.read_text(encoding="utf-8"))
    else:
        meta = {
            "id": template_dir.name,
            "category": "WebApplication",
            "base_brand": template_dir.name,
            "brand_variants": [template_dir.name],
            "title_templates": ["{brand}"],
            "description_templates": ["Cloud media workspace."],
            "palettes": [{"--accent": "#2563EB", "icon_bg": "#0F172A", "icon_fg": "#2563EB"}],
            "favicon_shape": "cube",
        }

    base_brand = meta.get("base_brand", "")
    brand = keep_brand if keep_brand else rng.choice(meta.get("brand_variants") or [base_brand])
    tpl_i18n = i18n.get("templates", {}).get(template_dir.name, {}).get(lang_code, {})
    title_pool = tpl_i18n.get("titles") or meta.get("title_templates") or ["{brand}"]
    desc_pool = tpl_i18n.get("descriptions") or meta.get("description_templates") or [""]
    title = rng.choice(title_pool).format(brand=brand)
    desc = rng.choice(desc_pool)
    category = meta.get("category", "WebApplication")

    palettes_list = meta.get("palettes") or [{"icon_bg": "#0F172A", "icon_fg": "#3B82F6"}]
    if 0 <= keep_palette_idx < len(palettes_list):
        palette_idx = keep_palette_idx
        h_jit, l_jit = 0.008, 0.012
    else:
        palette_idx = rng.randrange(len(palettes_list))
        h_jit, l_jit = 0.016, 0.025

    raw_palette = dict(palettes_list[palette_idx])
    mutated_palette = {}
    for k, v in raw_palette.items():
        if isinstance(v, str) and v.startswith("#"):
            mutated_palette[k] = jitter_hex(v, rng, h_delta=h_jit, l_delta=l_jit)
        else:
            mutated_palette[k] = v

    icon_bg = mutated_palette.get("icon_bg", "#0F172A")
    icon_fg = mutated_palette.get("icon_fg", "#3B82F6")
    accent_hex = (
        mutated_palette.get("--accent")
        or mutated_palette.get("--teal")
        or mutated_palette.get("--rose")
        or icon_fg
    )

    # Read original files
    html_text = (template_dir / "index.html").read_text(encoding="utf-8")
    css_text = (template_dir / "assets" / "style.css").read_text(encoding="utf-8")
    js_text = (template_dir / "assets" / "app.js").read_text(encoding="utf-8")
    svg_text = (template_dir / "assets" / "favicon.svg").read_text(encoding="utf-8")

    # 1. Brand replacement
    if base_brand and brand and base_brand != brand:
        html_text = html_text.replace(base_brand, brand)
        js_text = js_text.replace(base_brand, brand)

    # 2. Palette mutation on :root
    css_text = replace_css_var_values(css_text, mutated_palette)

    # 3. Rename all CSS custom properties across CSS, HTML, and JS
    css_vars = extract_root_vars(css_text)
    var_pfx = "--" + "".join(rng.choices("abcdefghjkmnpqrstuvwxyz", k=2)) + rng.choice("23456789") + "_"
    var_map = {}
    for idx, vname in enumerate(css_vars):
        var_map[vname] = f"{var_pfx}{idx:x}{rng.choice('abcdefghkmnp')}"
    css_text = rename_css_vars(css_text, var_map)
    html_text = rename_css_vars(html_text, var_map)
    js_text = rename_css_vars(js_text, var_map)

    # 4. Randomized asset paths & hashed filenames
    asset_dir = rng.choice(ASSET_DIRS)
    css_file = f"{rng.choice(CSS_STEMS)}.{secrets.token_hex(4)}.css"
    js_file = f"{rng.choice(JS_STEMS)}.{secrets.token_hex(4)}.js"
    svg_file = f"{rng.choice(ICON_STEMS)}.{secrets.token_hex(4)}.svg"
    manifest_file = f"manifest.{secrets.token_hex(3)}.webmanifest"

    css_rel = f"{asset_dir}/{css_file}"
    js_rel = f"{asset_dir}/{js_file}"
    svg_rel = f"{asset_dir}/{svg_file}"

    html_text = html_text.replace("assets/style.css", css_rel)
    html_text = html_text.replace("assets/app.js", js_rel)
    html_text = html_text.replace("assets/favicon.svg", svg_rel)
    js_text = js_text.replace("assets/favicon.svg", svg_rel)

    # 5. Localization + DOM mutation + metric jitter + rich metadata
    if lang_code != "en":
        html_text = localize_html(html_text, lang_code, html_lang, i18n)
    scope_attr = rng.choice(SCOPE_PREFIXES) + secrets.token_hex(3)
    util_cls = f"u_{secrets.token_hex(3)}"
    html_text = jitter_html_metrics(html_text, rng)
    html_text = mutate_dom_structure(html_text, scope_attr, util_cls, rng)
    html_text = inject_head_metadata(
        html_text,
        brand,
        title,
        desc,
        category,
        accent_hex,
        domain,
        manifest_file,
        build_ver,
        html_lang=html_lang,
        og_locale=og_locale,
    )
    if rng.random() < 0.5:
        html_text = html_text + f"\n<!-- build:{build_id} -->\n"

    # 6. CSS & JS unique build fingerprint
    css_text = vary_css_formatting(css_text, util_cls, build_id, rng)
    js_header = f"/* {brand} v{build_ver} ({build_id}) */\nconst __APP_REV__ = {json.dumps({'v': build_ver, 'r': build_id})};\n"
    js_text = js_header + js_text

    # 7. Mutate SVG + regenerate fresh binary 32x32 favicon.ico
    orig_fg = raw_palette.get("icon_fg", "")
    svg_text = mutate_svg(svg_text, brand, build_id, orig_fg, icon_fg, rng)
    png_bytes = render_png_32x32(icon_bg, icon_fg, meta.get("favicon_shape", "cube"), rng)
    ico_bytes = build_ico_from_png(png_bytes)

    # 8. Build manifest.webmanifest, robots.txt, sitemap.xml
    web_manifest = {
        "name": brand,
        "short_name": brand.split()[0],
        "start_url": "/",
        "display": "standalone",
        "background_color": icon_bg,
        "theme_color": accent_hex,
        "icons": [
            {"src": f"/{svg_rel}", "sizes": "any", "type": "image/svg+xml"},
            {"src": "/favicon.ico", "sizes": "32x32", "type": "image/x-icon"},
        ],
    }

    disallow_pool = ["/api/", "/internal/", "/blobs/", "/chunks/", "/exports/", "/tmp/", "/_metrics/"]
    rng.shuffle(disallow_pool)
    robots_lines = ["User-agent: *"] + [f"Disallow: {p}" for p in disallow_pool[: rng.randint(2, 4)]]
    if domain:
        robots_lines.append(f"Sitemap: https://{domain}/sitemap.xml")
    robots_text = "\n".join(robots_lines) + "\n"

    # Write to staging out_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    asset_out = out_dir / Path(asset_dir)
    asset_out.mkdir(parents=True, exist_ok=True)

    (out_dir / "index.html").write_text(html_text, encoding="utf-8")
    (asset_out / css_file).write_text(css_text, encoding="utf-8")
    (asset_out / js_file).write_text(js_text, encoding="utf-8")
    (asset_out / svg_file).write_text(svg_text, encoding="utf-8")
    (out_dir / "favicon.ico").write_bytes(ico_bytes)
    (out_dir / manifest_file).write_text(json.dumps(web_manifest, indent=2) + "\n", encoding="utf-8")
    (out_dir / "robots.txt").write_text(robots_text, encoding="utf-8")

    if domain:
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        sitemap = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
            f"  <url><loc>https://{domain}/</loc><lastmod>{today}</lastmod><priority>1.0</priority></url>\n"
            "</urlset>\n"
        )
        (out_dir / "sitemap.xml").write_text(sitemap, encoding="utf-8")

    return {
        "template": template_dir.name,
        "brand": brand,
        "lang": f"{lang_code.upper()} ({og_locale})",
        "palette_idx": palette_idx,
        "domain": domain or "(auto)",
        "asset_dir": asset_dir,
        "css_path": css_rel,
        "js_path": js_rel,
        "svg_path": svg_rel,
        "scope_attr": scope_attr,
        "accent": accent_hex,
        "index_sha256": hashlib.sha256(html_text.encode("utf-8")).hexdigest()[:16],
        "css_sha256": hashlib.sha256(css_text.encode("utf-8")).hexdigest()[:16],
        "favicon_sha256": hashlib.sha256(ico_bytes).hexdigest()[:16],
        "favicon_mmh3": shodan_favicon_hash(ico_bytes),
        "build_id": build_id,
    }


def list_templates(templates_dir: Path):
    return sorted([p for p in templates_dir.iterdir() if p.is_dir() and (p / "index.html").exists()])


def main():
    parser = argparse.ArgumentParser(description="Uniquify a selfsteal web template for anti-fingerprinting.")
    parser.add_argument("--templates-dir", required=True, help="Directory containing template folders")
    parser.add_argument("--out", help="Destination staging directory")
    parser.add_argument("--template", default="random", help="Template folder name or 'random'")
    parser.add_argument("--domain", default="", help="Server domain for canonical/sitemap metadata")
    parser.add_argument("--seed", default="", help="Optional hex seed")
    parser.add_argument("--keep-brand", default="", help="Pin brand name while rotating all hashes and build IDs")
    parser.add_argument("--keep-palette-idx", type=int, default=-1, help="Pin base palette index with subtle HSL jitter")
    parser.add_argument("--lang", default="en", help="UI language: en, de, se (sv), fi, nl")
    parser.add_argument("--list", action="store_true", help="List available templates and exit")
    parser.add_argument("--json", action="store_true", help="Print JSON summary")
    args = parser.parse_args()

    tdir = Path(args.templates_dir)
    if not tdir.is_dir():
        print(f"Error: templates directory not found: {tdir}", file=sys.stderr)
        sys.exit(1)

    available = list_templates(tdir)
    if not available:
        print(f"Error: no templates found in {tdir}", file=sys.stderr)
        sys.exit(1)

    if args.list:
        for p in available:
            print(p.name)
        return

    if not args.out:
        print("Error: --out is required unless --list is used", file=sys.stderr)
        sys.exit(1)

    if args.template == "random":
        chosen = secrets.choice(available)
    else:
        matches = [p for p in available if p.name == args.template or p.name.startswith(args.template)]
        if not matches:
            print(f"Error: template '{args.template}' not found. Available: {[p.name for p in available]}", file=sys.stderr)
            sys.exit(1)
        chosen = matches[0]

    out_path = Path(args.out)
    if out_path.exists():
        shutil.rmtree(out_path)

    result = uniquify_template(
        chosen,
        out_path,
        domain=args.domain.strip(),
        seed_hex=args.seed.strip(),
        keep_brand=args.keep_brand.strip(),
        keep_palette_idx=args.keep_palette_idx,
        lang=args.lang.strip(),
    )
    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        for k, v in result.items():
            print(f"{k}={v}")


if __name__ == "__main__":
    main()
