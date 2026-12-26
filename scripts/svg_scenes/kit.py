"""Shared minimalist editorial flat-illustration primitives matching toeic-001..012 palette."""

from __future__ import annotations

import html

# Exact palette harmonizing with the 12 curated Finance illustrations
BG = "#F8F8F7"
INK = "#1A1A1A"
WHITE = "#FFFFFF"
PAPER = "#FDFCFA"
SHADOW = "#E8E8E3"
GRAY_LIGHT = "#EAEAE6"
GRAY_MID = "#CBD5E1"
SLATE = "#64748B"
SLATE_DARK = "#334155"
SAGE = "#2E7D5B"
SAGE_LIGHT = "#6EA88E"
SAGE_PALE = "#D9EDE4"
GOLD = "#C99A3B"
GOLD_LIGHT = "#E7C873"
GOLD_PALE = "#F7ECCB"
CORAL = "#C24D3A"
CORAL_LIGHT = "#E88D7D"
CORAL_PALE = "#F8DDD8"
SKIN = "#F2CEB3"
SKIN_SHADE = "#E0B394"

STROKE = f'stroke="{INK}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"'
STROKE_THIN = f'stroke="{INK}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'


def wrap_svg(body: str, aria_label: str) -> str:
    """Wrap scene elements in a clean 16:9 640x360 zero-text editorial SVG frame."""
    safe_label = html.escape(aria_label, quote=True)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" '
        f'width="640" height="360" role="img" aria-label="{safe_label}">\n'
        f'  <rect width="640" height="360" fill="{BG}" />\n'
        f"{body}\n"
        f"</svg>\n"
    )


def ground_line(y: int = 296, x1: int = 110, x2: int = 530) -> str:
    return (
        f'  <ellipse cx="{(x1 + x2) // 2}" cy="{y + 4}" rx="{(x2 - x1) // 2 - 20}" ry="10" fill="{SHADOW}" />\n'
        f'  <line x1="{x1}" y1="{y}" x2="{x2}" y2="{y}" {STROKE_THIN} opacity="0.55" />'
    )


def paper_doc(
    x: int,
    y: int,
    w: int = 150,
    h: int = 195,
    lines: int = 5,
    accent: str | None = None,
    rotate: float = 0.0,
) -> str:
    parts = [f'  <g transform="rotate({rotate} {x + w // 2} {y + h // 2})">']
    parts.append(
        f'    <rect x="{x + 6}" y="{y + 6}" width="{w}" height="{h}" rx="6" fill="{SHADOW}" />'
    )
    parts.append(
        f'    <rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{WHITE}" {STROKE} />'
    )
    # Header bar
    parts.append(
        f'    <rect x="{x + 18}" y="{y + 20}" width="{int(w * 0.48)}" height="9" rx="4" fill="{accent or SLATE}" />'
    )
    for i in range(lines):
        ly = y + 46 + i * 22
        if ly + 8 < y + h - 18:
            lw = int(w * (0.72 if i % 2 == 0 else 0.56))
            parts.append(
                f'    <line x1="{x + 18}" y1="{ly}" x2="{x + 18 + lw}" y2="{ly}" '
                f'stroke="{GRAY_MID}" stroke-width="4" stroke-linecap="round" />'
            )
    parts.append("  </g>")
    return "\n".join(parts)


def person_bust(
    cx: int,
    cy: int,
    shirt: str = SLATE,
    scale: float = 1.0,
    tie: bool = False,
) -> str:
    s = scale
    parts = [f'  <g transform="translate({cx},{cy}) scale({s})">']
    # Shoulders
    parts.append(
        f'    <path d="M -38 56 C -38 22, -22 14, 0 14 C 22 14, 38 22, 38 56 Z" fill="{shirt}" {STROKE} />'
    )
    # Collar / Tie
    parts.append(f'    <path d="M -11 14 L 0 28 L 11 14" fill="{WHITE}" {STROKE_THIN} />')
    if tie:
        parts.append(f'    <polygon points="0,22 -4,44 0,52 4,44" fill="{CORAL}" {STROKE_THIN} />')
    # Neck + Head
    parts.append(
        f'    <rect x="-7" y="4" width="14" height="14" rx="4" fill="{SKIN}" {STROKE_THIN} />'
    )
    parts.append(f'    <circle cx="0" cy="-14" r="22" fill="{SKIN}" {STROKE} />')
    # Hair cap
    parts.append(
        f'    <path d="M -22 -16 C -22 -36, 22 -36, 22 -16 C 14 -24, -14 -24, -22 -16 Z" fill="{SLATE_DARK}" {STROKE_THIN} />'
    )
    parts.append("  </g>")
    return "\n".join(parts)


def check_badge(cx: int, cy: int, r: int = 24, fill: str = SAGE) -> str:
    return (
        f'  <circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}" {STROKE} />\n'
        f'  <polyline points="{cx - r * 0.42:.1f},{cy + 1:.1f} {cx - r * 0.1:.1f},{cy + r * 0.34:.1f} '
        f'{cx + r * 0.46:.1f},{cy - r * 0.32:.1f}" fill="none" stroke="{WHITE}" '
        f'stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />'
    )


def x_badge(cx: int, cy: int, r: int = 22, fill: str = CORAL) -> str:
    d = r * 0.38
    return (
        f'  <circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}" {STROKE} />\n'
        f'  <line x1="{cx - d:.1f}" y1="{cy - d:.1f}" x2="{cx + d:.1f}" y2="{cy + d:.1f}" '
        f'stroke="{WHITE}" stroke-width="3.5" stroke-linecap="round" />\n'
        f'  <line x1="{cx + d:.1f}" y1="{cy - d:.1f}" x2="{cx - d:.1f}" y2="{cy + d:.1f}" '
        f'stroke="{WHITE}" stroke-width="3.5" stroke-linecap="round" />'
    )


def coin_stack(cx: int, bottom_y: int, count: int = 5, rx: int = 24, fill: str = GOLD) -> str:
    parts: list[str] = []
    for i in range(count):
        cy = bottom_y - i * 9
        parts.append(
            f'  <path d="M {cx - rx} {cy} L {cx - rx} {cy + 7} '
            f'A {rx} 8 0 0 0 {cx + rx} {cy + 7} L {cx + rx} {cy} Z" fill="{fill}" {STROKE_THIN} />'
        )
        parts.append(
            f'  <ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="8" fill="{GOLD_LIGHT}" {STROKE_THIN} />'
        )
    return "\n".join(parts)


def banknote(x: int, y: int, w: int = 96, h: int = 48, rotate: float = 0.0) -> str:
    cx, cy = x + w // 2, y + h // 2
    return (
        f'  <g transform="rotate({rotate} {cx} {cy})">\n'
        f'    <rect x="{x}" y="{y}" width="{w}" height="{h}" rx="4" fill="{SAGE_LIGHT}" {STROKE} />\n'
        f'    <rect x="{x + 6}" y="{y + 6}" width="{w - 12}" height="{h - 12}" rx="2" fill="none" stroke="{SAGE}" stroke-width="1.5" />\n'
        f'    <circle cx="{cx}" cy="{cy}" r="11" fill="{SAGE_PALE}" {STROKE_THIN} />\n'
        f"  </g>"
    )


def gear_shape(cx: int, cy: int, outer_r: int = 38, inner_r: int = 16, fill: str = GRAY_MID) -> str:
    import math

    teeth = 8
    pts: list[str] = []
    for i in range(teeth * 2):
        angle = i * math.pi / teeth
        r = outer_r if i % 2 == 0 else outer_r - 9
        px = cx + r * math.cos(angle)
        py = cy + r * math.sin(angle)
        pts.append(f"{px:.1f},{py:.1f}")
    return (
        f'  <polygon points="{" ".join(pts)}" fill="{fill}" {STROKE} />\n'
        f'  <circle cx="{cx}" cy="{cy}" r="{inner_r}" fill="{BG}" {STROKE} />'
    )


def arrow_curved(d: str, color: str = INK, head_pts: str = "") -> str:
    out = (
        f'  <path d="{d}" fill="none" stroke="{color}" stroke-width="2.8" stroke-linecap="round" />'
    )
    if head_pts:
        out += f'\n  <polygon points="{head_pts}" fill="{color}" />'
    return out


def cardboard_box(x: int, y: int, w: int = 110, h: int = 90, tape: str = GOLD) -> str:
    return (
        f'  <rect x="{x + 6}" y="{y + 6}" width="{w}" height="{h}" rx="4" fill="{SHADOW}" />\n'
        f'  <rect x="{x}" y="{y}" width="{w}" height="{h}" rx="4" fill="{GOLD_PALE}" {STROKE} />\n'
        f'  <rect x="{x + w // 2 - 10}" y="{y}" width="20" height="{int(h * 0.42)}" fill="{tape}" {STROKE_THIN} />\n'
        f'  <rect x="{x + 12}" y="{y + h - 26}" width="32" height="16" rx="2" fill="{WHITE}" {STROKE_THIN} />\n'
        f'  <line x1="{x + 16}" y1="{y + h - 20}" x2="{x + 40}" y2="{y + h - 20}" stroke="{INK}" stroke-width="1.5" />\n'
        f'  <line x1="{x + 16}" y1="{y + h - 15}" x2="{x + 34}" y2="{y + h - 15}" stroke="{INK}" stroke-width="1.5" />'
    )
