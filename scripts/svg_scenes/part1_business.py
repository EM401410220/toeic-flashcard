"""Bespoke zero-text editorial SVG scenes: Topics 2-5 (48 words: toeic-013..toeic-060)."""

from __future__ import annotations

from scripts.svg_scenes.kit import (
    CORAL,
    CORAL_LIGHT,
    CORAL_PALE,
    GOLD,
    GOLD_LIGHT,
    GOLD_PALE,
    GRAY_LIGHT,
    GRAY_MID,
    INK,
    SAGE,
    SAGE_LIGHT,
    SAGE_PALE,
    SHADOW,
    SKIN,
    SLATE,
    SLATE_DARK,
    STROKE,
    STROKE_THIN,
    WHITE,
    arrow_curved,
    banknote,
    check_badge,
    coin_stack,
    ground_line,
    paper_doc,
    person_bust,
    wrap_svg,
)


def _pen(x: int, y: int, rotate: float = -35.0) -> str:
    return (
        f'  <g transform="translate({x},{y}) rotate({rotate})">\n'
        f'    <rect x="-8" y="-75" width="16" height="62" rx="4" fill="{SLATE_DARK}" {STROKE} />\n'
        f'    <polygon points="-8,-13 8,-13 0,10" fill="{GOLD_LIGHT}" {STROKE} />\n'
        f'    <line x1="0" y1="-4" x2="0" y2="10" {STROKE_THIN} />\n'
        f'    <rect x="-8" y="-60" width="16" height="6" fill="{GOLD}" {STROKE_THIN} />\n'
        f"  </g>"
    )


def _seal(cx: int, cy: int, r: int = 24, fill: str = CORAL) -> str:
    return (
        f'  <polygon points="{cx - 10},{cy + 14} {cx - 16},{cy + 52} {cx - 4},{cy + 42} {cx},{cy + 52}" fill="{fill}" {STROKE_THIN} />\n'
        f'  <polygon points="{cx + 10},{cy + 14} {cx + 16},{cy + 52} {cx + 4},{cy + 42} {cx},{cy + 52}" fill="{fill}" {STROKE_THIN} />\n'
        f'  <circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}" {STROKE} />\n'
        f'  <circle cx="{cx}" cy="{cy}" r="{r - 7}" fill="none" stroke="{WHITE}" stroke-width="2" stroke-dasharray="3 3" />'
    )


SCENES_PART1: dict[str, str] = {
    # --- Topic 2: Contracts & Legal (toeic-013..024) ---
    "toeic-013": wrap_svg(
        "\n".join(
            [
                ground_line(300),
                paper_doc(195, 58, 175, 220, lines=4, accent=SAGE),
                # Two signature lines at bottom of agreement
                f'  <path d="M 218 232 Q 232 218 246 232 T 274 232" fill="none" stroke="{SAGE}" stroke-width="2.5" />',
                f'  <path d="M 296 232 Q 310 220 324 232 T 350 232" fill="none" stroke="{SLATE_DARK}" stroke-width="2.5" />',
                f'  <line x1="215" y1="242" x2="278" y2="242" {STROKE_THIN} />',
                f'  <line x1="294" y1="242" x2="354" y2="242" {STROKE_THIN} />',
                check_badge(406, 215, 34, SAGE),
            ]
        ),
        "agreement",
    ),
    "toeic-014": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                paper_doc(170, 68, 250, 210, lines=3, accent=SLATE),
                f'  <line x1="200" y1="234" x2="385" y2="234" {STROKE_THIN} stroke-dasharray="5 5" />',
                f'  <path d="M 212 224 C 228 196, 240 238, 258 214 C 270 198, 282 232, 305 216 C 318 208, 330 226, 346 218" fill="none" stroke="{SAGE}" stroke-width="3.2" stroke-linecap="round" />',
                _pen(358, 206, 32),
            ]
        ),
        "sign",
    ),
    "toeic-015": wrap_svg(
        "\n".join(
            [
                ground_line(298),
                # Balance scales of justice + wooden gavel
                f'  <rect x="296" y="266" width="88" height="16" rx="4" fill="{SLATE_DARK}" {STROKE} />',
                f'  <line x1="340" y1="90" x2="340" y2="266" {STROKE} />',
                f'  <line x1="235" y1="115" x2="445" y2="115" {STROKE} />',
                f'  <circle cx="340" cy="115" r="8" fill="{GOLD}" {STROKE} />',
                f'  <line x1="235" y1="115" x2="205" y2="195" {STROKE_THIN} />',
                f'  <line x1="235" y1="115" x2="265" y2="195" {STROKE_THIN} />',
                f'  <path d="M 195 195 A 40 20 0 0 0 275 195 Z" fill="{GOLD_LIGHT}" {STROKE} />',
                f'  <line x1="445" y1="115" x2="415" y2="195" {STROKE_THIN} />',
                f'  <line x1="445" y1="115" x2="475" y2="195" {STROKE_THIN} />',
                f'  <path d="M 405 195 A 40 20 0 0 0 485 195 Z" fill="{GOLD_LIGHT}" {STROKE} />',
            ]
        ),
        "legal",
    ),
    "toeic-016": wrap_svg(
        "\n".join(
            [
                ground_line(298),
                # Two distinct contracting parties facing a central contract
                person_bust(165, 165, SLATE, 1.05, tie=True),
                person_bust(475, 165, SAGE, 1.05, tie=False),
                paper_doc(260, 108, 120, 155, lines=4, accent=GOLD),
                arrow_curved("M 218 190 L 248 190", INK, "252,190 242,184 242,196"),
                arrow_curved("M 422 190 L 392 190", INK, "388,190 398,184 398,196"),
            ]
        ),
        "party",
    ),
    "toeic-017": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                paper_doc(210, 52, 220, 236, lines=7, accent=SLATE),
                # Highlighted specific clause block with coral bracket
                f'  <rect x="224" y="138" width="192" height="52" rx="4" fill="{GOLD_PALE}" stroke="{GOLD}" stroke-width="2.5" />',
                f'  <line x1="238" y1="156" x2="395" y2="156" stroke="{INK}" stroke-width="4" stroke-linecap="round" />',
                f'  <line x1="238" y1="173" x2="355" y2="173" stroke="{INK}" stroke-width="4" stroke-linecap="round" />',
                f'  <circle cx="458" cy="164" r="22" fill="{CORAL}" {STROKE} />',
                f'  <line x1="448" y1="164" x2="468" y2="164" stroke="{WHITE}" stroke-width="3" stroke-linecap="round" />',
                f'  <polyline points="456,154 446,164 456,174" fill="none" stroke="{WHITE}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />',
            ]
        ),
        "clause",
    ),
    "toeic-018": wrap_svg(
        "\n".join(
            [
                ground_line(300),
                # Official certificate with big green valid stamp check
                f'  <rect x="176" y="72" width="288" height="202" rx="10" fill="{SHADOW}" />',
                f'  <rect x="170" y="66" width="288" height="202" rx="10" fill="{WHITE}" {STROKE} />',
                f'  <rect x="184" y="80" width="260" height="174" rx="6" fill="none" stroke="{GOLD}" stroke-width="2" />',
                f'  <line x1="210" y1="120" x2="340" y2="120" stroke="{SLATE}" stroke-width="6" stroke-linecap="round" />',
                f'  <line x1="210" y1="150" x2="320" y2="150" stroke="{GRAY_MID}" stroke-width="4" stroke-linecap="round" />',
                f'  <line x1="210" y1="172" x2="295" y2="172" stroke="{GRAY_MID}" stroke-width="4" stroke-linecap="round" />',
                check_badge(395, 195, 38, SAGE),
            ]
        ),
        "valid",
    ),
    "toeic-019": wrap_svg(
        "\n".join(
            [
                ground_line(300),
                # Protective umbrella shield integrated into a contract document (legal provision / safeguard)
                paper_doc(195, 62, 185, 224, lines=5, accent=SLATE),
                f'  <path d="M 385 112 L 455 138 L 455 194 C 455 234 422 256 385 270 C 348 256 315 234 315 194 L 315 138 Z" fill="{SAGE_PALE}" {STROKE} />',
                f'  <path d="M 385 128 L 438 148 L 438 190 C 438 220 412 238 385 250 C 358 238 332 220 332 190 L 332 148 Z" fill="{SAGE}" {STROKE_THIN} />',
                f'  <polyline points="362,190 378,206 410,170" fill="none" stroke="{WHITE}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" />',
            ]
        ),
        "provision",
    ),
    "toeic-020": wrap_svg(
        "\n".join(
            [
                ground_line(300),
                paper_doc(205, 58, 200, 224, lines=5, accent=CORAL),
                _seal(378, 220, 28, CORAL),
                # Link chain icon symbolizing legal obligation
                f'  <rect x="134" y="148" width="54" height="26" rx="13" fill="none" stroke="{SLATE_DARK}" stroke-width="5" />',
                f'  <rect x="166" y="148" width="54" height="26" rx="13" fill="none" stroke="{GOLD}" stroke-width="5" />',
            ]
        ),
        "obligate",
    ),
    "toeic-021": wrap_svg(
        "\n".join(
            [
                ground_line(300),
                paper_doc(165, 68, 150, 205, lines=4, accent=SLATE),
                paper_doc(325, 68, 150, 205, lines=4, accent=SAGE),
                # Heavy golden lock binding both documents together
                f'  <path d="M 296 158 V 134 A 24 24 0 0 1 344 134 V 158" fill="none" stroke="{SLATE_DARK}" stroke-width="7" stroke-linecap="round" />',
                f'  <rect x="282" y="156" width="76" height="62" rx="8" fill="{GOLD}" {STROKE} />',
                f'  <circle cx="320" cy="182" r="8" fill="{INK}" />',
                f'  <rect x="317" y="186" width="6" height="14" rx="2" fill="{INK}" />',
            ]
        ),
        "binding",
    ),
    "toeic-022": wrap_svg(
        "\n".join(
            [
                ground_line(300),
                paper_doc(185, 56, 205, 228, lines=5, accent=SLATE),
                # Magnifying glass + coral exclamation rule spotlighting a strict stipulated requirement
                f'  <circle cx="378" cy="156" r="52" fill="{WHITE}" opacity="0.92" {STROKE} />',
                f'  <circle cx="378" cy="156" r="44" fill="{GOLD_PALE}" stroke="{GOLD}" stroke-width="3" />',
                f'  <line x1="378" y1="132" x2="378" y2="162" stroke="{CORAL}" stroke-width="6" stroke-linecap="round" />',
                f'  <circle cx="378" cy="176" r="4" fill="{CORAL}" />',
                f'  <line x1="416" y1="194" x2="462" y2="240" stroke="{SLATE_DARK}" stroke-width="11" stroke-linecap="round" />',
            ]
        ),
        "stipulate",
    ),
    "toeic-023": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Clipboard with 3 crisp green checked compliance boxes
                f'  <rect x="220" y="60" width="200" height="232" rx="10" fill="{SHADOW}" />',
                f'  <rect x="214" y="54" width="200" height="232" rx="10" fill="{WHITE}" {STROKE} />',
                f'  <rect x="268" y="38" width="92" height="28" rx="6" fill="{SLATE_DARK}" {STROKE} />',
                check_badge(252, 114, 15, SAGE),
                f'  <line x1="282" y1="114" x2="386" y2="114" stroke="{SLATE}" stroke-width="5" stroke-linecap="round" />',
                check_badge(252, 170, 15, SAGE),
                f'  <line x1="282" y1="170" x2="374" y2="170" stroke="{SLATE}" stroke-width="5" stroke-linecap="round" />',
                check_badge(252, 226, 15, SAGE),
                f'  <line x1="282" y1="226" x2="388" y2="226" stroke="{SLATE}" stroke-width="5" stroke-linecap="round" />',
            ]
        ),
        "comply",
    ),
    "toeic-024": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Neutral arbiter in center mediating between two opposing parties
                person_bust(155, 195, CORAL_LIGHT, 0.9),
                person_bust(485, 195, SLATE, 0.9),
                person_bust(320, 150, SAGE, 1.12, tie=True),
                # Balance beam above mediator
                f'  <line x1="230" y1="74" x2="410" y2="74" stroke="{GOLD}" stroke-width="4" stroke-linecap="round" />',
                f'  <polygon points="320,56 308,74 332,74" fill="{GOLD}" {STROKE_THIN} />',
                f'  <line x1="205" y1="225" x2="270" y2="195" {STROKE_THIN} stroke-dasharray="5 5" />',
                f'  <line x1="435" y1="225" x2="370" y2="195" {STROKE_THIN} stroke-dasharray="5 5" />',
            ]
        ),
        "arbitration",
    ),
    # --- Topic 3: Marketing & Sales (toeic-025..036) ---
    "toeic-025": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Friendly customer holding a shopping bag with golden star
                person_bust(270, 175, SAGE, 1.15),
                f'  <rect x="352" y="155" width="108" height="126" rx="8" fill="{GOLD_PALE}" {STROKE} />',
                f'  <path d="M 380 155 C 380 124, 432 124, 432 155" fill="none" {STROKE} />',
                f'  <polygon points="406,192 412,208 430,208 416,218 421,234 406,224 391,234 396,218 382,208 400,208" fill="{GOLD}" {STROKE_THIN} />',
            ]
        ),
        "customer",
    ),
    "toeic-026": wrap_svg(
        "\n".join(
            [
                ground_line(300),
                # Megaphone broadcasting visual sound waves
                f'  <path d="M 190 175 L 360 105 L 360 245 L 190 195 Z" fill="{SAGE_PALE}" {STROKE} />',
                f'  <rect x="160" y="165" width="38" height="40" rx="6" fill="{SLATE_DARK}" {STROKE} />',
                f'  <path d="M 186 205 L 204 264 L 228 258 L 210 205 Z" fill="{SLATE}" {STROKE} />',
                f'  <ellipse cx="360" cy="175" rx="14" ry="70" fill="{SAGE}" {STROKE} />',
                f'  <path d="M 398 135 Q 424 175 398 215" fill="none" stroke="{GOLD}" stroke-width="4" stroke-linecap="round" />',
                f'  <path d="M 426 112 Q 464 175 426 238" fill="none" stroke="{CORAL}" stroke-width="4" stroke-linecap="round" />',
            ]
        ),
        "advertise",
    ),
    "toeic-027": wrap_svg(
        "\n".join(
            [
                ground_line(298),
                # Spotlighted retail product bottle/box on minimalist pedestal
                f'  <rect x="215" y="256" width="210" height="36" rx="6" fill="{GRAY_LIGHT}" {STROKE} />',
                f'  <rect x="275" y="126" width="90" height="130" rx="14" fill="{SAGE_LIGHT}" {STROKE} />',
                f'  <rect x="300" y="96" width="40" height="30" rx="4" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="292" y="162" width="56" height="58" rx="6" fill="{WHITE}" {STROKE_THIN} />',
                f'  <circle cx="320" cy="191" r="14" fill="{GOLD_LIGHT}" {STROKE_THIN} />',
            ]
        ),
        "product",
    ),
    "toeic-028": wrap_svg(
        "\n".join(
            [
                ground_line(300),
                # Marketing campaign planning board with target bullseye + channel pins
                f'  <rect x="150" y="64" width="340" height="210" rx="8" fill="{WHITE}" {STROKE} />',
                f'  <circle cx="242" cy="168" r="56" fill="{CORAL_PALE}" {STROKE} />',
                f'  <circle cx="242" cy="168" r="34" fill="{WHITE}" {STROKE} />',
                f'  <circle cx="242" cy="168" r="14" fill="{CORAL}" {STROKE_THIN} />',
                f'  <rect x="330" y="102" width="124" height="34" rx="5" fill="{SAGE_PALE}" {STROKE_THIN} />',
                f'  <rect x="330" y="152" width="124" height="34" rx="5" fill="{GOLD_PALE}" {STROKE_THIN} />',
                f'  <rect x="330" y="202" width="124" height="34" rx="5" fill="{GRAY_LIGHT}" {STROKE_THIN} />',
                f'  <line x1="298" y1="168" x2="330" y2="119" {STROKE_THIN} />',
                f'  <line x1="298" y1="168" x2="330" y2="169" {STROKE_THIN} />',
                f'  <line x1="298" y1="168" x2="330" y2="219" {STROKE_THIN} />',
            ]
        ),
        "campaign",
    ),
    "toeic-029": wrap_svg(
        "\n".join(
            [
                ground_line(300),
                # Horseshoe magnet pulling golden stars/shoppers toward center
                f'  <path d="M 190 120 H 270 A 60 60 0 0 1 270 240 H 190 V 206 H 270 A 26 26 0 0 0 270 154 H 190 Z" fill="{CORAL}" {STROKE} />',
                f'  <rect x="190" y="120" width="28" height="34" fill="{GRAY_MID}" {STROKE} />',
                f'  <rect x="190" y="206" width="28" height="34" fill="{GRAY_MID}" {STROKE} />',
                f'  <circle cx="385" cy="128" r="14" fill="{GOLD}" {STROKE} />',
                f'  <circle cx="432" cy="180" r="18" fill="{SAGE_LIGHT}" {STROKE} />',
                f'  <circle cx="388" cy="232" r="14" fill="{GOLD}" {STROKE} />',
                arrow_curved("M 365 135 Q 345 145 332 156", INK, "328,159 338,158 332,150"),
                arrow_curved("M 408 180 L 352 180", INK, "346,180 356,174 356,186"),
                arrow_curved("M 368 224 Q 348 214 334 204", INK, "330,201 334,210 340,202"),
            ]
        ),
        "attract",
    ),
    "toeic-030": wrap_svg(
        "\n".join(
            [
                ground_line(298),
                # Two opposing chess kings facing off on a checkered board strip
                f'  <rect x="145" y="260" width="350" height="32" rx="4" fill="{WHITE}" {STROKE} />',
                f'  <rect x="195" y="260" width="50" height="32" fill="{SLATE_DARK}" />',
                f'  <rect x="295" y="260" width="50" height="32" fill="{SLATE_DARK}" />',
                f'  <rect x="395" y="260" width="50" height="32" fill="{SLATE_DARK}" />',
                # Left piece (sage)
                f'  <path d="M 206 260 L 222 162 H 248 L 264 260 Z" fill="{SAGE}" {STROKE} />',
                f'  <circle cx="235" cy="142" r="22" fill="{SAGE_LIGHT}" {STROKE} />',
                f'  <line x1="235" y1="100" x2="235" y2="120" {STROKE} />',
                f'  <line x1="225" y1="110" x2="245" y2="110" {STROKE} />',
                # Right piece (coral)
                f'  <path d="M 376 260 L 392 162 H 418 L 434 260 Z" fill="{CORAL}" {STROKE} />',
                f'  <circle cx="405" cy="142" r="22" fill="{CORAL_LIGHT}" {STROKE} />',
                f'  <line x1="405" y1="100" x2="405" y2="120" {STROKE} />',
                f'  <line x1="395" y1="110" x2="415" y2="110" {STROKE} />',
                # Lightning bolt tension between them
                f'  <polygon points="326,136 306,174 322,174 314,210 338,166 322,166" fill="{GOLD}" {STROKE_THIN} />',
            ]
        ),
        "competition",
    ),
    "toeic-031": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Speaker with persuasive chart speech bubble convincing listener who nods with check
                person_bust(195, 195, SLATE_DARK, 1.05, tie=True),
                person_bust(450, 195, SAGE, 1.05),
                f'  <rect x="245" y="68" width="142" height="84" rx="14" fill="{WHITE}" {STROKE} />',
                f'  <polygon points="270,152 252,174 294,152" fill="{WHITE}" {STROKE} />',
                f'  <rect x="268" y="116" width="18" height="22" fill="{GRAY_MID}" {STROKE_THIN} />',
                f'  <rect x="296" y="102" width="18" height="36" fill="{SAGE_LIGHT}" {STROKE_THIN} />',
                f'  <rect x="324" y="86" width="18" height="52" fill="{SAGE}" {STROKE_THIN} />',
                check_badge(450, 102, 22, SAGE),
            ]
        ),
        "persuade",
    ),
    "toeic-032": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Award ribbon / celebrity medal pinned directly onto a product box (endorse)
                f'  <rect x="200" y="110" width="175" height="175" rx="12" fill="{WHITE}" {STROKE} />',
                f'  <rect x="224" y="138" width="127" height="118" rx="8" fill="{SAGE_PALE}" {STROKE_THIN} />',
                f'  <circle cx="288" cy="197" r="32" fill="{SAGE}" {STROKE} />',
                # Golden endorsement medal + thumbs up badge
                _seal(404, 152, 42, GOLD),
                f'  <polygon points="404,126 411,143 430,143 415,154 420,172 404,161 388,172 393,154 378,143 397,143" fill="{WHITE}" />',
            ]
        ),
        "endorse",
    ),
    "toeic-033": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Questionnaire clipboard with radio/checkbox rows + pencil checking one
                f'  <rect x="210" y="52" width="220" height="238" rx="10" fill="{WHITE}" {STROKE} />',
                f'  <rect x="275" y="38" width="90" height="24" rx="6" fill="{GOLD}" {STROKE} />',
                # Row 1 checked
                f'  <rect x="236" y="96" width="24" height="24" rx="4" fill="{SAGE}" {STROKE_THIN} />',
                f'  <polyline points="241,108 247,114 256,102" fill="none" stroke="{WHITE}" stroke-width="2.8" />',
                f'  <line x1="276" y1="108" x2="400" y2="108" stroke="{SLATE}" stroke-width="5" stroke-linecap="round" />',
                # Row 2 unchecked
                f'  <rect x="236" y="148" width="24" height="24" rx="4" fill="{WHITE}" {STROKE_THIN} />',
                f'  <line x1="276" y1="160" x2="386" y2="160" stroke="{GRAY_MID}" stroke-width="5" stroke-linecap="round" />',
                # Row 3 checked
                f'  <rect x="236" y="200" width="24" height="24" rx="4" fill="{SAGE}" {STROKE_THIN} />',
                f'  <polyline points="241,212 247,218 256,206" fill="none" stroke="{WHITE}" stroke-width="2.8" />',
                f'  <line x1="276" y1="212" x2="392" y2="212" stroke="{SLATE}" stroke-width="5" stroke-linecap="round" />',
                _pen(444, 212, 35),
            ]
        ),
        "survey",
    ),
    "toeic-034": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Pie chart segmented by 3 colored audience demographic groups
                f'  <circle cx="255" cy="176" r="82" fill="{SAGE_PALE}" {STROKE} />',
                f'  <path d="M 255 176 L 255 94 A 82 82 0 0 1 334 198 Z" fill="{SAGE}" {STROKE} />',
                f'  <path d="M 255 176 L 334 198 A 82 82 0 0 1 215 248 Z" fill="{GOLD}" {STROKE} />',
                # Three distinct person icons representing demographic segments
                person_bust(420, 112, SAGE, 0.55),
                person_bust(420, 185, GOLD, 0.55),
                person_bust(420, 252, SLATE, 0.55),
                f'  <line x1="452" y1="112" x2="515" y2="112" stroke="{SAGE}" stroke-width="6" stroke-linecap="round" />',
                f'  <line x1="452" y1="185" x2="500" y2="185" stroke="{GOLD}" stroke-width="6" stroke-linecap="round" />',
                f'  <line x1="452" y1="252" x2="486" y2="252" stroke="{SLATE}" stroke-width="6" stroke-linecap="round" />',
            ]
        ),
        "demographic",
    ),
    "toeic-035": wrap_svg(
        "\n".join(
            [
                ground_line(298),
                # Growing golden coin stacks overflowing with radiant sparkle (lucrative)
                coin_stack(205, 282, 4, 28, GOLD),
                coin_stack(285, 282, 8, 28, GOLD),
                coin_stack(365, 282, 13, 28, GOLD),
                coin_stack(445, 282, 18, 28, GOLD),
                # Sparkle stars above tallest stack
                f'  <path d="M 445 72 L 451 88 L 467 94 L 451 100 L 445 116 L 439 100 L 423 94 L 439 88 Z" fill="{SAGE}" {STROKE_THIN} />',
                f'  <path d="M 388 106 L 392 116 L 402 120 L 392 124 L 388 134 L 384 124 L 374 120 L 384 116 Z" fill="{GOLD}" {STROKE_THIN} />',
            ]
        ),
        "lucrative",
    ),
    "toeic-036": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Stylized globe / new market barrier being pierced cleanly by a bold dart into the center
                f'  <circle cx="365" cy="175" r="95" fill="{SAGE_PALE}" {STROKE} />',
                f'  <ellipse cx="365" cy="175" rx="45" ry="95" fill="none" stroke="{SAGE}" stroke-width="2" />',
                f'  <line x1="270" y1="175" x2="460" y2="175" stroke="{SAGE}" stroke-width="2" />',
                f'  <line x1="284" y1="128" x2="446" y2="128" stroke="{SAGE}" stroke-width="2" />',
                f'  <line x1="284" y1="222" x2="446" y2="222" stroke="{SAGE}" stroke-width="2" />',
                # Piercing spear/arrow entering the new market
                f'  <line x1="150" y1="175" x2="352" y2="175" stroke="{CORAL}" stroke-width="6" stroke-linecap="round" />',
                f'  <polygon points="368,175 340,160 340,190" fill="{CORAL}" {STROKE_THIN} />',
                f'  <circle cx="368" cy="175" r="10" fill="{GOLD}" {STROKE_THIN} />',
            ]
        ),
        "penetrate",
    ),
    # --- Topic 4: Office & Administration (toeic-037..048) ---
    "toeic-037": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Desk weekly calendar grid with highlighted time-blocks + clean clock dial
                f'  <rect x="155" y="72" width="250" height="214" rx="10" fill="{WHITE}" {STROKE} />',
                f'  <rect x="155" y="72" width="250" height="44" rx="10" fill="{SLATE_DARK}" {STROKE} />',
                f'  <circle cx="205" cy="68" r="8" fill="{GOLD}" {STROKE_THIN} />',
                f'  <circle cx="280" cy="68" r="8" fill="{GOLD}" {STROKE_THIN} />',
                f'  <circle cx="355" cy="68" r="8" fill="{GOLD}" {STROKE_THIN} />',
                # Grid blocks
                f'  <rect x="176" y="134" width="60" height="32" rx="4" fill="{SAGE_PALE}" {STROKE_THIN} />',
                f'  <rect x="250" y="134" width="60" height="32" rx="4" fill="{GRAY_LIGHT}" {STROKE_THIN} />',
                f'  <rect x="324" y="134" width="60" height="32" rx="4" fill="{GOLD_PALE}" {STROKE_THIN} />',
                f'  <rect x="176" y="180" width="60" height="32" rx="4" fill="{GRAY_LIGHT}" {STROKE_THIN} />',
                f'  <rect x="250" y="180" width="60" height="32" rx="4" fill="{SAGE}" {STROKE_THIN} />',
                f'  <rect x="324" y="180" width="60" height="32" rx="4" fill="{GRAY_LIGHT}" {STROKE_THIN} />',
                f'  <rect x="176" y="226" width="134" height="32" rx="4" fill="{CORAL_PALE}" {STROKE_THIN} />',
                # Clock beside calendar
                f'  <circle cx="448" cy="215" r="56" fill="{WHITE}" {STROKE} />',
                f'  <circle cx="448" cy="215" r="46" fill="{GOLD_PALE}" {STROKE_THIN} />',
                f'  <line x1="448" y1="215" x2="448" y2="184" {STROKE} />',
                f'  <line x1="448" y1="215" x2="472" y2="225" {STROKE} />',
                f'  <circle cx="448" cy="215" r="4" fill="{INK}" />',
            ]
        ),
        "schedule",
    ),
    "toeic-038": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Crisp stacked official document with folded dog-ear corner & paperclip
                paper_doc(238, 66, 174, 214, lines=5, accent=GRAY_MID, rotate=4),
                paper_doc(218, 56, 178, 220, lines=6, accent=SLATE_DARK),
                # Metallic paperclip on top-left corner
                f'  <path d="M 244 44 V 96 A 10 10 0 0 0 264 96 V 54 A 6 6 0 0 0 252 54 V 88" fill="none" stroke="{GOLD}" stroke-width="3.5" stroke-linecap="round" />',
            ]
        ),
        "document",
    ),
    "toeic-039": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Open metal filing cabinet drawer with hand/arrow sliding a manila folder into tabs
                f'  <rect x="205" y="112" width="230" height="178" rx="8" fill="{GRAY_MID}" {STROKE} />',
                f'  <rect x="222" y="128" width="196" height="68" rx="4" fill="{WHITE}" {STROKE} />',
                f'  <rect x="222" y="210" width="196" height="64" rx="4" fill="{GRAY_LIGHT}" {STROKE} />',
                f'  <rect x="292" y="236" width="56" height="12" rx="4" fill="{SLATE_DARK}" />',
                # Folder sliding down into open drawer
                f'  <path d="M 246 82 H 296 L 308 98 H 394 V 156 H 246 Z" fill="{GOLD_LIGHT}" {STROKE} />',
                arrow_curved("M 320 44 L 320 74", SAGE, "320,82 312,68 328,68"),
            ]
        ),
        "file",
    ),
    "toeic-040": wrap_svg(
        "\n".join(
            [
                ground_line(300),
                # Two coworkers side by side sharing a desk & laptop collaboratively
                person_bust(235, 160, SAGE, 1.05),
                person_bust(405, 160, SLATE, 1.05),
                f'  <rect x="145" y="220" width="350" height="16" rx="4" fill="{GOLD_PALE}" {STROKE} />',
                f'  <rect x="275" y="176" width="90" height="44" rx="4" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="282" y="182" width="76" height="32" rx="2" fill="{WHITE}" />',
            ]
        ),
        "colleague",
    ),
    "toeic-041": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Neatly arranged notebook, pencil, ruler, sticky notes, and stapler
                f'  <rect x="160" y="88" width="136" height="186" rx="8" fill="{SAGE_PALE}" {STROKE} />',
                f'  <line x1="186" y1="88" x2="186" y2="274" {STROKE} />',
                f'  <rect x="320" y="92" width="44" height="182" rx="4" fill="{GOLD_PALE}" {STROKE} />',
                *[
                    f'  <line x1="320" y1="{y}" x2="338" y2="{y}" {STROKE_THIN} />'
                    for y in range(112, 265, 20)
                ],
                _pen(415, 250, 0),
                f'  <rect x="444" y="180" width="54" height="54" rx="4" fill="{CORAL_PALE}" {STROKE} />',
                f'  <rect x="454" y="190" width="54" height="54" rx="4" fill="{GOLD_LIGHT}" {STROKE} />',
            ]
        ),
        "stationery",
    ),
    "toeic-042": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Express courier scooter/cyclist speeding with a sealed parcel box & speed lines
                f'  <circle cx="245" cy="264" r="28" fill="{SLATE_DARK}" {STROKE} />',
                f'  <circle cx="245" cy="264" r="12" fill="{WHITE}" {STROKE_THIN} />',
                f'  <circle cx="425" cy="264" r="28" fill="{SLATE_DARK}" {STROKE} />',
                f'  <circle cx="425" cy="264" r="12" fill="{WHITE}" {STROKE_THIN} />',
                f'  <path d="M 245 264 H 410 L 386 196 H 335 L 305 245 H 245 Z" fill="{SAGE}" {STROKE} />',
                f'  <rect x="200" y="154" width="96" height="78" rx="6" fill="{GOLD_LIGHT}" {STROKE} />',
                f'  <line x1="120" y1="175" x2="175" y2="175" stroke="{CORAL}" stroke-width="3.5" stroke-linecap="round" />',
                f'  <line x1="138" y1="196" x2="180" y2="196" stroke="{CORAL}" stroke-width="3.5" stroke-linecap="round" />',
                f'  <line x1="115" y1="217" x2="172" y2="217" stroke="{CORAL}" stroke-width="3.5" stroke-linecap="round" />',
            ]
        ),
        "courier",
    ),
    "toeic-043": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Office bulletin board with pinned internal memo sheet and red pushpin
                f'  <rect x="150" y="60" width="340" height="224" rx="10" fill="{GOLD_PALE}" {STROKE} />',
                f'  <rect x="166" y="76" width="308" height="192" rx="4" fill="{WHITE}" {STROKE_THIN} />',
                paper_doc(248, 92, 144, 158, lines=4, accent=CORAL, rotate=-2),
                f'  <circle cx="320" cy="96" r="11" fill="{CORAL}" {STROKE} />',
                f'  <circle cx="317" cy="93" r="3" fill="{WHITE}" />',
            ]
        ),
        "memorandum",
    ),
    "toeic-044": wrap_svg(
        "\n".join(
            [
                ground_line(300),
                # Two envelopes exchanging back-and-forth with curved bidirectional arrows
                f'  <rect x="148" y="128" width="144" height="96" rx="6" fill="{WHITE}" {STROKE} />',
                f'  <polyline points="148,132 220,184 292,132" fill="none" {STROKE} />',
                f'  <rect x="348" y="156" width="144" height="96" rx="6" fill="{SAGE_PALE}" {STROKE} />',
                f'  <polyline points="348,160 420,212 492,160" fill="none" {STROKE} />',
                arrow_curved("M 268 112 Q 325 78 382 112", SAGE, "388,116 376,104 374,118"),
                arrow_curved("M 372 268 Q 315 298 258 268", SLATE_DARK, "252,264 264,276 266,262"),
            ]
        ),
        "correspondence",
    ),
    "toeic-045": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Central document stack fanning out to 3 recipients via clean arrows
                paper_doc(268, 56, 104, 118, lines=3, accent=SAGE),
                arrow_curved("M 262 178 L 185 216", INK, "178,220 192,220 186,208"),
                arrow_curved("M 320 182 L 320 218", INK, "320,226 313,213 327,213"),
                arrow_curved("M 378 178 L 455 216", INK, "462,220 454,208 448,220"),
                paper_doc(134, 224, 72, 64, lines=2, accent=GOLD),
                paper_doc(284, 228, 72, 64, lines=2, accent=GOLD),
                paper_doc(434, 224, 72, 64, lines=2, accent=GOLD),
            ]
        ),
        "distribute",
    ),
    "toeic-046": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Labeled archive banker storage boxes stacked neatly on shelving
                f'  <rect x="170" y="186" width="140" height="96" rx="4" fill="{GOLD_PALE}" {STROKE} />',
                f'  <rect x="164" y="172" width="152" height="20" rx="3" fill="{GOLD_LIGHT}" {STROKE} />',
                f'  <rect x="218" y="218" width="44" height="16" rx="6" fill="{SLATE_DARK}" />',
                f'  <rect x="330" y="186" width="140" height="96" rx="4" fill="{GRAY_LIGHT}" {STROKE} />',
                f'  <rect x="324" y="172" width="152" height="20" rx="3" fill="{GRAY_MID}" {STROKE} />',
                f'  <rect x="378" y="218" width="44" height="16" rx="6" fill="{SLATE_DARK}" />',
                f'  <rect x="250" y="88" width="140" height="84" rx="4" fill="{SAGE_PALE}" {STROKE} />',
                f'  <rect x="244" y="74" width="152" height="20" rx="3" fill="{SAGE_LIGHT}" {STROKE} />',
                f'  <rect x="298" y="114" width="44" height="16" rx="6" fill="{SLATE_DARK}" />',
            ]
        ),
        "archive",
    ),
    "toeic-047": wrap_svg(
        "\n".join(
            [
                ground_line(300),
                # Tangled messy squiggle on left transforming into a sleek straight arrow on right
                f'  <path d="M 120 180 C 150 90, 185 265, 220 140 C 245 85, 265 255, 295 178" fill="none" stroke="{CORAL}" stroke-width="5" stroke-linecap="round" />',
                f'  <line x1="315" y1="100" x2="315" y2="256" stroke="{GRAY_MID}" stroke-width="2" stroke-dasharray="6 6" />',
                f'  <line x1="340" y1="178" x2="494" y2="178" stroke="{SAGE}" stroke-width="7" stroke-linecap="round" />',
                f'  <polygon points="512,178 484,160 484,196" fill="{SAGE}" {STROKE_THIN} />',
            ]
        ),
        "streamline",
    ),
    "toeic-048": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Sealed manila folder guarded by a prominent coral padlock
                f'  <path d="M 180 104 H 282 L 302 128 H 460 V 278 H 180 Z" fill="{GOLD_PALE}" {STROKE} />',
                f'  <path d="M 294 184 V 162 A 26 26 0 0 1 346 162 V 184" fill="none" stroke="{SLATE_DARK}" stroke-width="7" stroke-linecap="round" />',
                f'  <rect x="278" y="182" width="84" height="68" rx="8" fill="{CORAL}" {STROKE} />',
                f'  <circle cx="320" cy="210" r="8" fill="{WHITE}" />',
                f'  <rect x="317" y="214" width="6" height="16" rx="2" fill="{WHITE}" />',
            ]
        ),
        "confidential",
    ),
    # --- Topic 5: Human Resources & Recruitment (toeic-049..060) ---
    "toeic-049": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Resume document with photo silhouette on left + applicant profile
                f'  <rect x="210" y="54" width="220" height="236" rx="8" fill="{WHITE}" {STROKE} />',
                f'  <rect x="234" y="78" width="66" height="76" rx="6" fill="{SAGE_PALE}" {STROKE_THIN} />',
                f'  <circle cx="267" cy="106" r="14" fill="{SKIN}" {STROKE_THIN} />',
                f'  <path d="M 244 146 C 244 126, 290 126, 290 146 Z" fill="{SLATE_DARK}" />',
                f'  <line x1="316" y1="92" x2="404" y2="92" stroke="{INK}" stroke-width="6" stroke-linecap="round" />',
                f'  <line x1="316" y1="116" x2="392" y2="116" stroke="{GRAY_MID}" stroke-width="4" stroke-linecap="round" />',
                f'  <line x1="316" y1="138" x2="378" y2="138" stroke="{GRAY_MID}" stroke-width="4" stroke-linecap="round" />',
                f'  <line x1="234" y1="184" x2="404" y2="184" stroke="{GRAY_MID}" stroke-width="4" stroke-linecap="round" />',
                f'  <line x1="234" y1="210" x2="384" y2="210" stroke="{GRAY_MID}" stroke-width="4" stroke-linecap="round" />',
                f'  <line x1="234" y1="236" x2="360" y2="236" stroke="{GRAY_MID}" stroke-width="4" stroke-linecap="round" />',
            ]
        ),
        "applicant",
    ),
    "toeic-050": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # New hire employee ID lanyard badge with green check approval
                f'  <path d="M 284 44 L 320 108 L 356 44" fill="none" stroke="{SAGE}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" />',
                f'  <rect x="228" y="102" width="184" height="184" rx="12" fill="{WHITE}" {STROKE} />',
                f'  <rect x="296" y="112" width="48" height="10" rx="5" fill="{GRAY_MID}" />',
                f'  <circle cx="320" cy="170" r="24" fill="{SKIN}" {STROKE} />',
                f'  <path d="M 278 232 C 278 202, 362 202, 362 232 Z" fill="{SLATE_DARK}" {STROKE} />',
                f'  <line x1="264" y1="256" x2="376" y2="256" stroke="{GRAY_MID}" stroke-width="5" stroke-linecap="round" />',
                check_badge(406, 252, 28, SAGE),
            ]
        ),
        "hire",
    ),
    "toeic-051": wrap_svg(
        "\n".join(
            [
                ground_line(300),
                # Monthly pay envelope with crisp banknotes peeking out beside calendar month icon
                f'  <rect x="190" y="152" width="240" height="130" rx="8" fill="{GOLD_PALE}" {STROKE} />',
                banknote(226, 98, 128, 66, -6),
                banknote(268, 108, 128, 66, 5),
                f'  <polygon points="190,152 310,224 430,152" fill="{GOLD_LIGHT}" {STROKE} />',
            ]
        ),
        "salary",
    ),
    "toeic-052": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Row of 3 silhouettes with the middle candidate highlighted in gold spotlight
                person_bust(180, 198, GRAY_MID, 0.85),
                person_bust(460, 198, GRAY_MID, 0.85),
                f'  <circle cx="320" cy="166" r="88" fill="{GOLD_PALE}" stroke="{GOLD}" stroke-width="2.5" stroke-dasharray="6 4" />',
                person_bust(320, 174, SAGE, 1.12, tie=True),
                f'  <polygon points="320,62 326,76 342,76 329,85 334,100 320,90 306,100 311,85 298,76 314,76" fill="{GOLD}" {STROKE_THIN} />',
            ]
        ),
        "candidate",
    ),
    "toeic-053": wrap_svg(
        "\n".join(
            [
                ground_line(300),
                # Employee benefits kit: medical health cross shield + gift box + umbrella
                f'  <path d="M 225 96 L 295 120 V 184 C 295 228 262 252 225 268 C 188 252 155 228 155 184 V 120 Z" fill="{SAGE_PALE}" {STROKE} />',
                f'  <rect x="213" y="148" width="24" height="68" rx="4" fill="{SAGE}" />',
                f'  <rect x="191" y="170" width="68" height="24" rx="4" fill="{SAGE}" />',
                f'  <rect x="342" y="154" width="132" height="122" rx="8" fill="{GOLD_PALE}" {STROKE} />',
                f'  <rect x="332" y="132" width="152" height="28" rx="6" fill="{GOLD_LIGHT}" {STROKE} />',
                f'  <rect x="396" y="132" width="24" height="144" fill="{CORAL}" {STROKE_THIN} />',
            ]
        ),
        "benefit",
    ),
    "toeic-054": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Closed briefcase left behind on left + relaxing beach umbrella & sun on right (retire)
                f'  <rect x="148" y="196" width="116" height="84" rx="8" fill="{SLATE_DARK}" {STROKE} />',
                f'  <path d="M 186 196 V 178 H 226 V 196" fill="none" {STROKE} />',
                f'  <rect x="196" y="226" width="20" height="12" rx="2" fill="{GOLD}" />',
                # Sun + umbrella
                f'  <circle cx="468" cy="108" r="30" fill="{GOLD_LIGHT}" {STROKE} />',
                f'  <path d="M 326 184 A 82 68 0 0 1 486 184 Z" fill="{SAGE}" {STROKE} />',
                f'  <line x1="406" y1="184" x2="406" y2="294" {STROKE} />',
                f'  <path d="M 332 288 Q 382 268 432 288" fill="{GOLD_PALE}" {STROKE_THIN} />',
            ]
        ),
        "retire",
    ),
    "toeic-055": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Magnifying glass spotting a standout talent silhouette inside a crowd
                person_bust(182, 206, GRAY_MID, 0.78),
                person_bust(270, 206, GRAY_MID, 0.78),
                person_bust(454, 206, GRAY_MID, 0.78),
                f'  <circle cx="364" cy="164" r="68" fill="{SAGE_PALE}" {STROKE} />',
                person_bust(364, 174, SAGE, 0.92, tie=True),
                f'  <circle cx="364" cy="164" r="68" fill="none" stroke="{SLATE_DARK}" stroke-width="6" />',
                f'  <line x1="414" y1="214" x2="472" y2="272" stroke="{SLATE_DARK}" stroke-width="12" stroke-linecap="round" />',
            ]
        ),
        "recruit",
    ),
    "toeic-056": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Height/criteria threshold bar with person standing cleanly above the green checkmark gate
                f'  <line x1="150" y1="168" x2="490" y2="168" stroke="{SAGE}" stroke-width="3.5" stroke-dasharray="8 6" />',
                person_bust(275, 168, SAGE, 1.1),
                check_badge(410, 168, 36, SAGE),
            ]
        ),
        "eligible",
    ),
    "toeic-057": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Hourglass / trial timer beside an employee badge (probation period)
                f'  <rect x="174" y="92" width="144" height="190" rx="10" fill="{WHITE}" {STROKE} />',
                f'  <circle cx="246" cy="154" r="24" fill="{SKIN}" {STROKE} />',
                f'  <path d="M 206 218 C 206 188, 286 188, 286 218 Z" fill="{SLATE}" {STROKE} />',
                f'  <line x1="206" y1="246" x2="286" y2="246" stroke="{GRAY_MID}" stroke-width="5" stroke-linecap="round" />',
                # Hourglass
                f'  <rect x="366" y="88" width="96" height="12" rx="4" fill="{SLATE_DARK}" {STROKE_THIN} />',
                f'  <rect x="366" y="270" width="96" height="12" rx="4" fill="{SLATE_DARK}" {STROKE_THIN} />',
                f'  <path d="M 378 100 L 450 100 L 414 185 L 450 270 L 378 270 L 414 185 Z" fill="{WHITE}" {STROKE} />',
                f'  <polygon points="392,118 436,118 414,166" fill="{GOLD}" />',
                f'  <polygon points="392,266 436,266 414,228" fill="{GOLD}" />',
            ]
        ),
        "probation",
    ),
    "toeic-058": wrap_svg(
        "\n".join(
            [
                ground_line(300),
                # Framed university diploma certificate + graduation cap (credential)
                f'  <rect x="174" y="88" width="292" height="194" rx="8" fill="{WHITE}" {STROKE} />',
                f'  <rect x="190" y="104" width="260" height="162" rx="4" fill="none" stroke="{GOLD}" stroke-width="2.5" />',
                f'  <line x1="224" y1="146" x2="416" y2="146" stroke="{SLATE_DARK}" stroke-width="7" stroke-linecap="round" />',
                f'  <line x1="244" y1="176" x2="396" y2="176" stroke="{GRAY_MID}" stroke-width="4" stroke-linecap="round" />',
                f'  <line x1="260" y1="200" x2="340" y2="200" stroke="{GRAY_MID}" stroke-width="4" stroke-linecap="round" />',
                _seal(396, 224, 24, GOLD),
                # Graduation cap perched top-left
                f'  <polygon points="205,72 260,52 315,72 260,92" fill="{SLATE_DARK}" {STROKE} />',
                f'  <line x1="315" y1="72" x2="315" y2="108" stroke="{GOLD}" stroke-width="3" />',
            ]
        ),
        "credential",
    ),
    "toeic-059": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Balance scale: overtime clock on left balanced evenly by banknotes on right (compensate)
                f'  <rect x="280" y="274" width="80" height="14" rx="4" fill="{SLATE_DARK}" {STROKE} />',
                f'  <line x1="320" y1="112" x2="320" y2="274" {STROKE} />',
                f'  <line x1="185" y1="138" x2="455" y2="138" {STROKE} />',
                f'  <circle cx="320" cy="138" r="8" fill="{GOLD}" {STROKE} />',
                # Left pan: clock (work hours)
                f'  <circle cx="205" cy="200" r="36" fill="{WHITE}" {STROKE} />',
                f'  <line x1="205" y1="200" x2="205" y2="178" {STROKE} />',
                f'  <line x1="205" y1="200" x2="224" y2="208" {STROKE} />',
                f'  <line x1="160" y1="242" x2="250" y2="242" {STROKE} />',
                # Right pan: cash stack
                banknote(388, 192, 92, 44, 0),
                f'  <line x1="390" y1="242" x2="480" y2="242" {STROKE} />',
            ]
        ),
        "compensate",
    ),
    "toeic-060": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Executive remuneration package: briefcase + banknotes + golden coins + trophy star
                f'  <rect x="176" y="138" width="168" height="134" rx="10" fill="{SLATE_DARK}" {STROKE} />',
                f'  <path d="M 228 138 V 114 H 292 V 138" fill="none" {STROKE} />',
                f'  <rect x="246" y="192" width="28" height="16" rx="3" fill="{GOLD}" />',
                banknote(364, 168, 110, 52, -8),
                coin_stack(422, 280, 6, 26, GOLD),
            ]
        ),
        "remuneration",
    ),
}
