"""Bespoke zero-text editorial SVG scenes: Topics 10-12 (34 words: toeic-109..144 minus 109, 115)."""

from __future__ import annotations

from scripts.svg_scenes.kit import (
    BG,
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
    x_badge,
)

SCENES_PART3: dict[str, str] = {
    # --- Topic 10: Technology & IT Workplace (toeic-110..120, skip 109 computer, 115 database) ---
    "toeic-110": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Sleek wide frameless display screen with clean geometric UI panes
                f'  <rect x="148" y="64" width="344" height="196" rx="12" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="164" y="80" width="312" height="164" rx="6" fill="{WHITE}" {STROKE_THIN} />',
                f'  <rect x="180" y="96" width="120" height="132" rx="4" fill="{SAGE_PALE}" />',
                f'  <rect x="314" y="96" width="146" height="60" rx="4" fill="{GOLD_PALE}" />',
                f'  <rect x="314" y="168" width="146" height="60" rx="4" fill="{GRAY_LIGHT}" />',
                f'  <rect x="296" y="260" width="48" height="28" fill="{SLATE}" {STROKE} />',
                f'  <rect x="256" y="286" width="128" height="10" rx="4" fill="{SLATE_DARK}" />',
            ]
        ),
        "screen",
    ),
    "toeic-111": wrap_svg(
        "\n".join(
            [
                ground_line(300),
                # Minimalist password input bar filled with masked dots + locked padlock
                f'  <rect x="144" y="148" width="352" height="72" rx="12" fill="{WHITE}" {STROKE} />',
                *[
                    f'  <circle cx="{x}" cy="184" r="10" fill="{INK}" />'
                    for x in (188, 224, 260, 296, 332, 368)
                ],
                f'  <path d="M 432 174 V 162 A 14 14 0 0 1 460 162 V 174" fill="none" stroke="{SAGE}" stroke-width="5" />',
                f'  <rect x="424" y="174" width="44" height="32" rx="6" fill="{SAGE}" {STROKE_THIN} />',
            ]
        ),
        "password",
    ),
    "toeic-112": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Browser/app software window with traffic dots, sidebar, and modular widget blocks
                f'  <rect x="150" y="64" width="340" height="222" rx="10" fill="{WHITE}" {STROKE} />',
                f'  <rect x="150" y="64" width="340" height="34" rx="10" fill="{GRAY_LIGHT}" {STROKE} />',
                f'  <circle cx="176" cy="81" r="6" fill="{CORAL}" />',
                f'  <circle cx="198" cy="81" r="6" fill="{GOLD}" />',
                f'  <circle cx="220" cy="81" r="6" fill="{SAGE}" />',
                f'  <rect x="166" y="114" width="72" height="154" rx="4" fill="{SAGE_PALE}" {STROKE_THIN} />',
                f'  <rect x="254" y="114" width="218" height="74" rx="6" fill="{GOLD_PALE}" {STROKE_THIN} />',
                f'  <rect x="254" y="202" width="102" height="66" rx="6" fill="{GRAY_LIGHT}" {STROKE_THIN} />',
                f'  <rect x="370" y="202" width="102" height="66" rx="6" fill="{SAGE_LIGHT}" {STROKE_THIN} />',
            ]
        ),
        "software",
    ),
    "toeic-113": wrap_svg(
        "\n".join(
            [
                # Connected network nodes radiating cleanly from a central router hub
                f'  <line x1="320" y1="180" x2="184" y2="96" stroke="{SLATE}" stroke-width="3.5" />',
                f'  <line x1="320" y1="180" x2="456" y2="96" stroke="{SLATE}" stroke-width="3.5" />',
                f'  <line x1="320" y1="180" x2="184" y2="264" stroke="{SLATE}" stroke-width="3.5" />',
                f'  <line x1="320" y1="180" x2="456" y2="264" stroke="{SLATE}" stroke-width="3.5" />',
                f'  <line x1="184" y1="96" x2="456" y2="96" stroke="{GRAY_MID}" stroke-width="2" stroke-dasharray="5 5" />',
                f'  <line x1="184" y1="264" x2="456" y2="264" stroke="{GRAY_MID}" stroke-width="2" stroke-dasharray="5 5" />',
                f'  <circle cx="320" cy="180" r="36" fill="{SAGE}" {STROKE} />',
                f'  <circle cx="184" cy="96" r="24" fill="{WHITE}" {STROKE} />',
                f'  <circle cx="456" cy="96" r="24" fill="{GOLD_LIGHT}" {STROKE} />',
                f'  <circle cx="184" cy="264" r="24" fill="{GOLD_LIGHT}" {STROKE} />',
                f'  <circle cx="456" cy="264" r="24" fill="{WHITE}" {STROKE} />',
            ]
        ),
        "network",
    ),
    "toeic-114": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Laptop with bold upward upgrade chevron + sparkling new version badge
                f'  <rect x="200" y="96" width="240" height="156" rx="10" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="216" y="112" width="208" height="124" rx="4" fill="{WHITE}" />',
                f'  <path d="M 164 252 H 476 L 456 276 H 184 Z" fill="{GRAY_MID}" {STROKE} />',
                f'  <polygon points="320,124 366,174 340,174 340,224 300,224 300,174 274,174" fill="{SAGE}" {STROKE} />',
            ]
        ),
        "upgrade",
    ),
    "toeic-116": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # USB plug fitting seamlessly into port with green check confirmation (compatible)
                f'  <rect x="138" y="148" width="128" height="68" rx="10" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="266" y="164" width="44" height="36" fill="{GRAY_MID}" {STROKE} />',
                f'  <rect x="330" y="148" width="172" height="68" rx="10" fill="{SAGE_PALE}" {STROKE} />',
                f'  <rect x="330" y="164" width="24" height="36" fill="{WHITE}" {STROKE_THIN} />',
                check_badge(446, 182, 24, SAGE),
            ]
        ),
        "compatible",
    ),
    "toeic-117": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Laptop duplicating files safely to external cloud + SSD backup drive
                f'  <rect x="148" y="148" width="136" height="94" rx="6" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="158" y="158" width="116" height="74" fill="{WHITE}" />',
                f'  <rect x="132" y="242" width="168" height="16" rx="4" fill="{GRAY_MID}" {STROKE} />',
                arrow_curved("M 294 180 Q 340 132 384 152", SAGE, "392,156 382,144 378,158"),
                # Cloud + external drive
                f'  <path d="M 402 184 H 488 A 26 26 0 0 0 482 134 A 36 36 0 0 0 412 126 A 24 24 0 0 0 402 184 Z" fill="{SAGE_PALE}" {STROKE} />',
                f'  <rect x="394" y="216" width="104" height="44" rx="8" fill="{GOLD_LIGHT}" {STROKE} />',
                f'  <circle cx="476" cy="238" r="6" fill="{SAGE}" />',
            ]
        ),
        "backup",
    ),
    "toeic-118": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Document transforming into shielded locked key vault (encrypt)
                paper_doc(156, 86, 124, 168, lines=4, accent=SLATE),
                arrow_curved("M 294 176 L 348 176", SAGE, "360,176 344,165 344,187"),
                f'  <path d="M 432 82 L 502 108 V 184 C 502 230 468 258 432 276 C 396 258 362 230 362 184 V 108 Z" fill="{SLATE_DARK}" {STROKE} />',
                f'  <path d="M 412 166 V 150 A 20 20 0 0 1 452 150 V 166" fill="none" stroke="{GOLD_LIGHT}" stroke-width="5" />',
                f'  <rect x="400" y="166" width="64" height="52" rx="6" fill="{GOLD}" {STROKE_THIN} />',
                f'  <circle cx="432" cy="190" r="6" fill="{INK}" />',
            ]
        ),
        "encrypt",
    ),
    "toeic-119": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Monitor displaying red bug/error icon being fixed by a wrench & green check
                f'  <rect x="174" y="72" width="260" height="178" rx="10" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="190" y="88" width="228" height="146" rx="4" fill="{WHITE}" />',
                x_badge(262, 160, 26, CORAL),
                arrow_curved("M 298 160 L 332 160", INK, "340,160 328,153 328,167"),
                check_badge(368, 160, 26, SAGE),
                f'  <rect x="282" y="250" width="44" height="28" fill="{SLATE}" {STROKE} />',
                f'  <rect x="246" y="276" width="116" height="10" rx="4" fill="{SLATE_DARK}" />',
            ]
        ),
        "troubleshoot",
    ),
    "toeic-120": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Narrow pipe vs wide high-speed data highway pipe carrying multiple glowing packets
                f'  <rect x="148" y="96" width="344" height="30" rx="15" fill="{GRAY_LIGHT}" {STROKE} />',
                f'  <circle cx="240" cy="111" r="8" fill="{CORAL}" />',
                f'  <rect x="148" y="166" width="344" height="92" rx="22" fill="{SAGE_PALE}" {STROKE} />',
                *[
                    f'  <rect x="{x}" y="{y}" width="44" height="14" rx="7" fill="{SAGE}" />'
                    for x, y in [
                        (184, 186),
                        (254, 186),
                        (324, 186),
                        (394, 186),
                        (214, 210),
                        (284, 210),
                        (354, 210),
                        (424, 210),
                        (184, 234),
                        (254, 234),
                        (324, 234),
                        (394, 234),
                    ]
                ],
            ]
        ),
        "bandwidth",
    ),
    # --- Topic 11: Customer Service & Retail (toeic-121..132) ---
    "toeic-121": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Classic serrated zig-zag paper store receipt strip
                f'  <path d="M 232 52 H 408 V 286 L 392 272 L 376 286 L 360 272 L 344 286 L 328 272 L 312 286 L 296 272 L 280 286 L 264 272 L 248 286 L 232 272 Z" fill="{WHITE}" {STROKE} />',
                f'  <line x1="256" y1="92" x2="384" y2="92" stroke="{SLATE_DARK}" stroke-width="6" stroke-linecap="round" />',
                *[
                    f'  <line x1="256" y1="{y}" x2="336" y2="{y}" stroke="{GRAY_MID}" stroke-width="4" stroke-linecap="round" />\n'
                    f'  <line x1="358" y1="{y}" x2="384" y2="{y}" stroke="{SLATE}" stroke-width="4" stroke-linecap="round" />'
                    for y in (130, 160, 190)
                ],
                f'  <line x1="256" y1="224" x2="384" y2="224" {STROKE_THIN} stroke-dasharray="4 4" />',
                f'  <line x1="256" y1="248" x2="320" y2="248" stroke="{SAGE}" stroke-width="7" stroke-linecap="round" />',
                f'  <line x1="350" y1="248" x2="384" y2="248" stroke="{SAGE}" stroke-width="7" stroke-linecap="round" />',
            ]
        ),
        "receipt",
    ),
    "toeic-122": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Angled coral retail price tag with crisp geometric % symbol (zero words)
                (
                    f'  <g transform="translate(320,178) rotate(-18)">\n'
                    f'    <polygon points="-110,-58 64,-58 118,0 64,58 -110,58" fill="{CORAL}" {STROKE} />\n'
                    f'    <circle cx="76" cy="0" r="11" fill="{BG}" {STROKE_THIN} />\n'
                    f'    <circle cx="-48" cy="-22" r="14" fill="none" stroke="{WHITE}" stroke-width="6" />\n'
                    f'    <circle cx="8" cy="22" r="14" fill="none" stroke="{WHITE}" stroke-width="6" />\n'
                    f'    <line x1="-54" y1="30" x2="14" y2="-30" stroke="{WHITE}" stroke-width="6" stroke-linecap="round" />\n'
                    f"  </g>"
                ),
            ]
        ),
        "discount",
    ),
    "toeic-123": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Cashier behind retail checkout counter with POS terminal & scanner
                person_bust(255, 148, SAGE, 1.0),
                f'  <rect x="148" y="206" width="344" height="86" rx="8" fill="{WHITE}" {STROKE} />',
                f'  <rect x="358" y="138" width="94" height="68" rx="6" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="370" y="150" width="70" height="44" rx="2" fill="{SAGE_PALE}" />',
                f'  <rect x="392" y="206" width="26" height="12" fill="{SLATE}" />',
            ]
        ),
        "cashier",
    ),
    "toeic-124": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Returned parcel box going left while green banknotes return right (refund)
                f'  <rect x="150" y="136" width="118" height="106" rx="8" fill="{GOLD_PALE}" {STROKE} />',
                banknote(372, 162, 118, 58, 0),
                arrow_curved("M 284 134 Q 324 98 364 134", CORAL, "276,140 290,138 282,126"),
                arrow_curved("M 278 242 Q 324 276 368 242", SAGE, "376,236 362,238 370,250"),
            ]
        ),
        "refund",
    ),
    "toeic-125": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Product box sheltered inside a large golden protective warranty shield with checkmark
                f'  <path d="M 320 48 L 444 92 V 188 C 444 248 386 280 320 300 C 254 280 196 248 196 188 V 92 Z" fill="{GOLD_PALE}" {STROKE} />',
                f'  <rect x="266" y="136" width="108" height="92" rx="8" fill="{WHITE}" {STROKE} />',
                check_badge(362, 214, 26, SAGE),
            ]
        ),
        "warranty",
    ),
    "toeic-126": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Small shirt/box swapping evenly with large shirt/box via circular exchange arrows
                f'  <rect x="156" y="156" width="96" height="92" rx="8" fill="{CORAL_PALE}" {STROKE} />',
                f'  <rect x="376" y="128" width="116" height="120" rx="8" fill="{SAGE_PALE}" {STROKE} />',
                arrow_curved("M 252 126 Q 316 80 374 114", SAGE, "382,118 372,106 368,120"),
                arrow_curved("M 374 268 Q 316 302 252 268", SLATE_DARK, "244,264 254,276 258,262"),
            ]
        ),
        "exchange",
    ),
    "toeic-127": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Clean retail display shelves stocked with assorted goods (bags, boxes, bottles)
                f'  <rect x="150" y="68" width="340" height="224" rx="8" fill="{WHITE}" {STROKE} />',
                f'  <line x1="150" y1="142" x2="490" y2="142" {STROKE} />',
                f'  <line x1="150" y1="216" x2="490" y2="216" {STROKE} />',
                # Shelf 1 goods
                f'  <rect x="180" y="92" width="54" height="50" rx="6" fill="{SAGE_LIGHT}" {STROKE_THIN} />',
                f'  <rect x="256" y="84" width="44" height="58" rx="6" fill="{GOLD_LIGHT}" {STROKE_THIN} />',
                f'  <rect x="322" y="96" width="60" height="46" rx="6" fill="{CORAL_LIGHT}" {STROKE_THIN} />',
                f'  <rect x="404" y="88" width="56" height="54" rx="6" fill="{SLATE}" {STROKE_THIN} />',
                # Shelf 2 goods
                f'  <rect x="186" y="164" width="64" height="52" rx="6" fill="{GOLD_PALE}" {STROKE_THIN} />',
                f'  <rect x="274" y="158" width="74" height="58" rx="6" fill="{SAGE_PALE}" {STROKE_THIN} />',
                f'  <rect x="372" y="168" width="84" height="48" rx="6" fill="{GRAY_MID}" {STROKE_THIN} />',
                # Shelf 3 goods
                f'  <rect x="190" y="236" width="120" height="54" rx="6" fill="{SAGE}" {STROKE_THIN} />',
                f'  <rect x="334" y="236" width="120" height="54" rx="6" fill="{GOLD}" {STROKE_THIN} />',
            ]
        ),
        "merchandise",
    ),
    "toeic-128": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Support agent with headset answering a crisp question-mark speech bubble
                person_bust(240, 190, SLATE, 1.1),
                # Headset arc
                f'  <path d="M 212 172 A 28 28 0 0 1 268 172" fill="none" stroke="{SAGE}" stroke-width="5" />',
                f'  <circle cx="212" cy="176" r="7" fill="{SAGE}" />',
                f'  <circle cx="268" cy="176" r="7" fill="{SAGE}" />',
                # Question mark bubble
                f'  <circle cx="408" cy="144" r="62" fill="{GOLD_PALE}" {STROKE} />',
                f'  <path d="M 390 124 C 390 106, 426 106, 426 126 C 426 140, 408 142, 408 156" fill="none" stroke="{INK}" stroke-width="7" stroke-linecap="round" />',
                f'  <circle cx="408" cy="174" r="5" fill="{INK}" />',
            ]
        ),
        "inquiry",
    ),
    "toeic-129": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Perforated gift voucher ticket with golden ribbon bow and star
                f'  <rect x="148" y="108" width="344" height="148" rx="12" fill="{GOLD_PALE}" {STROKE} />',
                f'  <circle cx="148" cy="182" r="18" fill="{BG}" {STROKE} />',
                f'  <circle cx="492" cy="182" r="18" fill="{BG}" {STROKE} />',
                f'  <line x1="382" y1="108" x2="382" y2="256" stroke="{GOLD}" stroke-width="3" stroke-dasharray="6 6" />',
                f'  <polygon points="264,140 274,166 302,166 280,182 288,208 264,192 240,208 248,182 226,166 254,166" fill="{GOLD}" {STROKE_THIN} />',
                f'  <rect x="414" y="150" width="44" height="64" rx="4" fill="{CORAL_PALE}" {STROKE_THIN} />',
                f'  <line x1="436" y1="150" x2="436" y2="214" stroke="{CORAL}" stroke-width="5" />',
                f'  <line x1="414" y1="182" x2="458" y2="182" stroke="{CORAL}" stroke-width="5" />',
            ]
        ),
        "voucher",
    ),
    "toeic-130": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Regular cafe patron seated comfortably at bistro table with coffee & heart/loyalty star
                person_bust(246, 174, SAGE, 1.05),
                f'  <rect x="308" y="216" width="164" height="14" rx="4" fill="{GOLD}" {STROKE} />',
                f'  <line x1="390" y1="230" x2="390" y2="296" {STROKE} />',
                f'  <rect x="356" y="168" width="42" height="48" rx="6" fill="{WHITE}" {STROKE} />',
                f'  <path d="M 398 180 H 410 A 10 10 0 0 1 410 202 H 398" fill="none" {STROKE} />',
                f'  <polygon points="444,92 451,108 469,108 455,118 460,134 444,124 428,134 433,118 419,108 437,108" fill="{GOLD}" {STROKE_THIN} />',
            ]
        ),
        "patron",
    ),
    "toeic-131": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Cracked smartphone/device with jagged break line and coral X badge (defective)
                f'  <rect x="242" y="64" width="156" height="224" rx="18" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="258" y="84" width="124" height="184" rx="6" fill="{CORAL_PALE}" />',
                f'  <polyline points="274,104 316,154 294,188 352,246" fill="none" stroke="{INK}" stroke-width="4" stroke-linecap="round" />',
                f'  <polyline points="316,154 358,136" fill="none" stroke="{INK}" stroke-width="3" />',
                x_badge(404, 102, 28, CORAL),
            ]
        ),
        "defective",
    ),
    "toeic-132": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Loyalty star points card converting via arrow into a wrapped gift reward (redemption)
                f'  <rect x="140" y="126" width="156" height="106" rx="10" fill="{SLATE_DARK}" {STROKE} />',
                f'  <polygon points="184,154 190,170 206,170 193,180 198,196 184,186 170,196 175,180 162,170 178,170" fill="{GOLD}" />',
                f'  <polygon points="246,154 252,170 268,170 255,180 260,196 246,186 232,196 237,180 224,170 240,170" fill="{GOLD}" />',
                arrow_curved("M 312 178 L 358 178", SAGE, "370,178 352,167 352,189"),
                f'  <rect x="386" y="138" width="114" height="114" rx="8" fill="{SAGE_PALE}" {STROKE} />',
                f'  <rect x="378" y="118" width="130" height="26" rx="6" fill="{SAGE}" {STROKE} />',
                f'  <rect x="432" y="118" width="22" height="134" fill="{CORAL}" {STROKE_THIN} />',
            ]
        ),
        "redemption",
    ),
    # --- Topic 12: Real Estate & Facilities (toeic-133..144) ---
    "toeic-133": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Modern glass commercial office tower building
                f'  <rect x="218" y="54" width="204" height="240" rx="6" fill="{WHITE}" {STROKE} />',
                f'  <rect x="218" y="54" width="204" height="24" rx="4" fill="{SLATE_DARK}" {STROKE} />',
                *[
                    f'  <rect x="{x}" y="{y}" width="34" height="28" rx="3" fill="{SAGE_PALE}" {STROKE_THIN} />'
                    for y in (96, 140, 184)
                    for x in (238, 286, 334, 376)
                    if x + 34 <= 410
                ],
                f'  <rect x="292" y="232" width="56" height="62" rx="4" fill="{SLATE_DARK}" {STROKE} />',
            ]
        ),
        "building",
    ),
    "toeic-134": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Bright minimalist office desk with monitor, chair, potted plant, and window
                f'  <rect x="392" y="64" width="100" height="118" rx="6" fill="{SAGE_PALE}" {STROKE} />',
                f'  <line x1="442" y1="64" x2="442" y2="182" {STROKE_THIN} />',
                f'  <line x1="392" y1="123" x2="492" y2="123" {STROKE_THIN} />',
                f'  <rect x="160" y="204" width="250" height="16" rx="4" fill="{GOLD_LIGHT}" {STROKE} />',
                f'  <line x1="184" y1="220" x2="184" y2="294" {STROKE} />',
                f'  <line x1="386" y1="220" x2="386" y2="294" {STROKE} />',
                f'  <rect x="214" y="132" width="110" height="64" rx="6" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="224" y="142" width="90" height="44" fill="{WHITE}" />',
                # Potted plant
                f'  <rect x="424" y="246" width="38" height="44" rx="4" fill="{CORAL_LIGHT}" {STROKE} />',
                f'  <ellipse cx="443" cy="226" rx="22" ry="26" fill="{SAGE}" {STROKE} />',
            ]
        ),
        "office",
    ),
    "toeic-135": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Small house/office space paired with monthly recurring coin payment & key
                f'  <polygon points="154,158 242,90 330,158" fill="{SAGE}" {STROKE} />',
                f'  <rect x="176" y="158" width="132" height="128" fill="{WHITE}" {STROKE} />',
                f'  <rect x="224" y="218" width="36" height="68" rx="4" fill="{GOLD_LIGHT}" {STROKE} />',
                coin_stack(418, 282, 7, 30, GOLD),
                arrow_curved("M 338 176 Q 378 136 416 168", SAGE, "424,174 416,160 408,172"),
            ]
        ),
        "rent",
    ),
    "toeic-136": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Property lease contract document paired directly with a large brass key
                paper_doc(180, 56, 178, 228, lines=5, accent=SAGE),
                f'  <circle cx="422" cy="144" r="34" fill="{GOLD_LIGHT}" {STROKE} />',
                f'  <circle cx="422" cy="144" r="14" fill="{BG}" {STROKE_THIN} />',
                f'  <rect x="414" y="178" width="16" height="96" rx="4" fill="{GOLD}" {STROKE} />',
                f'  <rect x="430" y="230" width="24" height="12" rx="2" fill="{GOLD}" {STROKE_THIN} />',
                f'  <rect x="430" y="252" width="18" height="12" rx="2" fill="{GOLD}" {STROKE_THIN} />',
            ]
        ),
        "lease",
    ),
    "toeic-137": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Tenant standing beside an open office/apartment door holding house key
                f'  <rect x="172" y="76" width="144" height="218" rx="6" fill="{GOLD_PALE}" {STROKE} />',
                f'  <circle cx="294" cy="192" r="7" fill="{SLATE_DARK}" />',
                person_bust(404, 180, SAGE, 1.08),
                f'  <circle cx="348" cy="212" r="12" fill="{GOLD}" {STROKE_THIN} />',
                f'  <line x1="360" y1="212" x2="384" y2="212" stroke="{GOLD}" stroke-width="5" />',
            ]
        ),
        "tenant",
    ),
    "toeic-138": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Building outline with wrench and gear servicing facility systems (maintenance)
                f'  <rect x="190" y="88" width="166" height="204" rx="6" fill="{WHITE}" {STROKE} />',
                f'  <rect x="220" y="118" width="40" height="36" fill="{GRAY_LIGHT}" {STROKE_THIN} />',
                f'  <rect x="284" y="118" width="40" height="36" fill="{GRAY_LIGHT}" {STROKE_THIN} />',
                f'  <rect x="220" y="174" width="40" height="36" fill="{GRAY_LIGHT}" {STROKE_THIN} />',
                f'  <rect x="284" y="174" width="40" height="36" fill="{GRAY_LIGHT}" {STROKE_THIN} />',
                # Wrench & screwdriver badge overlapping
                f'  <circle cx="404" cy="204" r="64" fill="{SAGE_PALE}" {STROKE} />',
                (
                    f'  <g transform="translate(404,204) rotate(-40)">\n'
                    f'    <rect x="-10" y="-44" width="20" height="88" rx="8" fill="{SLATE_DARK}" />\n'
                    f'    <circle cx="0" cy="-38" r="18" fill="{SLATE_DARK}" />\n'
                    f'    <rect x="-7" y="-54" width="14" height="18" fill="{SAGE_PALE}" />\n'
                    f"  </g>"
                ),
            ]
        ),
        "maintenance",
    ),
    "toeic-139": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Paint roller painting a fresh sage-green coat over an old gray wall (renovate)
                f'  <rect x="150" y="64" width="340" height="224" rx="8" fill="{GRAY_LIGHT}" {STROKE} />',
                f'  <rect x="150" y="64" width="196" height="224" rx="6" fill="{SAGE_PALE}" {STROKE_THIN} />',
                # Paint roller
                f'  <rect x="292" y="102" width="112" height="38" rx="10" fill="{SAGE}" {STROKE} />',
                f'  <path d="M 404 121 H 426 V 168 H 348 V 204" fill="none" {STROKE} />',
                f'  <rect x="336" y="204" width="24" height="66" rx="8" fill="{GOLD}" {STROKE} />',
            ]
        ),
        "renovate",
    ),
    "toeic-140": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Three clean utility icons side by side: electricity bolt + water drop + gas flame
                f'  <circle cx="204" cy="176" r="56" fill="{GOLD_PALE}" {STROKE} />',
                f'  <polygon points="212,136 184,182 204,182 196,218 228,170 206,170" fill="{GOLD}" {STROKE_THIN} />',
                f'  <circle cx="320" cy="176" r="56" fill="{SAGE_PALE}" {STROKE} />',
                f'  <path d="M 320 134 C 320 134, 348 172, 348 190 A 28 28 0 0 1 292 190 C 292 172, 320 134, 320 134 Z" fill="{SAGE}" {STROKE_THIN} />',
                f'  <circle cx="436" cy="176" r="56" fill="{CORAL_PALE}" {STROKE} />',
                f'  <path d="M 436 136 C 460 166, 464 198, 436 216 C 408 198, 412 166, 436 136 Z" fill="{CORAL}" {STROKE_THIN} />',
            ]
        ),
        "utility",
    ),
    "toeic-141": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Completely empty office room outline with dashed empty-desk placeholder (vacant)
                f'  <rect x="160" y="68" width="320" height="222" rx="8" fill="{WHITE}" {STROKE} />',
                f'  <line x1="160" y1="244" x2="212" y2="206" {STROKE_THIN} />',
                f'  <line x1="480" y1="244" x2="428" y2="206" {STROKE_THIN} />',
                f'  <line x1="212" y1="206" x2="428" y2="206" {STROKE_THIN} />',
                # Empty dashed chair/desk silhouette showing vacancy
                f'  <rect x="248" y="138" width="144" height="92" rx="8" fill="{GRAY_LIGHT}" stroke="{SLATE}" stroke-width="2.5" stroke-dasharray="8 6" />',
            ]
        ),
        "vacant",
    ),
    "toeic-142": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Corporate building + courtyard enclosed within a clear fenced property perimeter (premises)
                f'  <rect x="136" y="72" width="368" height="218" rx="14" fill="{SAGE_PALE}" stroke="{SAGE}" stroke-width="3.5" stroke-dasharray="10 6" />',
                f'  <rect x="234" y="102" width="172" height="162" rx="6" fill="{WHITE}" {STROKE} />',
                f'  <rect x="262" y="130" width="44" height="34" fill="{GOLD_PALE}" {STROKE_THIN} />',
                f'  <rect x="334" y="130" width="44" height="34" fill="{GOLD_PALE}" {STROKE_THIN} />',
                f'  <rect x="298" y="206" width="44" height="58" fill="{SLATE_DARK}" {STROKE_THIN} />',
                # Courtyard trees
                f'  <circle cx="186" cy="212" r="24" fill="{SAGE}" {STROKE_THIN} />',
                f'  <circle cx="454" cy="212" r="24" fill="{SAGE}" {STROKE_THIN} />',
            ]
        ),
        "premises",
    ),
    "toeic-143": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Office tower at dusk with 9 of 10 windows warmly lit gold showing high occupancy rate
                f'  <rect x="210" y="54" width="220" height="240" rx="8" fill="{SLATE_DARK}" {STROKE} />',
                *[
                    f'  <rect x="{x}" y="{y}" width="46" height="36" rx="4" fill="{GOLD_LIGHT if (x, y) != (360, 174) else SLATE}" {STROKE_THIN} />'
                    for y in (78, 126, 174, 222)
                    for x in (232, 296, 360)
                ],
            ]
        ),
        "occupancy",
    ),
    "toeic-144": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Commercial property house inspected by magnifying glass paired with price tag coins (appraise)
                f'  <polygon points="168,164 264,88 360,164" fill="{SLATE}" {STROKE} />',
                f'  <rect x="192" y="164" width="144" height="122" fill="{WHITE}" {STROKE} />',
                f'  <circle cx="348" cy="176" r="54" fill="{GOLD_PALE}" opacity="0.9" {STROKE} />',
                coin_stack(348, 200, 4, 20, GOLD),
                f'  <line x1="388" y1="216" x2="452" y2="278" stroke="{SLATE_DARK}" stroke-width="12" stroke-linecap="round" />',
            ]
        ),
        "appraise",
    ),
}
