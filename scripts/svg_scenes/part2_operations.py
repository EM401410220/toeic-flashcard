"""Bespoke zero-text editorial SVG scenes: Topics 6-9 (47 words: toeic-061..toeic-108 minus 074)."""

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
    SHADOW,
    SKIN,
    SLATE,
    SLATE_DARK,
    STROKE,
    STROKE_THIN,
    WHITE,
    arrow_curved,
    cardboard_box,
    check_badge,
    gear_shape,
    ground_line,
    paper_doc,
    person_bust,
    wrap_svg,
    x_badge,
)

SCENES_PART2: dict[str, str] = {
    # --- Topic 6: Business Meetings & Negotiations (toeic-061..072) ---
    "toeic-061": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Overhead oval conference table with 6 seats & notebooks around it
                f'  <ellipse cx="320" cy="180" rx="132" ry="72" fill="{GOLD_PALE}" {STROKE} />',
                f'  <circle cx="240" cy="86" r="20" fill="{SLATE}" {STROKE} />',
                f'  <circle cx="320" cy="76" r="20" fill="{SAGE}" {STROKE} />',
                f'  <circle cx="400" cy="86" r="20" fill="{SLATE}" {STROKE} />',
                f'  <circle cx="240" cy="274" r="20" fill="{SLATE}" {STROKE} />',
                f'  <circle cx="320" cy="284" r="20" fill="{GOLD}" {STROKE} />',
                f'  <circle cx="400" cy="274" r="20" fill="{SLATE}" {STROKE} />',
                f'  <rect x="276" y="156" width="88" height="48" rx="4" fill="{WHITE}" {STROKE_THIN} />',
            ]
        ),
        "meeting",
    ),
    "toeic-062": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                person_bust(198, 200, SAGE, 1.05),
                person_bust(442, 200, SLATE, 1.05),
                # Overlapping dialogue speech bubbles
                f'  <rect x="220" y="64" width="128" height="68" rx="14" fill="{SAGE_PALE}" {STROKE} />',
                f'  <polygon points="244,132 232,152 266,132" fill="{SAGE_PALE}" {STROKE} />',
                f'  <line x1="242" y1="88" x2="324" y2="88" stroke="{SAGE}" stroke-width="5" stroke-linecap="round" />',
                f'  <line x1="242" y1="108" x2="302" y2="108" stroke="{SAGE}" stroke-width="5" stroke-linecap="round" />',
                f'  <rect x="292" y="102" width="128" height="68" rx="14" fill="{WHITE}" {STROKE} />',
                f'  <polygon points="392,170 406,190 370,170" fill="{WHITE}" {STROKE} />',
                f'  <line x1="316" y1="126" x2="396" y2="126" stroke="{SLATE}" stroke-width="5" stroke-linecap="round" />',
                f'  <line x1="316" y1="146" x2="374" y2="146" stroke="{SLATE}" stroke-width="5" stroke-linecap="round" />',
            ]
        ),
        "discuss",
    ),
    "toeic-063": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Auditorium presentation screen + rows of seated people attending
                f'  <rect x="190" y="54" width="260" height="114" rx="6" fill="{WHITE}" {STROKE} />',
                f'  <rect x="220" y="84" width="84" height="58" rx="4" fill="{SAGE_PALE}" {STROKE_THIN} />',
                f'  <line x1="324" y1="96" x2="420" y2="96" stroke="{SLATE}" stroke-width="5" stroke-linecap="round" />',
                f'  <line x1="324" y1="118" x2="400" y2="118" stroke="{GRAY_MID}" stroke-width="5" stroke-linecap="round" />',
                *[
                    f'  <circle cx="{x}" cy="226" r="18" fill="{SLATE_DARK}" {STROKE_THIN} />\n'
                    f'  <path d="M {x - 26} 290 C {x - 26} 254, {x + 26} 254, {x + 26} 290 Z" fill="{col}" {STROKE} />'
                    for x, col in [(190, SLATE), (275, SAGE), (365, GOLD), (450, SLATE)]
                ],
            ]
        ),
        "attend",
    ),
    "toeic-064": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Structured numbered bullet agenda list with clock markers
                f'  <rect x="205" y="50" width="230" height="240" rx="10" fill="{WHITE}" {STROKE} />',
                f'  <rect x="205" y="50" width="230" height="36" rx="10" fill="{SLATE_DARK}" {STROKE} />',
                *[
                    f'  <circle cx="242" cy="{y}" r="11" fill="{col}" {STROKE_THIN} />\n'
                    f'  <line x1="268" y1="{y}" x2="404" y2="{y}" stroke="{INK}" stroke-width="5" stroke-linecap="round" />'
                    for y, col in [(120, SAGE), (168, GOLD), (216, SLATE), (260, CORAL)]
                ],
            ]
        ),
        "agenda",
    ),
    "toeic-065": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Conference lanyard visitor badge + welcome folder
                f'  <path d="M 274 40 L 320 108 L 366 40" fill="none" stroke="{CORAL}" stroke-width="8" stroke-linecap="round" />',
                f'  <rect x="220" y="102" width="200" height="184" rx="12" fill="{WHITE}" {STROKE} />',
                f'  <rect x="220" y="102" width="200" height="44" rx="10" fill="{SAGE}" {STROKE} />',
                f'  <circle cx="282" cy="202" r="24" fill="{SKIN}" {STROKE} />',
                f'  <path d="M 248 264 C 248 236, 316 236, 316 264 Z" fill="{SLATE_DARK}" {STROKE} />',
                f'  <line x1="330" y1="194" x2="396" y2="194" stroke="{INK}" stroke-width="6" stroke-linecap="round" />',
                f'  <line x1="330" y1="218" x2="382" y2="218" stroke="{GRAY_MID}" stroke-width="4" stroke-linecap="round" />',
                f'  <line x1="330" y1="240" x2="370" y2="240" stroke="{GRAY_MID}" stroke-width="4" stroke-linecap="round" />',
            ]
        ),
        "attendee",
    ),
    "toeic-066": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Calendar page with crossed-out earlier date and curved arrow jumping to later date
                f'  <rect x="170" y="66" width="300" height="220" rx="10" fill="{WHITE}" {STROKE} />',
                f'  <rect x="170" y="66" width="300" height="42" rx="10" fill="{SLATE_DARK}" {STROKE} />',
                x_badge(240, 174, 24, CORAL),
                f'  <circle cx="404" cy="222" r="24" fill="{SAGE}" {STROKE} />',
                arrow_curved("M 268 158 Q 348 124 394 188", GOLD, "398,196 398,180 385,186"),
            ]
        ),
        "postpone",
    ),
    "toeic-067": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Two people across a conference table with opposing offer bubbles converging
                person_bust(160, 195, SLATE_DARK, 1.0, tie=True),
                person_bust(480, 195, SAGE, 1.0, tie=True),
                f'  <rect x="218" y="220" width="204" height="62" rx="6" fill="{GOLD_PALE}" {STROKE} />',
                f'  <rect x="234" y="84" width="72" height="52" rx="10" fill="{WHITE}" {STROKE} />',
                f'  <rect x="334" y="84" width="72" height="52" rx="10" fill="{SAGE_PALE}" {STROKE} />',
                arrow_curved("M 310 100 L 328 100", INK, "332,100 322,95 322,105"),
                arrow_curved("M 330 120 L 312 120", INK, "308,120 318,115 318,125"),
            ]
        ),
        "negotiate",
    ),
    "toeic-068": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Bound spiral presentation proposal booklet with pie & bar charts on cover
                f'  <rect x="214" y="54" width="224" height="236" rx="8" fill="{SHADOW}" />',
                f'  <rect x="206" y="48" width="224" height="236" rx="8" fill="{WHITE}" {STROKE} />',
                f'  <rect x="206" y="48" width="28" height="236" rx="4" fill="{SAGE}" {STROKE} />',
                f'  <rect x="256" y="84" width="146" height="92" rx="6" fill="{SAGE_PALE}" {STROKE_THIN} />',
                f'  <rect x="278" y="138" width="22" height="28" fill="{SLATE}" />',
                f'  <rect x="314" y="120" width="22" height="46" fill="{SAGE}" />',
                f'  <rect x="350" y="98" width="22" height="68" fill="{GOLD}" />',
                f'  <line x1="256" y1="206" x2="400" y2="206" stroke="{INK}" stroke-width="6" stroke-linecap="round" />',
                f'  <line x1="256" y1="232" x2="368" y2="232" stroke="{GRAY_MID}" stroke-width="4" stroke-linecap="round" />',
            ]
        ),
        "proposal",
    ),
    "toeic-069": wrap_svg(
        "\n".join(
            [
                ground_line(300),
                # Two opposite directional arrows meeting cleanly in the exact center midpoint circle
                f'  <line x1="130" y1="176" x2="274" y2="176" stroke="{SLATE_DARK}" stroke-width="8" stroke-linecap="round" />',
                f'  <polygon points="292,176 266,158 266,194" fill="{SLATE_DARK}" />',
                f'  <line x1="510" y1="176" x2="366" y2="176" stroke="{CORAL}" stroke-width="8" stroke-linecap="round" />',
                f'  <polygon points="348,176 374,158 374,194" fill="{CORAL}" />',
                f'  <circle cx="320" cy="176" r="34" fill="{GOLD_LIGHT}" {STROKE} />',
                f'  <circle cx="320" cy="176" r="14" fill="{SAGE}" {STROKE_THIN} />',
            ]
        ),
        "compromise",
    ),
    "toeic-070": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Four people arranged around a central green checkmark circle (group consensus)
                check_badge(320, 176, 40, SAGE),
                person_bust(165, 118, SLATE, 0.7),
                person_bust(475, 118, SLATE, 0.7),
                person_bust(165, 240, GOLD, 0.7),
                person_bust(475, 240, GOLD, 0.7),
                f'  <line x1="215" y1="128" x2="276" y2="156" stroke="{SAGE}" stroke-width="3" stroke-dasharray="5 5" />',
                f'  <line x1="425" y1="128" x2="364" y2="156" stroke="{SAGE}" stroke-width="3" stroke-dasharray="5 5" />',
                f'  <line x1="215" y1="232" x2="276" y2="196" stroke="{SAGE}" stroke-width="3" stroke-dasharray="5 5" />',
                f'  <line x1="425" y1="232" x2="364" y2="196" stroke="{SAGE}" stroke-width="3" stroke-dasharray="5 5" />',
            ]
        ),
        "consensus",
    ),
    "toeic-071": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Wooden gavel striking sound block + closed laptop & paused clock (adjourn session)
                f'  <rect x="210" y="256" width="150" height="28" rx="6" fill="{GOLD}" {STROKE} />',
                (
                    f'  <g transform="translate(310,165) rotate(-28)">\n'
                    f'    <rect x="-52" y="-26" width="104" height="52" rx="8" fill="{SLATE_DARK}" {STROKE} />\n'
                    f'    <rect x="-8" y="26" width="16" height="118" rx="6" fill="{GOLD_LIGHT}" {STROKE} />\n'
                    f"  </g>"
                ),
                # Pause symbol badge
                f'  <circle cx="445" cy="145" r="32" fill="{CORAL_PALE}" {STROKE} />',
                f'  <rect x="433" y="131" width="9" height="28" rx="2" fill="{CORAL}" />',
                f'  <rect x="448" y="131" width="9" height="28" rx="2" fill="{CORAL}" />',
            ]
        ),
        "adjourn",
    ),
    "toeic-072": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Five hands all raised together in 100% unanimous green approval
                *[
                    f'  <g transform="translate({x},0)">\n'
                    f'    <rect x="-14" y="180" width="28" height="106" rx="12" fill="{SKIN}" {STROKE} />\n'
                    f'    <rect x="-20" y="132" width="40" height="62" rx="14" fill="{SKIN}" {STROKE} />\n'
                    f'    <circle cx="0" cy="84" r="18" fill="{SAGE}" {STROKE_THIN} />\n'
                    f'    <polyline points="-7,84 -2,90 8,78" fill="none" stroke="{WHITE}" stroke-width="3" />\n'
                    f"  </g>"
                    for x in (160, 240, 320, 400, 480)
                ],
            ]
        ),
        "unanimous",
    ),
    # --- Topic 7: Corporate Travel & Hospitality (toeic-073..084, skip 074 hotel) ---
    "toeic-073": wrap_svg(
        "\n".join(
            [
                # Clean commercial passenger airplane ascending diagonally over soft clouds
                f'  <ellipse cx="195" cy="252" rx="64" ry="22" fill="{WHITE}" {STROKE_THIN} />',
                f'  <ellipse cx="456" cy="238" rx="76" ry="24" fill="{WHITE}" {STROKE_THIN} />',
                (
                    f'  <g transform="translate(320,165) rotate(-18)">\n'
                    f'    <path d="M -135 0 C -135 -18, 95 -20, 145 0 C 95 20, -135 18, -135 0 Z" fill="{WHITE}" {STROKE} />\n'
                    f'    <polygon points="-15,-14 35,-14 -20,-84 -52,-84" fill="{SAGE_LIGHT}" {STROKE} />\n'
                    f'    <polygon points="-15,14 35,14 -20,84 -52,84" fill="{SAGE}" {STROKE} />\n'
                    f'    <polygon points="-110,-10 -80,-10 -120,-52 -136,-52" fill="{SLATE_DARK}" {STROKE} />\n'
                    f'    <circle cx="88" cy="-4" r="4" fill="{SLATE_DARK}" />\n'
                    f'    <circle cx="64" cy="-4" r="4" fill="{SLATE_DARK}" />\n'
                    f'    <circle cx="40" cy="-4" r="4" fill="{SLATE_DARK}" />\n'
                    f"  </g>"
                ),
            ]
        ),
        "flight",
    ),
    "toeic-075": wrap_svg(
        "\n".join(
            [
                ground_line(306),
                # Rolling hard-shell suitcase with extended telescopic handle & tag
                f'  <path d="M 284 118 V 58 H 356 V 118" fill="none" stroke="{SLATE_DARK}" stroke-width="6" stroke-linecap="round" />',
                f'  <rect x="276" y="48" width="88" height="16" rx="6" fill="{SLATE_DARK}" {STROKE_THIN} />',
                f'  <rect x="234" y="114" width="172" height="172" rx="18" fill="{SAGE}" {STROKE} />',
                f'  <line x1="276" y1="132" x2="276" y2="268" stroke="{SAGE_PALE}" stroke-width="5" stroke-linecap="round" />',
                f'  <line x1="320" y1="132" x2="320" y2="268" stroke="{SAGE_PALE}" stroke-width="5" stroke-linecap="round" />',
                f'  <line x1="364" y1="132" x2="364" y2="268" stroke="{SAGE_PALE}" stroke-width="5" stroke-linecap="round" />',
                f'  <circle cx="268" cy="296" r="12" fill="{SLATE_DARK}" {STROKE_THIN} />',
                f'  <circle cx="372" cy="296" r="12" fill="{SLATE_DARK}" {STROKE_THIN} />',
                f'  <rect x="406" y="148" width="38" height="24" rx="4" fill="{GOLD_LIGHT}" {STROKE_THIN} />',
            ]
        ),
        "luggage",
    ),
    "toeic-076": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Seated traveler holding passport & ticket beside a rolling suitcase
                person_bust(275, 168, SLATE, 1.1),
                f'  <rect x="336" y="182" width="44" height="58" rx="4" fill="{SAGE}" {STROKE} />',
                f'  <circle cx="358" cy="211" r="10" fill="none" stroke="{GOLD_LIGHT}" stroke-width="2" />',
                f'  <rect x="404" y="156" width="88" height="132" rx="12" fill="{GOLD_PALE}" {STROKE} />',
                f'  <path d="M 432 156 V 124 H 464 V 156" fill="none" {STROKE} />',
            ]
        ),
        "passenger",
    ),
    "toeic-077": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Hotel reception bell + tent card with green check reserved indicator
                f'  <path d="M 186 248 A 76 72 0 0 1 338 248 Z" fill="{GOLD_LIGHT}" {STROKE} />',
                f'  <rect x="174" y="248" width="176" height="20" rx="6" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="248" y="162" width="28" height="14" rx="4" fill="{GOLD}" {STROKE} />',
                # Tent card beside bell
                f'  <polygon points="366,268 416,136 492,268" fill="{WHITE}" {STROKE} />',
                check_badge(426, 218, 22, SAGE),
            ]
        ),
        "reservation",
    ),
    "toeic-078": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Perforated airline boarding pass ticket with airplane emblem and barcode stripes
                f'  <rect x="136" y="106" width="368" height="156" rx="12" fill="{WHITE}" {STROKE} />',
                f'  <rect x="136" y="106" width="368" height="38" rx="10" fill="{SAGE}" {STROKE} />',
                f'  <line x1="396" y1="106" x2="396" y2="262" stroke="{SLATE}" stroke-width="2.5" stroke-dasharray="6 6" />',
                # Airplane icon on left
                f'  <polygon points="215,186 268,186 238,162 224,162" fill="{SLATE_DARK}" />',
                f'  <polygon points="215,186 268,186 238,210 224,210" fill="{SLATE_DARK}" />',
                f'  <line x1="178" y1="186" x2="294" y2="186" stroke="{SLATE_DARK}" stroke-width="7" stroke-linecap="round" />',
                # Barcode stripes on stub
                *[
                    f'  <rect x="{x}" y="164" width="{w}" height="74" fill="{INK}" />'
                    for x, w in [
                        (416, 6),
                        (428, 3),
                        (436, 8),
                        (450, 4),
                        (460, 7),
                        (474, 4),
                        (484, 6),
                    ]
                ],
            ]
        ),
        "boarding",
    ),
    "toeic-079": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Folded travel map with dotted route connecting 3 numbered waypoint pins
                f'  <polygon points="150,96 260,72 260,264 150,288" fill="{SAGE_PALE}" {STROKE} />',
                f'  <polygon points="260,72 380,96 380,288 260,264" fill="{WHITE}" {STROKE} />',
                f'  <polygon points="380,96 490,72 490,264 380,288" fill="{GOLD_PALE}" {STROKE} />',
                f'  <path d="M 196 218 Q 270 116 320 184 T 444 138" fill="none" stroke="{CORAL}" stroke-width="4" stroke-dasharray="7 6" />',
                f'  <circle cx="196" cy="218" r="14" fill="{CORAL}" {STROKE} />',
                f'  <circle cx="320" cy="184" r="14" fill="{SAGE}" {STROKE} />',
                f'  <circle cx="444" cy="138" r="14" fill="{GOLD}" {STROKE} />',
            ]
        ),
        "itinerary",
    ),
    "toeic-080": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Grand conference auditorium stage with red curtains, podium, and location pin above
                f'  <rect x="148" y="96" width="344" height="192" rx="8" fill="{WHITE}" {STROKE} />',
                f'  <path d="M 148 96 H 215 Q 200 186 148 258 Z" fill="{CORAL}" {STROKE} />',
                f'  <path d="M 492 96 H 425 Q 440 186 492 258 Z" fill="{CORAL}" {STROKE} />',
                f'  <rect x="292" y="182" width="56" height="90" rx="4" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="282" y="174" width="76" height="14" rx="3" fill="{GOLD}" {STROKE_THIN} />',
                f'  <path d="M 320 42 C 296 42, 286 68, 320 108 C 354 68, 344 42, 320 42 Z" fill="{SAGE}" {STROKE} />',
                f'  <circle cx="320" cy="68" r="9" fill="{WHITE}" />',
            ]
        ),
        "venue",
    ),
    "toeic-081": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Airport shuttle minibus with curved route arrow connecting terminal & hotel
                f'  <path d="M 170 256 V 150 C 170 132, 184 122, 204 122 H 410 L 466 172 V 256 Z" fill="{WHITE}" {STROKE} />',
                f'  <rect x="170" y="210" width="296" height="22" fill="{SAGE}" />',
                f'  <rect x="192" y="142" width="54" height="48" rx="4" fill="{SAGE_PALE}" {STROKE_THIN} />',
                f'  <rect x="260" y="142" width="54" height="48" rx="4" fill="{SAGE_PALE}" {STROKE_THIN} />',
                f'  <rect x="328" y="142" width="54" height="48" rx="4" fill="{SAGE_PALE}" {STROKE_THIN} />',
                f'  <polygon points="396,142 410,142 452,180 396,180" fill="{SAGE_PALE}" {STROKE_THIN} />',
                f'  <circle cx="236" cy="264" r="24" fill="{SLATE_DARK}" {STROKE} />',
                f'  <circle cx="236" cy="264" r="10" fill="{WHITE}" />',
                f'  <circle cx="406" cy="264" r="24" fill="{SLATE_DARK}" {STROKE} />',
                f'  <circle cx="406" cy="264" r="10" fill="{WHITE}" />',
            ]
        ),
        "shuttle",
    ),
    "toeic-082": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Welcoming wide roof shelter comfortably housing 3 guests inside (accommodate)
                f'  <polygon points="138,144 320,58 502,144" fill="{SAGE}" {STROKE} />',
                f'  <rect x="166" y="144" width="308" height="148" fill="{WHITE}" {STROKE} />',
                person_bust(230, 212, SLATE, 0.78),
                person_bust(320, 212, GOLD, 0.78),
                person_bust(410, 212, SAGE, 0.78),
            ]
        ),
        "accommodate",
    ),
    "toeic-083": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Hotel breakfast tray with coffee cup + croissant + tied gift bow (complimentary)
                f'  <rect x="155" y="256" width="330" height="22" rx="10" fill="{SLATE_DARK}" {STROKE} />',
                # Coffee cup
                f'  <rect x="206" y="176" width="76" height="80" rx="8" fill="{WHITE}" {STROKE} />',
                f'  <path d="M 282 194 H 302 A 16 16 0 0 1 302 232 H 282" fill="none" {STROKE} />',
                f'  <path d="M 232 140 Q 242 154 232 166" fill="none" stroke="{GOLD}" stroke-width="3" />',
                f'  <path d="M 256 136 Q 266 150 256 164" fill="none" stroke="{GOLD}" stroke-width="3" />',
                # Croissant + red gift ribbon
                f'  <path d="M 332 248 Q 392 174 452 248 Q 392 232 332 248 Z" fill="{GOLD_LIGHT}" {STROKE} />',
                f'  <circle cx="392" cy="128" r="24" fill="{CORAL_PALE}" {STROKE} />',
                f'  <path d="M 392 104 L 392 152 M 368 128 L 416 128" stroke="{CORAL}" stroke-width="5" />',
            ]
        ),
        "complimentary",
    ),
    "toeic-084": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Uniformed hotel concierge behind desk with golden crossed keys emblem
                person_bust(320, 146, SLATE_DARK, 1.05, tie=True),
                f'  <rect x="164" y="206" width="312" height="88" rx="8" fill="{GOLD_PALE}" {STROKE} />',
                f'  <rect x="154" y="196" width="332" height="18" rx="4" fill="{GOLD}" {STROKE} />',
                # Key emblem on desk front
                f'  <circle cx="300" cy="248" r="14" fill="none" stroke="{SLATE_DARK}" stroke-width="4" />',
                f'  <line x1="314" y1="248" x2="352" y2="248" stroke="{SLATE_DARK}" stroke-width="4" />',
                f'  <line x1="340" y1="248" x2="340" y2="260" stroke="{SLATE_DARK}" stroke-width="4" />',
            ]
        ),
        "concierge",
    ),
    # --- Topic 8: Logistics, Shipping & Supply Chain (toeic-085..096) ---
    "toeic-085": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Delivery van parked beside stacked doorstep parcel boxes
                f'  <path d="M 164 256 V 136 H 352 V 256 Z" fill="{WHITE}" {STROKE} />',
                f'  <path d="M 352 162 H 426 L 464 206 V 256 H 352 Z" fill="{SAGE}" {STROKE} />',
                f'  <polygon points="368,176 418,176 444,206 368,206" fill="{SAGE_PALE}" {STROKE_THIN} />',
                f'  <circle cx="228" cy="264" r="24" fill="{SLATE_DARK}" {STROKE} />',
                f'  <circle cx="228" cy="264" r="10" fill="{WHITE}" />',
                f'  <circle cx="410" cy="264" r="24" fill="{SLATE_DARK}" {STROKE} />',
                f'  <circle cx="410" cy="264" r="10" fill="{WHITE}" />',
                cardboard_box(205, 160, 88, 74, GOLD),
            ]
        ),
        "delivery",
    ),
    "toeic-086": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Centered canonical sealed brown cardboard parcel box with shipping tape & barcode
                cardboard_box(225, 108, 190, 174, GOLD),
            ]
        ),
        "package",
    ),
    "toeic-087": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Large heavy freight semi-truck trailer
                f'  <rect x="130" y="106" width="260" height="148" rx="6" fill="{GRAY_LIGHT}" {STROKE} />',
                f'  <line x1="130" y1="226" x2="390" y2="226" stroke="{SAGE}" stroke-width="8" />',
                f'  <path d="M 402 254 V 144 H 472 L 504 190 V 254 Z" fill="{CORAL}" {STROKE} />',
                f'  <polygon points="418,158 462,158 486,192 418,192" fill="{WHITE}" {STROKE_THIN} />',
                f'  <circle cx="195" cy="264" r="24" fill="{SLATE_DARK}" {STROKE} />',
                f'  <circle cx="255" cy="264" r="24" fill="{SLATE_DARK}" {STROKE} />',
                f'  <circle cx="458" cy="264" r="24" fill="{SLATE_DARK}" {STROKE} />',
            ]
        ),
        "truck",
    ),
    "toeic-088": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Container cargo ship carrying stacked colorful shipping containers on waves
                f'  <polygon points="145,224 495,224 462,286 178,286" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="192" y="176" width="76" height="48" fill="{CORAL}" {STROKE} />',
                f'  <rect x="272" y="176" width="76" height="48" fill="{SAGE}" {STROKE} />',
                f'  <rect x="352" y="176" width="76" height="48" fill="{GOLD}" {STROKE} />',
                f'  <rect x="232" y="128" width="76" height="48" fill="{GOLD_LIGHT}" {STROKE} />',
                f'  <rect x="312" y="128" width="76" height="48" fill="{SLATE}" {STROKE} />',
                f'  <rect x="428" y="120" width="38" height="104" fill="{WHITE}" {STROKE} />',
                f'  <path d="M 120 296 Q 160 282 200 296 T 280 296 T 360 296 T 440 296 T 520 296" fill="none" stroke="{SAGE}" stroke-width="3.5" />',
            ]
        ),
        "shipment",
    ),
    "toeic-089": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Tall industrial warehouse structure with open loading bay & stacked pallet racks
                f'  <polygon points="140,126 320,62 500,126" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="160" y="126" width="320" height="168" fill="{WHITE}" {STROKE} />',
                f'  <rect x="206" y="164" width="228" height="130" fill="{GRAY_LIGHT}" {STROKE} />',
                cardboard_box(224, 224, 60, 62, GOLD),
                cardboard_box(292, 224, 60, 62, GOLD),
                cardboard_box(360, 224, 60, 62, GOLD),
                cardboard_box(258, 166, 60, 58, GOLD),
                cardboard_box(326, 166, 60, 58, GOLD),
            ]
        ),
        "warehouse",
    ),
    "toeic-090": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Factory supplier on left shipping raw materials arrow -> retail store on right
                f'  <rect x="134" y="148" width="128" height="136" rx="4" fill="{SLATE}" {STROKE} />',
                f'  <polygon points="134,148 176,112 176,148 220,112 220,148 262,112 262,148" fill="{SLATE_DARK}" {STROKE} />',
                arrow_curved("M 278 206 L 352 206", SAGE, "364,206 346,195 346,217"),
                cardboard_box(286, 126, 68, 56, GOLD),
                f'  <rect x="378" y="156" width="128" height="128" rx="6" fill="{WHITE}" {STROKE} />',
                f'  <rect x="368" y="132" width="148" height="32" rx="4" fill="{SAGE}" {STROKE} />',
            ]
        ),
        "supplier",
    ),
    "toeic-091": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Metal warehouse rack of counted boxes + handheld barcode scanner laser beam
                f'  <rect x="160" y="76" width="212" height="214" fill="none" {STROKE} />',
                f'  <line x1="160" y1="148" x2="372" y2="148" {STROKE} />',
                f'  <line x1="160" y1="220" x2="372" y2="220" {STROKE} />',
                cardboard_box(176, 90, 54, 52, GOLD),
                cardboard_box(242, 90, 54, 52, GOLD),
                cardboard_box(176, 162, 54, 52, GOLD),
                cardboard_box(242, 162, 54, 52, GOLD),
                cardboard_box(306, 162, 54, 52, GOLD),
                # Scanner + red laser
                f'  <polygon points="366,184 440,162 440,206" fill="{CORAL}" opacity="0.28" />',
                f'  <rect x="436" y="160" width="46" height="34" rx="6" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="454" y="194" width="20" height="58" rx="6" fill="{SLATE}" {STROKE} />',
            ]
        ),
        "inventory",
    ),
    "toeic-092": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Heavy cargo crate being hoisted by overhead industrial crane hook
                f'  <line x1="320" y1="32" x2="320" y2="112" stroke="{SLATE_DARK}" stroke-width="5" />',
                f'  <path d="M 320 112 A 16 16 0 1 1 304 128" fill="none" stroke="{GOLD}" stroke-width="6" stroke-linecap="round" />',
                f'  <line x1="312" y1="138" x2="215" y2="180" {STROKE_THIN} />',
                f'  <line x1="312" y1="138" x2="425" y2="180" {STROKE_THIN} />',
                f'  <rect x="200" y="180" width="240" height="106" rx="6" fill="{CORAL}" {STROKE} />',
                *[
                    f'  <line x1="{x}" y1="194" x2="{x}" y2="272" stroke="{CORAL_PALE}" stroke-width="5" />'
                    for x in range(226, 426, 26)
                ],
            ]
        ),
        "freight",
    ),
    "toeic-093": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Parcel speeding off conveyor belt with bold outgoing green dispatch arrow
                f'  <rect x="130" y="236" width="380" height="34" rx="17" fill="{SLATE_DARK}" {STROKE} />',
                *[
                    f'  <circle cx="{x}" cy="253" r="9" fill="{WHITE}" />'
                    for x in (162, 224, 286, 348, 410, 472)
                ],
                cardboard_box(225, 142, 110, 88, GOLD),
                arrow_curved("M 360 184 L 478 184", SAGE, "494,184 470,170 470,198"),
            ]
        ),
        "dispatch",
    ),
    "toeic-094": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Purchase order clipboard + shopping cart filled with industrial raw material coils/boxes
                paper_doc(154, 86, 118, 160, lines=4, accent=SAGE),
                f'  <path d="M 304 122 H 338 L 364 232 H 474 L 496 154 H 346" fill="none" {STROKE} />',
                cardboard_box(366, 134, 52, 46, GOLD),
                cardboard_box(422, 146, 50, 44, GOLD),
                f'  <circle cx="382" cy="264" r="16" fill="{SLATE_DARK}" {STROKE} />',
                f'  <circle cx="458" cy="264" r="16" fill="{SLATE_DARK}" {STROKE} />',
            ]
        ),
        "procure",
    ),
    "toeic-095": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Wooden shipping pallet holding neat batch of 4 tied consignment crates + manifest tag
                f'  <rect x="168" y="262" width="304" height="24" rx="3" fill="{GOLD}" {STROKE} />',
                cardboard_box(188, 174, 124, 84, SAGE),
                cardboard_box(324, 174, 124, 84, SAGE),
                cardboard_box(256, 94, 124, 80, GOLD),
            ]
        ),
        "consignment",
    ),
    "toeic-096": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Customs border barrier gate + globe + official green clearance stamp on crate
                cardboard_box(176, 168, 128, 116, GOLD),
                check_badge(284, 176, 24, SAGE),
                f'  <rect x="366" y="138" width="24" height="154" rx="4" fill="{SLATE_DARK}" {STROKE} />',
                f'  <line x1="378" y1="158" x2="496" y2="108" stroke="{CORAL}" stroke-width="10" stroke-linecap="round" />',
                f'  <circle cx="458" cy="218" r="38" fill="{SAGE_PALE}" {STROKE} />',
                f'  <line x1="420" y1="218" x2="496" y2="218" stroke="{SAGE}" stroke-width="2" />',
                f'  <ellipse cx="458" cy="218" rx="18" ry="38" fill="none" stroke="{SAGE}" stroke-width="2" />',
            ]
        ),
        "customs",
    ),
    # --- Topic 9: Manufacturing & Operations (toeic-097..108) ---
    "toeic-097": wrap_svg(
        "\n".join(
            [
                ground_line(304),
                # Sawtooth-roof industrial factory building with smokestacks and gentle steam puffs
                f'  <rect x="412" y="76" width="32" height="106" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="456" y="96" width="28" height="86" fill="{SLATE}" {STROKE} />',
                f'  <circle cx="434" cy="54" r="14" fill="{GRAY_MID}" />',
                f'  <circle cx="460" cy="46" r="18" fill="{GRAY_LIGHT}" />',
                f'  <polygon points="154,182 234,126 234,182 314,126 314,182 394,126 394,182 486,182 486,294 154,294" fill="{WHITE}" {STROKE} />',
                *[
                    f'  <rect x="{x}" y="210" width="36" height="44" rx="3" fill="{GOLD_PALE}" {STROKE_THIN} />'
                    for x in (184, 240, 296, 352, 412)
                ],
            ]
        ),
        "factory",
    ),
    "toeic-098": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Industrial heavy machine body with interlocking gears and control dial
                f'  <rect x="176" y="96" width="288" height="190" rx="12" fill="{SLATE}" {STROKE} />',
                f'  <rect x="200" y="120" width="164" height="142" rx="8" fill="{WHITE}" {STROKE} />',
                gear_shape(262, 192, 38, 14, GOLD_LIGHT),
                gear_shape(320, 162, 26, 10, SAGE_LIGHT),
                f'  <circle cx="412" cy="154" r="18" fill="{SAGE}" {STROKE} />',
                f'  <circle cx="412" cy="212" r="18" fill="{CORAL}" {STROKE} />',
            ]
        ),
        "machine",
    ),
    "toeic-099": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Crossed wrench and screwdriver repairing a mechanical gear
                gear_shape(320, 178, 72, 28, GRAY_LIGHT),
                (
                    f'  <g transform="translate(320,178) rotate(-42)">\n'
                    f'    <rect x="-12" y="-110" width="24" height="220" rx="10" fill="{SLATE_DARK}" {STROKE} />\n'
                    f'    <circle cx="0" cy="-102" r="24" fill="{SLATE_DARK}" {STROKE} />\n'
                    f'    <rect x="-10" y="-124" width="20" height="24" fill="{BG}" />\n'
                    f"  </g>"
                ),
                (
                    f'  <g transform="translate(320,178) rotate(42)">\n'
                    f'    <rect x="-6" y="-108" width="12" height="130" rx="4" fill="{GRAY_MID}" {STROKE} />\n'
                    f'    <rect x="-14" y="18" width="28" height="92" rx="10" fill="{CORAL}" {STROKE} />\n'
                    f"  </g>"
                ),
            ]
        ),
        "repair",
    ),
    "toeic-100": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Mechanical components snapping cleanly together along dotted assembly guides
                f'  <rect x="260" y="152" width="120" height="100" rx="8" fill="{SAGE_PALE}" {STROKE} />',
                f'  <rect x="276" y="70" width="88" height="44" rx="6" fill="{GOLD_LIGHT}" {STROKE} />',
                f'  <rect x="140" y="176" width="68" height="52" rx="6" fill="{SLATE}" {STROKE} />',
                f'  <rect x="432" y="176" width="68" height="52" rx="6" fill="{SLATE}" {STROKE} />',
                arrow_curved("M 320 120 L 320 142", SAGE, "320,148 313,136 327,136"),
                arrow_curved("M 216 202 L 248 202", SAGE, "256,202 244,195 244,209"),
                arrow_curved("M 424 202 L 392 202", SAGE, "384,202 396,195 396,209"),
            ]
        ),
        "assemble",
    ),
    "toeic-101": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Magnifying glass closely inspecting a finished product box with green quality check
                cardboard_box(226, 134, 148, 132, GOLD),
                f'  <circle cx="352" cy="176" r="56" fill="{WHITE}" opacity="0.88" {STROKE} />',
                check_badge(352, 176, 30, SAGE),
                f'  <line x1="392" y1="216" x2="452" y2="276" stroke="{SLATE_DARK}" stroke-width="12" stroke-linecap="round" />',
            ]
        ),
        "inspect",
    ),
    "toeic-102": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Safety hard hat + protective goggles + industrial wrench (equipment)
                f'  <path d="M 186 218 A 96 86 0 0 1 378 218 Z" fill="{GOLD}" {STROKE} />',
                f'  <rect x="166" y="216" width="232" height="22" rx="8" fill="{GOLD_LIGHT}" {STROKE} />',
                f'  <rect x="266" y="128" width="32" height="88" rx="6" fill="{GOLD_LIGHT}" {STROKE_THIN} />',
                # Safety goggles beside helmet
                f'  <rect x="394" y="206" width="96" height="44" rx="18" fill="{SAGE_PALE}" {STROKE} />',
                f'  <line x1="442" y1="206" x2="442" y2="250" {STROKE} />',
            ]
        ),
        "equipment",
    ),
    "toeic-103": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Row of 3 pristine green gears vs 1 cracked coral gear with warning crack (defect)
                gear_shape(185, 195, 42, 16, SAGE_LIGHT),
                gear_shape(320, 195, 42, 16, SAGE_LIGHT),
                gear_shape(455, 195, 42, 16, CORAL_LIGHT),
                f'  <polyline points="442,162 456,184 446,204 466,228" fill="none" stroke="{INK}" stroke-width="3.5" stroke-linecap="round" />',
                x_badge(455, 114, 22, CORAL),
            ]
        ),
        "defect",
    ),
    "toeic-104": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Wireframe dashed cube blueprint on left -> solid 3D prototype model on right
                f'  <rect x="150" y="136" width="110" height="110" rx="6" fill="none" stroke="{SLATE}" stroke-width="3" stroke-dasharray="7 5" />',
                f'  <rect x="178" y="108" width="110" height="110" rx="6" fill="none" stroke="{SLATE}" stroke-width="3" stroke-dasharray="7 5" />',
                arrow_curved("M 304 182 L 352 182", GOLD, "364,182 346,171 346,193"),
                f'  <rect x="380" y="136" width="110" height="110" rx="6" fill="{SAGE_LIGHT}" {STROKE} />',
                f'  <polygon points="380,136 408,108 518,108 490,136" fill="{SAGE_PALE}" {STROKE} />',
                f'  <polygon points="490,136 518,108 518,218 490,246" fill="{SAGE}" {STROKE} />',
            ]
        ),
        "prototype",
    ),
    "toeic-105": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Factory chute outputting a steady stream of identical finished products on conveyor
                f'  <rect x="130" y="114" width="108" height="170" rx="6" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="238" y="236" width="272" height="32" rx="16" fill="{SLATE}" {STROKE} />',
                *[
                    f'  <rect x="{x}" y="172" width="48" height="60" rx="6" fill="{SAGE_LIGHT}" {STROKE} />'
                    for x in (264, 330, 396, 462)
                ],
                arrow_curved("M 272 136 L 478 136", GOLD, "492,136 472,124 472,148"),
            ]
        ),
        "output",
    ),
    "toeic-106": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Technical blueprint sheet with precise dimension caliper arrows
                f'  <rect x="150" y="62" width="340" height="224" rx="8" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="228" y="116" width="184" height="110" rx="4" fill="none" stroke="{WHITE}" stroke-width="2.5" />',
                f'  <circle cx="320" cy="171" r="32" fill="none" stroke="{GOLD_LIGHT}" stroke-width="2.5" stroke-dasharray="5 4" />',
                # Dimension arrows
                f'  <line x1="228" y1="92" x2="412" y2="92" stroke="{GOLD_LIGHT}" stroke-width="2" />',
                f'  <line x1="228" y1="84" x2="228" y2="100" stroke="{GOLD_LIGHT}" stroke-width="2" />',
                f'  <line x1="412" y1="84" x2="412" y2="100" stroke="{GOLD_LIGHT}" stroke-width="2" />',
                f'  <line x1="436" y1="116" x2="436" y2="226" stroke="{GOLD_LIGHT}" stroke-width="2" />',
                f'  <line x1="428" y1="116" x2="444" y2="116" stroke="{GOLD_LIGHT}" stroke-width="2" />',
                f'  <line x1="428" y1="226" x2="444" y2="226" stroke="{GOLD_LIGHT}" stroke-width="2" />',
            ]
        ),
        "specification",
    ),
    "toeic-107": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Jammed machine gear emitting sparks and a red warning triangle
                gear_shape(284, 198, 66, 26, GRAY_MID),
                f'  <polygon points="396,86 462,196 330,196" fill="{CORAL}" {STROKE} />',
                f'  <line x1="396" y1="122" x2="396" y2="156" stroke="{WHITE}" stroke-width="6" stroke-linecap="round" />',
                f'  <circle cx="396" cy="174" r="4.5" fill="{WHITE}" />',
                # Sparks
                f'  <polyline points="212,116 232,134 218,144 238,158" fill="none" stroke="{GOLD}" stroke-width="3.5" stroke-linecap="round" />',
            ]
        ),
        "malfunction",
    ),
    "toeic-108": wrap_svg(
        "\n".join(
            [
                ground_line(302),
                # Precision gauge dial with needle tuned squarely onto the green center calibration zone
                f'  <path d="M 190 250 A 130 130 0 0 1 450 250 Z" fill="{WHITE}" {STROKE} />',
                f'  <path d="M 278 128 A 130 130 0 0 1 362 128 L 320 250 Z" fill="{SAGE_PALE}" />',
                f'  <line x1="320" y1="250" x2="320" y2="128" stroke="{SAGE}" stroke-width="6" stroke-linecap="round" />',
                f'  <circle cx="320" cy="250" r="18" fill="{SLATE_DARK}" {STROKE} />',
                f'  <circle cx="320" cy="250" r="7" fill="{GOLD}" />',
            ]
        ),
        "calibrate",
    ),
}
