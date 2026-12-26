"""Download, resize, and compress local WebP illustrations with zero-text editorial SVG fallback."""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import re
import sys
import threading
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

import requests
from PIL import Image, UnidentifiedImageError

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from scripts.build_dataset import DEFAULT_CSV_OUT, DEFAULT_JSON_OUT, export_dataset
from scripts.svg_scenes.kit import (
    CORAL,
    CORAL_PALE,
    GOLD,
    GOLD_LIGHT,
    GOLD_PALE,
    GRAY_MID,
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
    cardboard_box,
    check_badge,
    coin_stack,
    gear_shape,
    ground_line,
    paper_doc,
    person_bust,
    wrap_svg,
)

DEFAULT_PUBLIC_DIR = PROJECT_ROOT / "public"

USER_AGENT = (
    "TOEICFlashcardMinimalApp/1.0 "
    "(https://localhost/toeic-flashcard; contact@toeic-flashcard.local) "
    "python-requests"
)

OPENVERSE_API_URL = "https://api.openverse.org/v1/images/"
WIKIMEDIA_API_URL = "https://commons.wikimedia.org/w/api.php"

TOPIC_FALLBACK_KEYWORDS: dict[str, str] = {
    "Contracts & Legal": "contract document pen signature",
    "Marketing & Sales": "marketing presentation retail chart",
    "Office & Administration": "modern office desk documents",
    "Human Resources & Recruitment": "job interview office handshake",
    "Finance, Banking & Accounting": "accounting calculator financial report",
    "Business Meetings & Negotiations": "conference room business meeting",
    "Corporate Travel & Hospitality": "airport terminal suitcase hotel",
    "Logistics, Shipping & Supply Chain": "warehouse cargo boxes forklift",
    "Manufacturing & Operations": "industrial factory assembly machine",
    "Technology & IT Workplace": "computer monitor server laptop",
    "Customer Service & Retail": "retail store counter shopping",
    "Real Estate & Facilities": "commercial office building architecture",
}


def build_topic_fallback_query(topic: str) -> str:
    """Build a concise topic-level fallback visual query."""
    if topic in TOPIC_FALLBACK_KEYWORDS:
        return TOPIC_FALLBACK_KEYWORDS[topic]
    words = [w.lower() for w in re.findall(r"[A-Za-z]+", topic) if len(w) > 2]
    return " ".join(words[:3]) + " office" if words else "business office desk"


def convert_bytes_to_webp(
    raw_bytes: bytes,
    output_path: Path,
    *,
    max_width: int = 640,
    target_max_bytes: int = 80 * 1024,
    initial_quality: int = 78,
) -> None:
    """Validate raster bytes, resize max width to 640px preserving aspect ratio, and save <target_max_bytes WebP."""
    with Image.open(io.BytesIO(raw_bytes)) as opened:
        opened.load()
        if opened.width < 64 or opened.height < 64:
            raise ValueError(f"Image too small ({opened.width}x{opened.height}).")

        if opened.mode in ("RGBA", "LA") or (opened.mode == "P" and "transparency" in opened.info):
            rgba = opened.convert("RGBA")
            canvas = Image.new("RGB", rgba.size, (255, 255, 255))
            canvas.paste(rgba, mask=rgba.split()[3])
            img = canvas
        else:
            img = opened.convert("RGB")

    if img.width > max_width:
        new_height = max(1, round(img.height * (max_width / img.width)))
        img = img.resize((max_width, new_height), Image.Resampling.LANCZOS)

    if img.height > 640:
        new_width = max(1, round(img.width * (640 / img.height)))
        img = img.resize((new_width, 640), Image.Resampling.LANCZOS)

    qualities: list[int] = [initial_quality]
    for q in (75, 68, 60, 52, 42, 32, 22, 14):
        if q < initial_quality and q not in qualities:
            qualities.append(q)

    smallest_len: int | None = None
    current_img = img
    for scale_step in range(8):
        if scale_step > 0:
            scaled_w = max(64, round(current_img.width * 0.85))
            scaled_h = max(64, round(current_img.height * 0.85))
            if scaled_w == current_img.width and scaled_h == current_img.height:
                break
            current_img = current_img.resize((scaled_w, scaled_h), Image.Resampling.LANCZOS)

        for quality in qualities:
            buf = io.BytesIO()
            current_img.save(buf, format="WEBP", quality=quality, method=4)
            candidate = buf.getvalue()
            if smallest_len is None or len(candidate) < smallest_len:
                smallest_len = len(candidate)
            if len(candidate) < target_max_bytes:
                output_path.parent.mkdir(parents=True, exist_ok=True)
                output_path.write_bytes(candidate)
                return

    raise ValueError(
        f"Unable to compress WebP strictly below {target_max_bytes} bytes "
        f"(smallest={smallest_len} bytes)."
    )


def generate_fallback_svg(word: str, topic: str, output_path: Path) -> None:
    """Create a zero-text 16:9 minimalist editorial illustration tailored to the topic & concept."""
    digest = int(hashlib.sha256(f"{topic}:{word}".encode()).hexdigest()[:8], 16)
    variant = digest % 3
    accents = [SAGE, GOLD, CORAL]
    pales = [SAGE_PALE, GOLD_PALE, CORAL_PALE]
    accent = accents[variant]
    pale = pales[variant]

    if topic == "Contracts & Legal":
        body = "\n".join(
            [
                ground_line(300),
                paper_doc(190, 68, 168, 212, lines=6, accent=accent, rotate=-3 if variant else 2),
                f'  <circle cx="338" cy="242" r="24" fill="{GOLD_PALE}" {STROKE} />',
                f'  <polygon points="326,262 338,292 350,262" fill="{CORAL}" {STROKE_THIN} />',
                f'  <path d="M 380 120 L 456 218 L 444 228 L 368 130 Z" fill="{SLATE_DARK}" {STROKE} />',
                check_badge(454, 114, 22, accent),
            ]
        )
    elif topic == "Finance, Banking & Accounting":
        body = "\n".join(
            [
                ground_line(302),
                paper_doc(160, 74, 152, 198, lines=5, accent=SAGE),
                coin_stack(395, 286, count=5 + variant, rx=28, fill=GOLD),
                banknote(430, 178, 96, 48, rotate=-12 + variant * 6),
                arrow_curved("M 326 168 Q 370 112 436 132", accent, "444,135 430,124 432,140"),
            ]
        )
    elif topic == "Marketing & Sales":
        bars = [
            (210, 220, 42, 72, GRAY_MID),
            (266, 176, 42, 116, GOLD_LIGHT),
            (322, 134, 42, 158, SAGE_LIGHT),
            (378, 96, 42, 196, accent),
        ]
        bar_svg = "\n".join(
            f'  <rect x="{x}" y="{y}" width="{w}" height="{h}" rx="4" fill="{c}" {STROKE} />'
            for x, y, w, h, c in bars
        )
        body = "\n".join(
            [
                ground_line(296),
                f'  <rect x="176" y="72" width="288" height="224" rx="10" fill="{WHITE}" {STROKE} />',
                bar_svg,
                arrow_curved("M 196 192 Q 288 128 424 88", CORAL, "434,84 418,82 423,96"),
            ]
        )
    elif topic == "Human Resources & Recruitment":
        body = "\n".join(
            [
                ground_line(300),
                person_bust(232, 182, shirt=SLATE, scale=1.05, tie=True),
                person_bust(408, 182, shirt=accent, scale=1.05, tie=False),
                paper_doc(288, 98, 92, 116, lines=3, accent=GOLD),
                check_badge(334, 86, 20, SAGE),
            ]
        )
    elif topic == "Business Meetings & Negotiations":
        body = "\n".join(
            [
                ground_line(302),
                f'  <rect x="168" y="210" width="304" height="22" rx="6" fill="{GOLD_PALE}" {STROKE} />',
                person_bust(224, 152, shirt=SLATE, scale=0.9, tie=True),
                person_bust(320, 146, shirt=SAGE, scale=0.95, tie=False),
                person_bust(416, 152, shirt=SLATE_DARK, scale=0.9, tie=True),
                f'  <rect x="276" y="64" width="88" height="50" rx="12" fill="{pale}" {STROKE} />',
            ]
        )
    elif topic == "Corporate Travel & Hospitality":
        body = "\n".join(
            [
                ground_line(302),
                f'  <rect x="228" y="132" width="144" height="162" rx="14" fill="{accent}" {STROKE} />',
                f'  <rect x="268" y="96" width="64" height="36" rx="8" fill="none" {STROKE} />',
                f'  <line x1="256" y1="156" x2="256" y2="270" stroke="{WHITE}" stroke-width="3" opacity="0.55" />',
                f'  <line x1="344" y1="156" x2="344" y2="270" stroke="{WHITE}" stroke-width="3" opacity="0.55" />',
                f'  <circle cx="438" cy="118" r="36" fill="{GOLD_PALE}" {STROKE} />',
                f'  <polygon points="410,126 468,108 440,136" fill="{SLATE_DARK}" {STROKE_THIN} />',
            ]
        )
    elif topic == "Logistics, Shipping & Supply Chain":
        body = "\n".join(
            [
                ground_line(302),
                cardboard_box(180, 198, 114, 96, tape=GOLD),
                cardboard_box(308, 198, 114, 96, tape=accent),
                cardboard_box(244, 108, 114, 90, tape=SAGE),
                arrow_curved("M 436 164 Q 478 164 478 214", accent, "478,224 470,210 486,210"),
            ]
        )
    elif topic == "Manufacturing & Operations":
        body = "\n".join(
            [
                ground_line(302),
                gear_shape(256, 174, outer_r=62, inner_r=22, fill=GOLD_PALE),
                gear_shape(374, 212, outer_r=48, inner_r=18, fill=SAGE_PALE),
                gear_shape(372, 114, outer_r=34, inner_r=12, fill=pale),
                check_badge(462, 112, 22, accent),
            ]
        )
    elif topic == "Technology & IT Workplace":
        body = "\n".join(
            [
                ground_line(302),
                f'  <rect x="176" y="88" width="288" height="174" rx="12" fill="{SLATE_DARK}" {STROKE} />',
                f'  <rect x="192" y="104" width="256" height="140" rx="6" fill="{WHITE}" {STROKE_THIN} />',
                f'  <rect x="284" y="262" width="72" height="24" fill="{GRAY_MID}" {STROKE} />',
                f'  <rect x="242" y="286" width="156" height="12" rx="4" fill="{SLATE}" {STROKE} />',
                f'  <rect x="214" y="128" width="110" height="14" rx="4" fill="{accent}" />',
                f'  <rect x="214" y="156" width="180" height="10" rx="4" fill="{GRAY_MID}" />',
                f'  <rect x="214" y="178" width="142" height="10" rx="4" fill="{GRAY_MID}" />',
                check_badge(420, 212, 20, SAGE),
            ]
        )
    elif topic == "Customer Service & Retail":
        body = "\n".join(
            [
                ground_line(302),
                f'  <rect x="184" y="138" width="176" height="154" rx="12" fill="{pale}" {STROKE} />',
                f'  <path d="M 232 138 C 232 92, 312 92, 312 138" fill="none" {STROKE} />',
                person_bust(430, 192, shirt=accent, scale=0.95, tie=False),
                check_badge(354, 146, 22, SAGE),
            ]
        )
    elif topic == "Real Estate & Facilities":
        body = "\n".join(
            [
                ground_line(302),
                f'  <rect x="196" y="96" width="132" height="202" rx="6" fill="{WHITE}" {STROKE} />',
                f'  <rect x="336" y="144" width="108" height="154" rx="6" fill="{pale}" {STROKE} />',
                f'  <rect x="220" y="124" width="32" height="32" rx="3" fill="{GOLD_PALE}" {STROKE_THIN} />',
                f'  <rect x="272" y="124" width="32" height="32" rx="3" fill="{SAGE_PALE}" {STROKE_THIN} />',
                f'  <rect x="220" y="174" width="32" height="32" rx="3" fill="{SAGE_PALE}" {STROKE_THIN} />',
                f'  <rect x="272" y="174" width="32" height="32" rx="3" fill="{GOLD_PALE}" {STROKE_THIN} />',
                f'  <rect x="246" y="242" width="32" height="56" rx="3" fill="{SLATE}" {STROKE_THIN} />',
            ]
        )
    else:  # Office & Administration
        body = "\n".join(
            [
                ground_line(300),
                f'  <rect x="180" y="102" width="220" height="170" rx="10" fill="{pale}" {STROKE} />',
                paper_doc(232, 74, 152, 198, lines=5, accent=accent),
                f'  <circle cx="446" cy="184" r="42" fill="{WHITE}" {STROKE} />',
                f'  <line x1="446" y1="184" x2="446" y2="158" {STROKE} />',
                f'  <line x1="446" y1="184" x2="468" y2="184" {STROKE} />',
            ]
        )

    svg = wrap_svg(body, aria_label=f"{topic} illustration")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(svg, encoding="utf-8")


def _is_valid_existing_webp(path: Path) -> bool:
    if not path.is_file() or path.stat().st_size == 0:
        return False
    try:
        with Image.open(path) as img:
            img.verify()
        return True
    except (OSError, UnidentifiedImageError, ValueError):
        return False


def _is_valid_existing_zero_text_svg(path: Path) -> bool:
    if not path.is_file() or path.stat().st_size == 0:
        return False
    text = path.read_text(encoding="utf-8", errors="replace")
    return "<svg" in text and "</svg>" in text and "<text" not in text.lower()


class OpenImageFetcher:
    """Polite multi-source open-license image fetcher with URL + SHA-256 deduplication and backoff."""

    def __init__(self, timeout: float = 5.0) -> None:
        self.timeout = timeout
        self._lock = threading.Lock()
        self.used_urls: set[str] = set()
        self.used_hashes: set[str] = set()
        self._openverse_cooldown_until: float = 0.0
        self._local = threading.local()

    def _get_session(self) -> requests.Session:
        session = getattr(self._local, "session", None)
        if session is None:
            session = requests.Session()
            session.headers.update({"User-Agent": USER_AGENT})
            self._local.session = session
        return session

    def _download_valid_raster(self, url: str) -> bytes | None:
        if not url:
            return None
        with self._lock:
            if url in self.used_urls:
                return None
        lower_url = url.lower()
        blocked = (
            "canstockphoto",
            "shutterstock",
            "gettyimages",
            "istockphoto",
            "alamy",
            "dreamstime",
            "123rf",
            "depositphotos",
            "vecteezy",
            "bigstockphoto",
            "pond5",
        )
        if any(domain in lower_url for domain in blocked):
            return None
        try:
            resp = self._get_session().get(url, timeout=self.timeout)
            if resp.status_code != 200 or not resp.content:
                return None
            digest = hashlib.sha256(resp.content).hexdigest()
            with self._lock:
                if digest in self.used_hashes:
                    return None
            with Image.open(io.BytesIO(resp.content)) as img:
                img.load()
                if img.width < 200 or img.height < 140:
                    return None
            with self._lock:
                self.used_urls.add(url)
                self.used_hashes.add(digest)
            return resp.content
        except (requests.RequestException, OSError, UnidentifiedImageError, ValueError):
            return None

    def _search_openverse(self, query: str) -> bytes | None:
        with self._lock:
            if time.monotonic() < self._openverse_cooldown_until:
                return None
        try:
            resp = self._get_session().get(
                OPENVERSE_API_URL,
                params={
                    "q": query,
                    "page_size": 5,
                    "extension": "jpg,jpeg,png,webp",
                },
                timeout=self.timeout,
            )
            if resp.status_code in (401, 403, 429):
                with self._lock:
                    self._openverse_cooldown_until = time.monotonic() + 60.0
                return None
            if resp.status_code != 200:
                return None
            payload = resp.json()
            for item in payload.get("results", []):
                for candidate_url in (item.get("thumbnail"), item.get("url")):
                    if isinstance(candidate_url, str):
                        raw = self._download_valid_raster(candidate_url)
                        if raw is not None:
                            return raw
        except (requests.RequestException, ValueError):
            return None
        return None

    def _search_wikimedia(self, query: str) -> bytes | None:
        words = [w for w in re.findall(r"[A-Za-z0-9]+", query) if len(w) > 2]
        candidate_queries = [query]
        if len(words) > 3:
            candidate_queries.append(" ".join(words[:3]))

        for q in candidate_queries:
            try:
                resp = self._get_session().get(
                    WIKIMEDIA_API_URL,
                    params={
                        "action": "query",
                        "format": "json",
                        "generator": "search",
                        "gsrnamespace": 6,
                        "gsrsearch": f"filetype:bitmap {q}",
                        "gsrlimit": 5,
                        "prop": "imageinfo",
                        "iiprop": "url|mime",
                        "iiurlwidth": 640,
                    },
                    timeout=self.timeout,
                )
                if resp.status_code != 200:
                    continue
                pages = resp.json().get("query", {}).get("pages", {})
                for page in pages.values():
                    infos = page.get("imageinfo") or []
                    if not infos:
                        continue
                    info = infos[0]
                    mime = str(info.get("mime", ""))
                    if not mime.startswith("image/") or "svg" in mime or "gif" in mime:
                        continue
                    thumb_url = info.get("thumburl") or info.get("url")
                    if isinstance(thumb_url, str):
                        raw = self._download_valid_raster(thumb_url)
                        if raw is not None:
                            return raw
            except (requests.RequestException, ValueError):
                continue
        return None

    def __call__(self, query: str) -> bytes | None:
        raw = self._search_openverse(query)
        if raw is not None:
            return raw
        return self._search_wikimedia(query)


def _process_single_entry(
    entry: dict[str, Any],
    images_dir: Path,
    active_fetcher: Callable[[str], bytes | None],
    rate_limit_seconds: float,
    *,
    allow_topic_fallback: bool = False,
) -> tuple[str, str]:
    """Return (outcome, image_path) where outcome is 'webp' or 'svg'."""
    entry_id = str(entry["id"])
    word = str(entry["word"])
    topic = str(entry["topic"])
    visual_query = str(entry["visual_query"])

    webp_file = images_dir / f"{entry_id}.webp"
    svg_file = images_dir / f"{entry_id}.svg"

    raw_bytes = active_fetcher(visual_query)
    if raw_bytes is None and allow_topic_fallback:
        if rate_limit_seconds > 0:
            time.sleep(rate_limit_seconds)
        fallback_query = build_topic_fallback_query(topic)
        raw_bytes = active_fetcher(fallback_query)

    if raw_bytes is not None:
        try:
            convert_bytes_to_webp(raw_bytes, webp_file)
            if svg_file.exists():
                svg_file.unlink()
            return ("webp", f"/assets/images/{entry_id}.webp")
        except (OSError, UnidentifiedImageError, ValueError):
            pass

    generate_fallback_svg(word=word, topic=topic, output_path=svg_file)
    return ("svg", f"/assets/images/{entry_id}.svg")


def process_vocab_images(
    *,
    json_path: Path = DEFAULT_JSON_OUT,
    csv_path: Path = DEFAULT_CSV_OUT,
    public_dir: Path = DEFAULT_PUBLIC_DIR,
    fetcher: Callable[[str], bytes | None] | None = None,
    rate_limit_seconds: float = 0.05,
    resume: bool = True,
    workers: int = 8,
    allow_topic_fallback: bool | None = None,
) -> dict[str, int]:
    """Download/compress unique WebP images (without generic topic duplicates by default)."""
    entries: list[dict[str, Any]] = json.loads(json_path.read_text(encoding="utf-8"))
    images_dir = public_dir / "assets" / "images"
    images_dir.mkdir(parents=True, exist_ok=True)

    active_fetcher = fetcher if fetcher is not None else OpenImageFetcher()
    use_topic_fallback = (
        (fetcher is not None) if allow_topic_fallback is None else allow_topic_fallback
    )

    skipped_existing = 0
    downloaded_webp = 0
    fallback_svg = 0
    modified_paths = False
    pending_indices: list[int] = []

    for idx, entry in enumerate(entries):
        entry_id = str(entry["id"])
        webp_file = images_dir / f"{entry_id}.webp"
        svg_file = images_dir / f"{entry_id}.svg"

        if resume and _is_valid_existing_webp(webp_file):
            expected_rel = f"/assets/images/{entry_id}.webp"
            if entry.get("image_path") != expected_rel:
                entry["image_path"] = expected_rel
                modified_paths = True
            skipped_existing += 1
            continue

        if resume and _is_valid_existing_zero_text_svg(svg_file):
            expected_rel = f"/assets/images/{entry_id}.svg"
            if entry.get("image_path") != expected_rel:
                entry["image_path"] = expected_rel
                modified_paths = True
            skipped_existing += 1
            continue

        pending_indices.append(idx)

    if pending_indices:
        max_workers = max(1, min(workers, len(pending_indices)))
        completed = 0
        with ThreadPoolExecutor(max_workers=max_workers) as executor:
            future_map = {
                executor.submit(
                    _process_single_entry,
                    entries[idx],
                    images_dir,
                    active_fetcher,
                    rate_limit_seconds,
                    allow_topic_fallback=use_topic_fallback,
                ): idx
                for idx in pending_indices
            }
            for future in as_completed(future_map):
                idx = future_map[future]
                outcome, expected_rel = future.result()
                if entries[idx].get("image_path") != expected_rel:
                    entries[idx]["image_path"] = expected_rel
                    modified_paths = True
                if outcome == "webp":
                    downloaded_webp += 1
                else:
                    fallback_svg += 1
                completed += 1
                if completed % 40 == 0 or completed == len(pending_indices):
                    print(
                        f"[{completed}/{len(pending_indices)} pending] "
                        f"webp={downloaded_webp} svg={fallback_svg} skipped={skipped_existing}"
                    )

    if modified_paths:
        if csv_path.exists():
            export_dataset(entries, json_path=json_path, csv_path=csv_path)
        else:
            json_path.write_text(
                json.dumps(entries, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )

    return {
        "total": len(entries),
        "skipped_existing": skipped_existing,
        "downloaded_webp": downloaded_webp,
        "fallback_svg": fallback_svg,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Download & optimize TOEIC vocab images")
    parser.add_argument("--json", type=Path, default=DEFAULT_JSON_OUT)
    parser.add_argument("--csv", type=Path, default=DEFAULT_CSV_OUT)
    parser.add_argument("--public-dir", type=Path, default=DEFAULT_PUBLIC_DIR)
    parser.add_argument("--delay", type=float, default=0.05)
    parser.add_argument("--workers", type=int, default=8)
    parser.add_argument(
        "--resume",
        action="store_true",
        default=True,
        help="Skip all existing valid .webp and zero-text .svg assets",
    )
    args = parser.parse_args()

    stats = process_vocab_images(
        json_path=args.json,
        csv_path=args.csv,
        public_dir=args.public_dir,
        rate_limit_seconds=args.delay,
        resume=args.resume,
        workers=args.workers,
    )
    print("Image pipeline finished:", stats)


if __name__ == "__main__":
    main()
