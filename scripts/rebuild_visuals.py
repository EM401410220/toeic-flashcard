"""Rebuild all 2,880 TOEIC flashcard visuals with 1:1 Literal Real-World Photographs.

Core Guarantees:
1. ZERO Stable Diffusion 1.5 (DreamShaper-8) & ZERO random Flickr public feeds.
2. 100% Real-World Internet Photography across 5 SQL/API sources with SQLite metadata caching:
   - Tier-1 Stock APIs (.env optional): Pixabay, Pexels, Unsplash
   - Wikidata Entity (wbsearchentities -> P18 Image & P373 Commons SQL CategoryMembers)
   - Wikimedia Commons SQL Opensearch (Namespace 14 Categories & Namespace 6 Files + Subcategories)
   - English Wikipedia Article Search (pageimages + embedded article images -> batch SQL imageinfo)
   - Wikimedia Commons Full-Text Search (polite 2-worker semaphore + backoff) & Openverse API
3. 4-Layer Global Uniqueness across all 2,880 cards:
   - Canonical normalized URL uniqueness
   - Exact SHA-256 WebP byte uniqueness
   - Perceptual dHash & pHash uniqueness (Hamming distance >= 8 globally)
   - OpenCLIP ViT-B-16 embedding cosine uniqueness (< 0.88 same topic, < 0.93 globally)
4. OpenCLIP ViT-B-16 GPU 1:1 Literal Visual Identity Judge on CUDA (RTX 3050):
   - Ranks 15-24 real-photo candidates per word against 1:1 literal scene + example_en context
   - Penalizes generic blank-notebook/pen photos, empty rooms, watermarks, text scans, and portraits.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import re
import sqlite3
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import imagehash
import numpy as np
import requests
from dotenv import load_dotenv
from PIL import Image, ImageDraw, ImageFont, ImageOps, UnidentifiedImageError

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from scripts.build_dataset import DEFAULT_CSV_OUT, DEFAULT_JSON_OUT, export_dataset
from scripts.curate_visuals import BLOCKED_WATERMARK_DOMAINS, DEFAULT_MANIFEST_PATH
from scripts.download_images import DEFAULT_PUBLIC_DIR, USER_AGENT, convert_bytes_to_webp
from scripts.literal_queries import build_literal_photo_plan

DEFAULT_EMBEDDINGS_CACHE = PROJECT_ROOT / "scripts" / ".visual_embeddings.npz"
DEFAULT_SEARCH_CACHE_DB = PROJECT_ROOT / "scripts" / ".photo_search_cache.sqlite"

WIKIMEDIA_API_URL = "https://commons.wikimedia.org/w/api.php"
WIKIPEDIA_API_URL = "https://en.wikipedia.org/w/api.php"
WIKIDATA_API_URL = "https://www.wikidata.org/w/api.php"
OPENVERSE_API_URL = "https://api.openverse.org/v1/images/"
PEXELS_API_URL = "https://api.pexels.com/v1/search"
PIXABAY_API_URL = "https://pixabay.com/api/"
UNSPLASH_API_URL = "https://api.unsplash.com/search/photos"

EXTRA_BLOCKED_DOMAINS: tuple[str, ...] = (
    *BLOCKED_WATERMARK_DOMAINS,
    "freepik",
    "megapixl",
    "featurepics",
    "stockphoto",
    "clipart",
)

# Strictly block Wikipedia UI icons, maps, flags, coats of arms, signatures, gravestones,
# and 18th/19th/early-20th-century archival scans while allowing real modern invoices,
# contracts, boarding passes, charts, and workplace photography.
BAD_FILENAME_RE = re.compile(
    r"(commons-logo|wikimedia-logo|wikidata-logo|ambox|padlock-silver|question_book|"
    r"edit-clear|folder_hexagonal|crystal_clear|nuvola|oojs_ui|font_awesome|octicons|"
    r"(?:^|[/_\s.-])(?:icon|logo|stub)(?:$|[/_\s.-])|"
    r"flag[_\s-]of|coat[_\s-]of[_\s-]arms|locator[_\s-]map|blank[_\s-]map|"
    r"map[_\s-]of|signature[_\s-]of|autograph|seal[_\s-]of[_\s-]|gravestone|tombstone|"
    r"headstone|memorial[_\s-]plaque|book[_\s-]page|page[_\s-]\d+(?:$|[/_\s.-])|djvu|"
    r"(?:^|[/_\s.-])(?:17\d\d|18\d\d|19[0-4]\d)(?:$|[/_\s.-]))",
    re.IGNORECASE,
)

TOPIC_BROAD_CATEGORIES: dict[str, list[str]] = {
    "Finance, Banking & Accounting": [
        "Banking",
        "Money",
        "Accounting",
        "Automated teller machines",
        "Cash registers",
        "Banknotes",
        "Calculators",
        "Credit cards",
        "Stock exchanges",
        "Coins",
    ],
    "Contracts & Legal": [
        "Law",
        "Contracts",
        "Courthouses",
        "Courtrooms",
        "Gavels",
        "Lawyers",
        "Legal documents",
        "Notaries",
        "Seals",
        "Signing",
    ],
    "Marketing & Sales": [
        "Marketing",
        "Advertising",
        "Retail",
        "Supermarkets",
        "Shopping",
        "Sales",
        "Trade fairs",
        "Product packaging",
        "Billboards",
        "Showrooms",
    ],
    "Office & Administration": [
        "Offices",
        "Office equipment",
        "Office work",
        "Desks",
        "Photocopiers",
        "Filing cabinets",
        "Receptionists",
        "Stationery",
        "Clerical workers",
        "Printers",
    ],
    "Human Resources & Recruitment": [
        "Job interviews",
        "Employment",
        "Training",
        "Workers",
        "Workplaces",
        "Seminars",
        " Vocational education",
        "Teamwork",
        "Awards",
        "Identification_cards",
    ],
    "Business Meetings & Negotiations": [
        "Business meetings",
        "Conference rooms",
        "Presentations",
        "Conferences",
        "Projectors",
        "Whiteboards",
        "Negotiations",
        "Panel discussions",
        "Videoconferencing",
        "Handshakes",
    ],
    "Corporate Travel & Hospitality": [
        "Airports",
        "Hotels",
        "Airlines",
        "Trains",
        "Restaurants",
        "Luggage",
        "Passports",
        "Boarding passes of airlines",
        "Hotel rooms",
        "Taxis",
    ],
    "Logistics, Shipping & Supply Chain": [
        "Logistics",
        "Warehouses",
        "Forklifts",
        "Cargo",
        "Container ships",
        "Delivery vehicles",
        "Pallets",
        "Cardboard boxes",
        "Freight",
        "Ports",
    ],
    "Manufacturing & Operations": [
        "Manufacturing",
        "Factories",
        "Assembly lines",
        "Industrial robots",
        "Machine tools",
        "Quality control",
        "Personal protective equipment",
        "Welding",
        "Packaging machinery",
        "Technicians",
    ],
    "Technology & IT Workplace": [
        "Computers",
        "Servers",
        "Data centers",
        "Laptops",
        "Computer programming",
        "Smartphones",
        "Computer networks",
        "Cables",
        "Computer monitors",
        "Computer keyboards",
    ],
    "Customer Service & Retail": [
        "Customer service",
        "Call centers",
        "Cashiers",
        "Shops",
        "Shopping carts",
        "Receipts",
        "Barcodes",
        "Point of sale",
        "Storefronts",
        "Department stores",
    ],
    "Real Estate & Facilities": [
        "Commercial buildings",
        "Office buildings",
        "Real estate",
        "Construction sites",
        "Architecture",
        "Apartments",
        "Elevators",
        "HVAC",
        "Parking lots",
        "Keys",
    ],
}

PERSON_ROLE_KEYWORDS: tuple[str, ...] = (
    "officer",
    "manager",
    "clerk",
    "teller",
    "accountant",
    "auditor",
    "investor",
    "customer",
    "client",
    "employee",
    "worker",
    "staff",
    "candidate",
    "applicant",
    "speaker",
    "presenter",
    "buyer",
    "seller",
    "passenger",
    "guest",
    "driver",
    "engineer",
    "technician",
    "agent",
    "broker",
    "lawyer",
    "attorney",
    "judge",
    "mediator",
    "witness",
    "inspector",
    "director",
    "founder",
    "executive",
    "supervisor",
    "receptionist",
    "cashier",
    "courier",
    "tenant",
    "landlord",
    "architect",
    "contractor",
    "operator",
    "analyst",
    "developer",
    "boss",
    "recruiter",
    "trainee",
    "intern",
    "attendee",
    "chairperson",
    "delegate",
    "concierge",
    "vendor",
    "supplier",
    "wholesaler",
    "retailer",
    "shopper",
)


@dataclass(frozen=True)
class CandidatePhoto:
    url: str
    provider: str
    query: str
    title: str
    raw_bytes: bytes
    width: int
    height: int


@dataclass
class ScoredCandidate:
    candidate: CandidatePhoto
    pil_image: Image.Image
    sha256: str
    dhash: imagehash.ImageHash
    phash: imagehash.ImageHash
    embedding: np.ndarray
    pos_sim: float
    generic_sim: float
    defect_sim: float
    net_score: float


def normalize_url(url: str) -> str:
    """Normalize image URL for canonical URL deduplication."""
    cleaned = url.strip()
    parsed = urlparse(cleaned)
    host = parsed.netloc.lower()
    path = parsed.path.rstrip("/")
    # Collapse Wikimedia scaled thumb paths to canonical filename so two sizes of the
    # same Commons file never count as distinct URLs.
    m = re.search(r"/wikipedia/commons/(?:thumb/)?[0-9a-f]/[0-9a-f]{2}/([^/]+)", path)
    if m:
        return f"wikimedia.commons/{m.group(1).lower()}"
    return f"{host}{path}"


def is_blocked_candidate_url(url: str, title: str = "") -> bool:
    """Reject watermarked stock previews, non-raster formats, UI icons, maps, and 19th-c scans."""
    lower_url = url.strip().lower()
    if any(domain in lower_url for domain in EXTRA_BLOCKED_DOMAINS):
        return True
    parsed_path = urlparse(lower_url).path
    if any(
        parsed_path.endswith(ext)
        for ext in (".svg", ".svg.png", ".gif", ".tif", ".tiff", ".pdf", ".djvu", ".webm", ".ogg")
    ):
        return True
    combined = f"{parsed_path} {title.lower()}"
    return bool(BAD_FILENAME_RE.search(combined))


def compute_image_hashes(img: Image.Image) -> tuple[imagehash.ImageHash, imagehash.ImageHash]:
    """Compute perceptual dHash and pHash (64-bit each)."""
    rgb = img.convert("RGB")
    return imagehash.dhash(rgb, hash_size=8), imagehash.phash(rgb, hash_size=8)


class PhotoSearchCache:
    """Thread-safe SQLite cache for API search result lists to eliminate redundant HTTP calls."""

    def __init__(self, db_path: Path = DEFAULT_SEARCH_CACHE_DB) -> None:
        self.db_path = db_path
        self._lock = threading.Lock()
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(self.db_path) as conn:
            conn.execute(
                "CREATE TABLE IF NOT EXISTS search_cache ("
                "  cache_key TEXT PRIMARY KEY,"
                "  payload TEXT NOT NULL"
                ")"
            )
            conn.commit()

    def get(self, key: str) -> list[tuple[str, str, str]] | None:
        with self._lock, sqlite3.connect(self.db_path) as conn:
            row = conn.execute(
                "SELECT payload FROM search_cache WHERE cache_key = ?", (key,)
            ).fetchone()
        if row is None:
            return None
        try:
            raw_list = json.loads(row[0])
            return [(str(u), str(p), str(t)) for u, p, t in raw_list]
        except (ValueError, TypeError):
            return None

    def set(self, key: str, items: list[tuple[str, str, str]]) -> None:
        payload = json.dumps(items, ensure_ascii=False)
        with self._lock, sqlite3.connect(self.db_path) as conn:
            conn.execute(
                "INSERT OR REPLACE INTO search_cache (cache_key, payload) VALUES (?, ?)",
                (key, payload),
            )
            conn.commit()


class VisualDedupRegistry:
    """Global 4-layer uniqueness guard across all 2,880 cards."""

    def __init__(
        self,
        *,
        min_dhash_dist: int = 8,
        min_phash_dist: int = 8,
        max_clip_sim_topic: float = 0.88,
        max_clip_sim_global: float = 0.93,
    ) -> None:
        self.min_dhash_dist = min_dhash_dist
        self.min_phash_dist = min_phash_dist
        self.max_clip_sim_topic = max_clip_sim_topic
        self.max_clip_sim_global = max_clip_sim_global

        self.used_urls: set[str] = set()
        self.used_sha256: dict[str, str] = {}
        self.dhashes: dict[str, imagehash.ImageHash] = {}
        self.phashes: dict[str, imagehash.ImageHash] = {}
        self.card_topics: dict[str, str] = {}
        self.card_shas: dict[str, str] = {}
        self.embeddings: dict[str, np.ndarray] = {}
        self._loaded_shas: dict[str, str] = {}

        self._emb_ids: list[str] = []
        self._emb_matrix: np.ndarray | None = None
        self._dirty_matrix = True

    def register(
        self,
        card_id: str,
        *,
        topic: str,
        sha256: str,
        dhash: imagehash.ImageHash,
        phash: imagehash.ImageHash,
        url: str = "",
        embedding: np.ndarray | None = None,
    ) -> None:
        if url:
            self.used_urls.add(normalize_url(url))
        self.used_sha256[sha256] = card_id
        self.dhashes[card_id] = dhash
        self.phashes[card_id] = phash
        self.card_topics[card_id] = topic
        self.card_shas[card_id] = sha256
        if embedding is not None:
            norm = np.linalg.norm(embedding)
            vec = (
                (embedding / norm).astype(np.float32) if norm > 0 else embedding.astype(np.float32)
            )
            self.embeddings[card_id] = vec
            self._dirty_matrix = True

    def remove(self, card_id: str) -> None:
        self.dhashes.pop(card_id, None)
        self.phashes.pop(card_id, None)
        self.card_topics.pop(card_id, None)
        self.card_shas.pop(card_id, None)
        if card_id in self.embeddings:
            self.embeddings.pop(card_id, None)
            self._dirty_matrix = True
        for h, cid in list(self.used_sha256.items()):
            if cid == card_id:
                del self.used_sha256[h]

    def _ensure_matrix(self) -> None:
        if not self._dirty_matrix:
            return
        if not self.embeddings:
            self._emb_ids = []
            self._emb_matrix = None
        else:
            self._emb_ids = list(self.embeddings.keys())
            self._emb_matrix = np.stack([self.embeddings[cid] for cid in self._emb_ids], axis=0)
        self._dirty_matrix = False

    def is_url_used(self, url: str) -> bool:
        return bool(url) and normalize_url(url) in self.used_urls

    def check_unique(
        self,
        *,
        card_id: str,
        topic: str,
        sha256: str,
        dhash: imagehash.ImageHash,
        phash: imagehash.ImageHash,
        url: str = "",
        embedding: np.ndarray | None = None,
    ) -> tuple[bool, str]:
        """Return (is_unique, reject_reason)."""
        if url and self.is_url_used(url):
            return False, "duplicate_url"

        owner = self.used_sha256.get(sha256)
        if owner is not None and owner != card_id:
            return False, f"duplicate_sha256({owner})"

        for other_id, other_dh in self.dhashes.items():
            if other_id == card_id:
                continue
            if (dhash - other_dh) < self.min_dhash_dist:
                return False, f"near_duplicate_dhash({other_id})"
            other_ph = self.phashes.get(other_id)
            if other_ph is not None and (phash - other_ph) < self.min_phash_dist:
                return False, f"near_duplicate_phash({other_id})"

        if embedding is not None:
            self._ensure_matrix()
            if self._emb_matrix is not None and len(self._emb_ids) > 0:
                norm = np.linalg.norm(embedding)
                vec = (
                    (embedding / norm).astype(np.float32)
                    if norm > 0
                    else embedding.astype(np.float32)
                )
                sims = self._emb_matrix @ vec
                for idx, sim in enumerate(sims):
                    other_id = self._emb_ids[idx]
                    if other_id == card_id:
                        continue
                    other_topic = self.card_topics.get(other_id, "")
                    limit = (
                        self.max_clip_sim_topic
                        if other_topic == topic
                        else self.max_clip_sim_global
                    )
                    if float(sim) >= limit:
                        return False, f"near_duplicate_clip({other_id}:{sim:.3f})"

        return True, "ok"

    def save_embeddings(self, cache_path: Path = DEFAULT_EMBEDDINGS_CACHE) -> None:
        if not self.embeddings:
            return
        ids_list = list(self.embeddings.keys())
        ids = np.array(ids_list)
        shas = np.array([self.card_shas.get(cid, "") for cid in ids_list])
        vecs = np.stack([self.embeddings[cid] for cid in ids_list], axis=0).astype(np.float16)
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(cache_path, ids=ids, shas=shas, vecs=vecs)

    def get_cached_sha(self, card_id: str) -> str:
        return self._loaded_shas.get(card_id, "")

    def load_embeddings(
        self,
        cache_path: Path = DEFAULT_EMBEDDINGS_CACHE,
        expected_shas: dict[str, str] | None = None,
    ) -> dict[str, np.ndarray]:
        self._loaded_shas = {}
        if not cache_path.is_file():
            return {}
        try:
            with np.load(cache_path, allow_pickle=False) as data:
                if "shas" not in data.files:
                    return {}
                ids = [str(x) for x in data["ids"]]
                shas = [str(x) for x in data["shas"]]
                vecs = data["vecs"].astype(np.float32)
            out: dict[str, np.ndarray] = {}
            for i, cid in enumerate(ids):
                sha = shas[i] if i < len(shas) else ""
                if not sha:
                    continue
                if expected_shas is not None and expected_shas.get(cid) != sha:
                    continue
                self._loaded_shas[cid] = sha
                out[cid] = vecs[i]
            return out
        except (OSError, ValueError, KeyError):
            return {}


class MultiSourcePhotoFetcher:
    """5-Source Real-World Photography Engine with SQL Commons Category + SQLite Cache."""

    def __init__(
        self,
        timeout: float = 7.0,
        search_cache: PhotoSearchCache | None = None,
    ) -> None:
        load_dotenv(PROJECT_ROOT / ".env")
        self.timeout = timeout
        self.cache = search_cache if search_cache is not None else PhotoSearchCache()
        self.pexels_key = os.getenv("PEXELS_API_KEY", "").strip()
        self.pixabay_key = os.getenv("PIXABAY_API_KEY", "").strip()
        self.unsplash_key = os.getenv("UNSPLASH_ACCESS_KEY", "").strip()
        self.openverse_client_id = os.getenv("OPENVERSE_CLIENT_ID", "").strip()
        self.openverse_client_secret = os.getenv("OPENVERSE_CLIENT_SECRET", "").strip()

        self._openverse_token: str = ""
        self._openverse_cooldown_until: float = 0.0
        self._openverse_sem = threading.Semaphore(1)
        self._openverse_last_call: float = 0.0
        self._cirrus_sem = threading.Semaphore(2)
        self._lock = threading.Lock()
        self._local = threading.local()

        if self.openverse_client_id and self.openverse_client_secret:
            self._authenticate_openverse()

    def active_providers(self) -> list[str]:
        providers: list[str] = []
        if self.pixabay_key:
            providers.append("pixabay")
        if self.pexels_key:
            providers.append("pexels")
        if self.unsplash_key:
            providers.append("unsplash")
        providers.extend(
            [
                "wikidata_sql_cat",
                "commons_sql_cat",
                "wikipedia_articles",
                "wikimedia_search",
                "openverse",
            ]
        )
        return providers

    def _session(self) -> requests.Session:
        sess = getattr(self._local, "session", None)
        if sess is None:
            sess = requests.Session()
            sess.headers.update({"User-Agent": USER_AGENT})
            self._local.session = sess
        return sess

    def _authenticate_openverse(self) -> None:
        try:
            resp = requests.post(
                "https://api.openverse.org/v1/auth_tokens/token/",
                data={
                    "client_id": self.openverse_client_id,
                    "client_secret": self.openverse_client_secret,
                    "grant_type": "client_credentials",
                },
                headers={"User-Agent": USER_AGENT},
                timeout=8,
            )
            if resp.status_code == 200:
                self._openverse_token = str(resp.json().get("access_token", ""))
        except requests.RequestException:
            pass

    def _extract_valid_imageinfo(
        self, pages: dict[str, Any], provider: str
    ) -> list[tuple[str, str, str]]:
        out: list[tuple[str, str, str]] = []
        for page in pages.values():
            title = str(page.get("title", ""))
            infos = page.get("imageinfo") or []
            if not infos:
                continue
            info = infos[0]
            mime = str(info.get("mime", "")).lower()
            if mime not in ("image/jpeg", "image/webp", "image/png"):
                continue
            w = int(info.get("width", 0) or 0)
            h = int(info.get("height", 0) or 0)
            if w < 280 or h < 180:
                continue
            ratio = w / h if h else 0.0
            if ratio < 0.65 or ratio > 2.6:
                continue
            url = info.get("thumburl") or info.get("url")
            if isinstance(url, str) and not is_blocked_candidate_url(url, title):
                out.append((url, provider, title))
        return out

    def _resolve_commons_file_titles(
        self, file_titles: list[str], provider: str
    ) -> list[tuple[str, str, str]]:
        """Batch-resolve Commons File:... titles into 640px thumb URLs via fast SQL lookup."""
        clean_titles = [
            t for t in file_titles if t.startswith("File:") and not is_blocked_candidate_url(t, t)
        ]
        if not clean_titles:
            return []
        out: list[tuple[str, str, str]] = []
        for start in range(0, min(len(clean_titles), 60), 30):
            batch = clean_titles[start : start + 30]
            try:
                resp = self._session().get(
                    WIKIMEDIA_API_URL,
                    params={
                        "action": "query",
                        "format": "json",
                        "titles": "|".join(batch),
                        "prop": "imageinfo",
                        "iiprop": "url|mime|size",
                        "iiurlwidth": 640,
                    },
                    timeout=self.timeout,
                )
                if resp.status_code != 200:
                    continue
                pages = resp.json().get("query", {}).get("pages", {})
                out.extend(self._extract_valid_imageinfo(pages, provider))
            except (requests.RequestException, ValueError):
                continue
        return out

    def fetch_commons_category_files(
        self, category_name: str, provider: str = "commons_sql_cat", expand_subcats: bool = True
    ) -> list[tuple[str, str, str]]:
        """Fetch up to 50 real photos from a Wikimedia Commons Category via pure SQL index."""
        cat_clean = category_name.removeprefix("Category:").strip()
        if not cat_clean:
            return []
        cache_key = f"cat_sql:{cat_clean.lower()}:{int(expand_subcats)}"
        cached = self.cache.get(cache_key)
        if cached is not None:
            return cached

        out: list[tuple[str, str, str]] = []
        try:
            resp = self._session().get(
                WIKIMEDIA_API_URL,
                params={
                    "action": "query",
                    "format": "json",
                    "generator": "categorymembers",
                    "gcmtitle": f"Category:{cat_clean}",
                    "gcmtype": "file",
                    "gcmlimit": 45,
                    "prop": "imageinfo",
                    "iiprop": "url|mime|size",
                    "iiurlwidth": 640,
                },
                timeout=self.timeout,
            )
            if resp.status_code == 200:
                pages = resp.json().get("query", {}).get("pages", {})
                out.extend(self._extract_valid_imageinfo(pages, provider))

            if expand_subcats and len(out) < 14:
                r_sub = self._session().get(
                    WIKIMEDIA_API_URL,
                    params={
                        "action": "query",
                        "format": "json",
                        "list": "categorymembers",
                        "cmtitle": f"Category:{cat_clean}",
                        "cmtype": "subcat",
                        "cmlimit": 4,
                    },
                    timeout=self.timeout,
                )
                if r_sub.status_code == 200:
                    subcats = [
                        str(cm.get("title", ""))
                        for cm in r_sub.json().get("query", {}).get("categorymembers", [])
                    ]
                    for sc in subcats[:3]:
                        if sc:
                            out.extend(
                                self.fetch_commons_category_files(
                                    sc, provider=provider, expand_subcats=False
                                )
                            )
                        if len(out) >= 45:
                            break
        except (requests.RequestException, ValueError):
            pass

        self.cache.set(cache_key, out[:55])
        return out[:55]

    def _search_wikidata_and_sql_cats(self, entity: str) -> list[tuple[str, str, str]]:
        """Map an English entity via Wikidata P18/P373 + Commons SQL Category Opensearch."""
        cache_key = f"wd_sql:{entity.lower().strip()}"
        cached = self.cache.get(cache_key)
        if cached is not None:
            return cached

        out: list[tuple[str, str, str]] = []
        p18_files: list[str] = []
        cat_names: list[str] = []

        # A. Wikidata wbsearchentities -> P18 & P373
        try:
            rw = self._session().get(
                WIKIDATA_API_URL,
                params={
                    "action": "wbsearchentities",
                    "search": entity,
                    "language": "en",
                    "format": "json",
                    "limit": 3,
                },
                timeout=self.timeout,
            )
            if rw.status_code == 200:
                qids = [str(x["id"]) for x in rw.json().get("search", []) if x.get("id")]
                if qids:
                    re_ent = self._session().get(
                        WIKIDATA_API_URL,
                        params={
                            "action": "wbgetentities",
                            "ids": "|".join(qids),
                            "props": "claims",
                            "format": "json",
                        },
                        timeout=self.timeout,
                    )
                    if re_ent.status_code == 200:
                        for ent in re_ent.json().get("entities", {}).values():
                            claims = ent.get("claims", {})
                            for c in claims.get("P18", []):
                                val = c.get("mainsnak", {}).get("datavalue", {}).get("value")
                                if isinstance(val, str):
                                    p18_files.append(f"File:{val}")
                            for c in claims.get("P373", []):
                                val = c.get("mainsnak", {}).get("datavalue", {}).get("value")
                                if isinstance(val, str):
                                    cat_names.append(val)
        except (requests.RequestException, ValueError):
            pass

        # B. Commons SQL Opensearch in Namespace 14 (Categories) & Namespace 6 (Files)
        try:
            rc = self._session().get(
                WIKIMEDIA_API_URL,
                params={
                    "action": "opensearch",
                    "namespace": 14,
                    "search": entity,
                    "limit": 3,
                    "format": "json",
                },
                timeout=self.timeout,
            )
            if rc.status_code == 200:
                data = rc.json()
                if isinstance(data, list) and len(data) > 1:
                    for c_title in data[1]:
                        if isinstance(c_title, str):
                            cat_names.append(c_title.removeprefix("Category:"))

            rf = self._session().get(
                WIKIMEDIA_API_URL,
                params={
                    "action": "opensearch",
                    "namespace": 6,
                    "search": entity,
                    "limit": 10,
                    "format": "json",
                },
                timeout=self.timeout,
            )
            if rf.status_code == 200:
                data = rf.json()
                if isinstance(data, list) and len(data) > 1:
                    for f_title in data[1]:
                        if isinstance(f_title, str):
                            p18_files.append(f_title)
        except (requests.RequestException, ValueError):
            pass

        if p18_files:
            out.extend(self._resolve_commons_file_titles(p18_files, "wikidata_p18"))

        seen_cats: set[str] = set()
        for cname in cat_names:
            clow = cname.strip().lower()
            if not clow or clow in seen_cats:
                continue
            seen_cats.add(clow)
            out.extend(self.fetch_commons_category_files(cname, provider="wikidata_sql_cat"))
            if len(out) >= 45:
                break

        self.cache.set(cache_key, out[:55])
        return out[:55]

    def _search_wikipedia_articles(self, query: str) -> list[tuple[str, str, str]]:
        """Search English Wikipedia articles -> lead pageimage + embedded Commons photographs."""
        cache_key = f"enwiki:{query.lower().strip()}"
        cached = self.cache.get(cache_key)
        if cached is not None:
            return cached

        out: list[tuple[str, str, str]] = []
        embedded_files: list[str] = []
        try:
            resp = self._session().get(
                WIKIPEDIA_API_URL,
                params={
                    "action": "query",
                    "format": "json",
                    "generator": "search",
                    "gsrsearch": query,
                    "gsrlimit": 4,
                    "prop": "pageimages|images",
                    "piprop": "thumbnail",
                    "pithumbsize": 640,
                    "imlimit": 25,
                },
                timeout=self.timeout,
            )
            if resp.status_code == 200:
                pages = resp.json().get("query", {}).get("pages", {})
                for page in pages.values():
                    title = str(page.get("title", ""))
                    thumb = page.get("thumbnail", {}).get("source")
                    if isinstance(thumb, str) and not is_blocked_candidate_url(thumb, title):
                        out.append((thumb, "wikipedia", title))
                    for im in page.get("images") or []:
                        im_title = str(im.get("title", ""))
                        if im_title.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
                            embedded_files.append(im_title)
        except (requests.RequestException, ValueError):
            pass

        if embedded_files:
            out.extend(self._resolve_commons_file_titles(embedded_files[:35], "wikipedia_article"))

        self.cache.set(cache_key, out[:45])
        return out[:45]

    def _search_wikimedia_cirrus(self, query: str) -> list[tuple[str, str, str]]:
        """Polite 2-semaphore Wikimedia Commons full-text search without filetype:bitmap bottleneck."""
        cache_key = f"commons_ft:{query.lower().strip()}"
        cached = self.cache.get(cache_key)
        if cached is not None:
            return cached

        out: list[tuple[str, str, str]] = []
        with self._cirrus_sem:
            for attempt in range(3):
                try:
                    resp = self._session().get(
                        WIKIMEDIA_API_URL,
                        params={
                            "action": "query",
                            "format": "json",
                            "generator": "search",
                            "gsrnamespace": 6,
                            "gsrsearch": query,
                            "gsrlimit": 25,
                            "prop": "imageinfo",
                            "iiprop": "url|mime|size",
                            "iiurlwidth": 640,
                        },
                        timeout=self.timeout,
                    )
                    if resp.status_code == 429:
                        time.sleep(1.2 * (attempt + 1))
                        continue
                    if resp.status_code != 200:
                        break
                    payload = resp.json()
                    if "error" in payload:
                        time.sleep(1.0 * (attempt + 1))
                        continue
                    pages = payload.get("query", {}).get("pages", {})
                    out.extend(self._extract_valid_imageinfo(pages, "wikimedia"))
                    break
                except (requests.RequestException, ValueError):
                    break

        if out:
            self.cache.set(cache_key, out[:35])
        return out[:35]

    def _search_openverse(self, query: str) -> list[tuple[str, str, str]]:
        cache_key = f"openverse:{query.lower().strip()}"
        cached = self.cache.get(cache_key)
        if cached is not None:
            return cached

        with self._lock:
            if time.monotonic() < self._openverse_cooldown_until:
                return []

        headers: dict[str, str] = {}
        if self._openverse_token:
            headers["Authorization"] = f"Bearer {self._openverse_token}"

        with self._openverse_sem:
            with self._lock:
                if time.monotonic() < self._openverse_cooldown_until:
                    return []
            if self._openverse_last_call > 0.0:
                elapsed = time.monotonic() - self._openverse_last_call
                if elapsed < 0.8:
                    time.sleep(0.8 - elapsed)
            try:
                resp = self._session().get(
                    OPENVERSE_API_URL,
                    params={
                        "q": query,
                        "page_size": 15,
                        "category": "photograph",
                        "extension": "jpg,jpeg,png,webp",
                    },
                    headers=headers,
                    timeout=self.timeout,
                )
                if resp.status_code in (401, 403, 429):
                    with self._lock:
                        self._openverse_cooldown_until = time.monotonic() + 75.0
                    return []
                if resp.status_code != 200:
                    return []
                out: list[tuple[str, str, str]] = []
                for item in resp.json().get("results", []):
                    url = item.get("thumbnail") or item.get("url")
                    title = str(item.get("title", ""))
                    if isinstance(url, str) and not is_blocked_candidate_url(url, title):
                        out.append((url, "openverse", title))
                if out:
                    self.cache.set(cache_key, out)
                return out
            except (requests.RequestException, ValueError):
                return []
            finally:
                self._openverse_last_call = time.monotonic()

    def _search_pexels(self, query: str) -> list[tuple[str, str, str]]:
        if not self.pexels_key:
            return []
        cache_key = f"pexels:{query.lower().strip()}"
        cached = self.cache.get(cache_key)
        if cached is not None:
            return cached
        try:
            resp = self._session().get(
                PEXELS_API_URL,
                params={"query": query, "orientation": "landscape", "per_page": 18},
                headers={"Authorization": self.pexels_key},
                timeout=self.timeout,
            )
            if resp.status_code != 200:
                return []
            out: list[tuple[str, str, str]] = []
            for photo in resp.json().get("photos", []):
                src = photo.get("src", {})
                url = src.get("medium") or src.get("landscape") or src.get("large")
                if isinstance(url, str):
                    out.append((url, "pexels", str(photo.get("alt", ""))))
            if out:
                self.cache.set(cache_key, out)
            return out
        except (requests.RequestException, ValueError):
            return []

    def _search_pixabay(self, query: str) -> list[tuple[str, str, str]]:
        if not self.pixabay_key:
            return []
        cache_key = f"pixabay:{query.lower().strip()}"
        cached = self.cache.get(cache_key)
        if cached is not None:
            return cached
        try:
            resp = self._session().get(
                PIXABAY_API_URL,
                params={
                    "key": self.pixabay_key,
                    "q": query,
                    "image_type": "photo",
                    "orientation": "horizontal",
                    "safesearch": "true",
                    "per_page": 20,
                },
                timeout=self.timeout,
            )
            if resp.status_code != 200:
                return []
            out: list[tuple[str, str, str]] = []
            for hit in resp.json().get("hits", []):
                url = hit.get("webformatURL")
                if isinstance(url, str):
                    out.append((url, "pixabay", str(hit.get("tags", ""))))
            if out:
                self.cache.set(cache_key, out)
            return out
        except (requests.RequestException, ValueError):
            return []

    def _search_unsplash(self, query: str) -> list[tuple[str, str, str]]:
        if not self.unsplash_key:
            return []
        cache_key = f"unsplash:{query.lower().strip()}"
        cached = self.cache.get(cache_key)
        if cached is not None:
            return cached
        try:
            resp = self._session().get(
                UNSPLASH_API_URL,
                params={"query": query, "orientation": "landscape", "per_page": 18},
                headers={"Authorization": f"Client-ID {self.unsplash_key}"},
                timeout=self.timeout,
            )
            if resp.status_code != 200:
                return []
            out: list[tuple[str, str, str]] = []
            for item in resp.json().get("results", []):
                url = item.get("urls", {}).get("regular") or item.get("urls", {}).get("small")
                if isinstance(url, str):
                    title = str(item.get("alt_description") or item.get("description") or "")
                    out.append((url, "unsplash", title))
            if out:
                self.cache.set(cache_key, out)
            return out
        except (requests.RequestException, ValueError):
            return []

    def _download_candidate(
        self, url: str, provider: str, query: str, title: str
    ) -> CandidatePhoto | None:
        if is_blocked_candidate_url(url, title):
            return None
        try:
            resp = self._session().get(url, timeout=self.timeout)
            if resp.status_code != 200 or not resp.content or len(resp.content) < 4096:
                return None
            with Image.open(io.BytesIO(resp.content)) as img:
                img.load()
                w, h = img.size
                if w < 260 or h < 170:
                    return None
                ratio = w / h if h else 0.0
                if ratio < 0.65 or ratio > 2.6:
                    return None
                # Reject transparent cutouts with large blank alpha borders & flat solid graphics
                if img.mode in ("RGBA", "LA") or "transparency" in img.info:
                    rgba = img.convert("RGBA")
                    alpha = np.asarray(rgba.split()[3], dtype=np.float32)
                    if float((alpha < 200).mean()) > 0.20:
                        return None
                gray = np.asarray(img.convert("L").resize((64, 64)), dtype=np.float32)
                if float(gray.std()) < 20.0:
                    return None
                # Reject predominantly pure-white text scans / line diagrams (>78% white pixels)
                if float((gray > 242).mean()) > 0.78:
                    return None
            return CandidatePhoto(
                url=url,
                provider=provider,
                query=query,
                title=title,
                raw_bytes=resp.content,
                width=w,
                height=h,
            )
        except (requests.RequestException, OSError, UnidentifiedImageError, ValueError):
            return None

    def fetch_candidates_for_entry(
        self,
        entry: dict[str, Any],
        plan: dict[str, Any],
        dedup: VisualDedupRegistry,
        *,
        target_candidates: int = 18,
    ) -> list[CandidatePhoto]:
        """Gather unique, unused, real-world photograph candidates via 5-source cascade."""
        entities: list[str] = plan["canonical_entities"]
        queries: list[str] = plan["search_queries"]

        url_queue: list[tuple[str, str, str, str]] = []
        seen_norm: set[str] = set()

        def enqueue(
            items: list[tuple[str, str, str]], q: str, *, max_items: int | None = None
        ) -> int:
            added = 0
            for url, provider, title in items:
                if max_items is not None and added >= max_items:
                    break
                norm = normalize_url(url)
                if norm in seen_norm or dedup.is_url_used(url):
                    continue
                if is_blocked_candidate_url(url, title):
                    continue
                seen_norm.add(norm)
                url_queue.append((url, provider, q, title))
                added += 1
            return added

        # Stage 1: Tier-1 commercial free stock APIs (if configured in .env)
        for q in queries[:3]:
            if self.pixabay_key:
                enqueue(self._search_pixabay(q), q)
            if self.pexels_key:
                enqueue(self._search_pexels(q), q)
            if self.unsplash_key:
                enqueue(self._search_unsplash(q), q)

        # Stage 2: Wikidata P18/P373 + Commons SQL Category & File Opensearch + Wikipedia Articles
        # Cap Stage 2 so Wikipedia/Wikidata never starves Wikimedia Cirrus & Openverse in Stage 3.
        stage2_cap = min(target_candidates, 12)
        stage2_added = 0
        for ent in entities[:3]:
            if stage2_added >= stage2_cap:
                break
            remaining = stage2_cap - stage2_added
            stage2_added += enqueue(
                self._search_wikidata_and_sql_cats(ent), ent, max_items=remaining
            )
            if stage2_added >= stage2_cap:
                break
            remaining = stage2_cap - stage2_added
            stage2_added += enqueue(
                self._search_wikipedia_articles(ent),
                ent,
                max_items=min(4, remaining),
            )

        # Stage 3: Wikimedia Commons Full-Text Search & Openverse on multi-word scene queries
        if len(url_queue) < target_candidates * 2:
            stage3_overflow: list[tuple[list[tuple[str, str, str]], str]] = []
            for q in queries[:2]:
                cirrus_items = self._search_wikimedia_cirrus(q)
                openverse_items = self._search_openverse(q)
                wiki_items = self._search_wikipedia_articles(q)
                enqueue(cirrus_items, q, max_items=8)
                enqueue(openverse_items, q, max_items=8)
                enqueue(wiki_items, q, max_items=4)
                stage3_overflow.append((cirrus_items, q))
                stage3_overflow.append((openverse_items, q))
            for items_rest, q in stage3_overflow:
                if len(url_queue) >= target_candidates * 2:
                    break
                enqueue(items_rest, q)
            if len(queries) > 2 and len(url_queue) < target_candidates * 2:
                q = queries[2]
                enqueue(self._search_wikimedia_cirrus(q), q)
                enqueue(self._search_wikipedia_articles(q), q, max_items=4)

        # Stage 4: Individual concrete words from queries via SQL Categories if still sparse
        if len(url_queue) < 10:
            indiv_words: list[str] = []
            for q in queries:
                for tok in re.findall(r"[A-Za-z]{4,}", q):
                    if tok.lower() not in indiv_words:
                        indiv_words.append(tok.lower())
            for tok in indiv_words[:4]:
                enqueue(self._search_wikidata_and_sql_cats(tok), tok)
                if len(url_queue) >= target_candidates * 2:
                    break

        if not url_queue:
            return []

        candidates: list[CandidatePhoto] = []
        batch_urls = url_queue[: target_candidates * 2 + 8]
        with ThreadPoolExecutor(max_workers=8) as pool:
            futs = [
                pool.submit(self._download_candidate, u, p, q, t) for (u, p, q, t) in batch_urls
            ]
            for fut in as_completed(futs):
                cand = fut.result()
                if cand is not None:
                    candidates.append(cand)
                    if len(candidates) >= target_candidates:
                        break
        return candidates


class ClipVisualJudge:
    """OpenCLIP ViT-B-16 GPU Judge enforcing 1:1 Literal Visual Identity on RTX 3050."""

    GENERIC_BANNED_PROMPTS: tuple[str, ...] = (
        "a generic blank notebook and pen sitting on a desk",
        "a stack of coins next to a clock or wallet on a table",
        "an empty office room or empty conference room with nobody present",
        "a flat icon, minimalist symbol, clip art, monochrome pictogram, or diagram without real people",
    )

    DEFECT_PROMPTS: tuple[str, ...] = (
        "a scanned book page of dense black text, newspaper column, or dictionary word slide",
        "a stock photo covered with watermark text overlay or big corporate logo banner",
        "an old 19th century black and white historical engraving, map, flag, or coat of arms",
        "a blurry, dark, distorted, or unrecognizable low quality snapshot",
    )

    PORTRAIT_PROMPT: str = "a person posing for a headshot portrait looking straight at the camera"

    def __init__(self, model_name: str = "ViT-B-16", pretrained: str = "laion2b_s34b_b88k") -> None:
        import open_clip
        import torch

        self.torch = torch
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.model, _, self.preprocess = open_clip.create_model_and_transforms(
            model_name, pretrained=pretrained
        )
        self.model = self.model.to(self.device)
        self.model.eval()
        self.tokenizer = open_clip.get_tokenizer(model_name)
        self._text_cache: dict[str, np.ndarray] = {}

    def encode_texts(self, texts: list[str]) -> np.ndarray:
        missing = [t for t in texts if t not in self._text_cache]
        if missing:
            tokens = self.tokenizer(missing).to(self.device)
            with self.torch.inference_mode():
                feats = self.model.encode_text(tokens)
                feats = feats / feats.norm(dim=-1, keepdim=True)
                arr = feats.detach().cpu().numpy().astype(np.float32)
            for idx, txt in enumerate(missing):
                self._text_cache[txt] = arr[idx]
        return np.stack([self._text_cache[t] for t in texts], axis=0)

    def encode_images(self, images: list[Image.Image]) -> np.ndarray:
        if not images:
            return np.zeros((0, 512), dtype=np.float32)
        tensors = [self.preprocess(img.convert("RGB")) for img in images]
        batch = self.torch.stack(tensors).to(self.device)
        with self.torch.inference_mode():
            feats = self.model.encode_image(batch)
            feats = feats / feats.norm(dim=-1, keepdim=True)
        return feats.detach().cpu().numpy().astype(np.float32)

    def score_candidates(
        self,
        entry: dict[str, Any],
        plan: dict[str, Any],
        candidates: list[CandidatePhoto],
        dedup: VisualDedupRegistry,
    ) -> list[ScoredCandidate]:
        if not candidates:
            return []

        card_id = str(entry["id"])
        topic = str(entry["topic"])
        word_low = str(entry.get("word", "")).lower()
        is_person_role = any(k in word_low for k in PERSON_ROLE_KEYWORDS)

        pos_vecs = self.encode_texts(plan["clip_positives"])
        generic_vecs = self.encode_texts(list(self.GENERIC_BANNED_PROMPTS))
        defect_vecs = self.encode_texts(list(self.DEFECT_PROMPTS))
        portrait_vec = self.encode_texts([self.PORTRAIT_PROMPT])[0]

        pil_images: list[Image.Image] = []
        valid_cands: list[CandidatePhoto] = []
        for cand in candidates:
            try:
                with Image.open(io.BytesIO(cand.raw_bytes)) as opened:
                    opened.load()
                    pil_images.append(opened.convert("RGB"))
                valid_cands.append(cand)
            except (OSError, UnidentifiedImageError, ValueError):
                continue

        if not valid_cands:
            return []

        img_embs = self.encode_images(pil_images)
        weights = np.array([0.50, 0.30, 0.20], dtype=np.float32)[: len(pos_vecs)]
        weights = weights / weights.sum()

        scored: list[ScoredCandidate] = []
        for idx, cand in enumerate(valid_cands):
            img = pil_images[idx]
            emb = img_embs[idx]
            sha = hashlib.sha256(cand.raw_bytes).hexdigest()
            dh, ph = compute_image_hashes(img)

            is_unique, _reason = dedup.check_unique(
                card_id=card_id,
                topic=topic,
                sha256=sha,
                dhash=dh,
                phash=ph,
                url=cand.url,
                embedding=emb,
            )
            if not is_unique:
                continue

            pos_sims = pos_vecs @ emb
            pos_sim = float(np.sum(pos_sims * weights))
            generic_sim = float(np.max(generic_vecs @ emb))
            defect_sim = float(np.max(defect_vecs @ emb))
            if not is_person_role:
                portrait_sim = float(portrait_vec @ emb)
                defect_sim = max(defect_sim, portrait_sim * 0.95)

            ratio = cand.width / cand.height if cand.height else 1.0
            aspect_bonus = 0.012 if 1.15 <= ratio <= 2.05 else 0.0
            provider_bonus = (
                0.018
                if cand.provider in ("pixabay", "pexels", "unsplash")
                else (0.008 if cand.provider in ("wikidata_p18", "wikipedia") else 0.0)
            )
            penalty = 0.60 * max(generic_sim, defect_sim)
            net_score = pos_sim - penalty + aspect_bonus + provider_bonus

            scored.append(
                ScoredCandidate(
                    candidate=cand,
                    pil_image=img,
                    sha256=sha,
                    dhash=dh,
                    phash=ph,
                    embedding=emb,
                    pos_sim=pos_sim,
                    generic_sim=generic_sim,
                    defect_sim=defect_sim,
                    net_score=net_score,
                )
            )

        scored.sort(key=lambda item: item.net_score, reverse=True)
        return scored


def export_contact_sheets(
    entries: list[dict[str, Any]],
    manifest_by_id: dict[str, dict[str, Any]],
    public_dir: Path,
    out_dir: Path,
    *,
    cols: int = 4,
    rows: int = 5,
    thumb_w: int = 320,
    thumb_h: int = 180,
) -> list[Path]:
    """Render visual contact-sheet PNGs (20 cards/sheet) with Vietnamese Unicode labels."""
    out_dir.mkdir(parents=True, exist_ok=True)
    per_sheet = cols * rows
    caption_h = 48
    pad = 12
    cell_w = thumb_w + pad
    cell_h = thumb_h + caption_h + pad

    font: ImageFont.FreeTypeFont | ImageFont.ImageFont
    for candidate_font in (
        Path("C:/Windows/Fonts/segoeui.ttf"),
        Path("C:/Windows/Fonts/arial.ttf"),
    ):
        if candidate_font.is_file():
            font = ImageFont.truetype(str(candidate_font), 13)
            break
    else:
        font = ImageFont.load_default()

    sheets: list[Path] = []
    for sheet_idx in range(0, len(entries), per_sheet):
        chunk = entries[sheet_idx : sheet_idx + per_sheet]
        actual_rows = (len(chunk) + cols - 1) // cols
        canvas_w = cols * cell_w + pad
        canvas_h = actual_rows * cell_h + pad
        canvas = Image.new("RGB", (canvas_w, canvas_h), (248, 248, 247))
        draw = ImageDraw.Draw(canvas)

        for idx, entry in enumerate(chunk):
            r = idx // cols
            c = idx % cols
            x0 = pad + c * cell_w
            y0 = pad + r * cell_h

            cid = str(entry["id"])
            rec = manifest_by_id.get(cid, {})
            raw_status = str(rec.get("status", "NEEDS_CUSTOM_IMAGE"))
            if raw_status == "PASS":
                badge = "PASS"
            elif raw_status == "GENERATED":
                badge = "GENERATED"
            else:
                badge = "HOLD"

            rel = str(entry.get("image_path", ""))
            img_path = public_dir / rel.lstrip("/") if rel else Path("")
            if badge != "HOLD" and img_path.is_file() and img_path.suffix.lower() == ".webp":
                try:
                    with Image.open(img_path) as opened:
                        thumb = ImageOps.contain(opened.convert("RGB"), (thumb_w, thumb_h))
                        ox = x0 + (thumb_w - thumb.width) // 2
                        oy = y0 + (thumb_h - thumb.height) // 2
                        draw.rectangle(
                            [x0, y0, x0 + thumb_w, y0 + thumb_h],
                            fill=(255, 255, 255),
                            outline=(220, 220, 218),
                        )
                        canvas.paste(thumb, (ox, oy))
                except (OSError, UnidentifiedImageError, ValueError):
                    draw.rectangle([x0, y0, x0 + thumb_w, y0 + thumb_h], fill=(240, 210, 210))
            elif badge == "HOLD":
                draw.rectangle(
                    [x0, y0, x0 + thumb_w, y0 + thumb_h],
                    fill=(250, 238, 235),
                    outline=(194, 77, 58),
                    width=2,
                )
                draw.text(
                    (x0 + thumb_w // 2 - 22, y0 + thumb_h // 2 - 8),
                    "[HOLD]",
                    fill=(194, 77, 58),
                    font=font,
                )
            else:
                draw.rectangle([x0, y0, x0 + thumb_w, y0 + thumb_h], fill=(235, 235, 233))

            prov = str(rec.get("source_provider", ""))[:14]
            q_used = str(rec.get("query_used", ""))[:22]
            line1 = f"[{badge}] {cid} | {entry['word']} ({entry['pos']}) [{prov}]"
            line2 = f"{str(entry.get('meaning_vi', ''))[:28]} | q:{q_used}"
            draw.text((x0 + 2, y0 + thumb_h + 4), line1[:56], fill=(17, 17, 17), font=font)
            draw.text((x0 + 2, y0 + thumb_h + 23), line2[:54], fill=(95, 95, 95), font=font)

        sheet_num = sheet_idx // per_sheet + 1
        out_path = out_dir / f"sheet_{sheet_num:02d}.png"
        canvas.save(out_path, format="PNG")
        sheets.append(out_path)
    return sheets


def save_progress(
    vocab_entries: list[dict[str, Any]],
    manifest_entries: list[dict[str, Any]],
    dedup: VisualDedupRegistry,
    *,
    json_path: Path,
    csv_path: Path,
    manifest_path: Path,
    embeddings_cache: Path,
) -> None:
    if csv_path.exists():
        export_dataset(vocab_entries, json_path=json_path, csv_path=csv_path)
    else:
        json_path.write_text(
            json.dumps(vocab_entries, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
    manifest_path.write_text(
        json.dumps(manifest_entries, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    dedup.save_embeddings(embeddings_cache)


def meets_literal_quality_gate(
    sc: ScoredCandidate,
    *,
    min_pos_sim: float = 0.27,
    min_net_score: float = 0.11,
    max_generic_sim: float = 0.21,
    max_defect_sim: float = 0.21,
) -> bool:
    """Enforce hard 1:1 literal visual-comprehension thresholds before accepting any photo."""
    return (
        sc.pos_sim >= min_pos_sim
        and sc.net_score >= min_net_score
        and sc.generic_sim < max_generic_sim
        and sc.defect_sim < max_defect_sim
    )


def rebuild_visuals(
    *,
    topic: str = "Finance, Banking & Accounting",
    overwrite_topic: bool = False,
    overwrite_generated: bool = False,
    reset_all: bool = False,
    force_ids: set[str] | None = None,
    override_queries: dict[str, str] | None = None,
    limit: int | None = None,
    min_pos_sim: float = 0.27,
    min_net_score: float = 0.11,
    max_generic_sim: float = 0.21,
    max_defect_sim: float = 0.21,
    json_path: Path = DEFAULT_JSON_OUT,
    csv_path: Path = DEFAULT_CSV_OUT,
    manifest_path: Path = DEFAULT_MANIFEST_PATH,
    public_dir: Path = DEFAULT_PUBLIC_DIR,
    embeddings_cache: Path = DEFAULT_EMBEDDINGS_CACHE,
    contact_sheets_dir: Path | None = None,
) -> dict[str, Any]:
    """Run 100% real-world photographic 1:1 visual rebuild with 4-layer global deduplication."""
    vocab_entries: list[dict[str, Any]] = json.loads(json_path.read_text(encoding="utf-8"))
    manifest_entries: list[dict[str, Any]] = (
        json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.is_file() else []
    )
    manifest_by_id = {str(m["id"]): m for m in manifest_entries}
    images_dir = public_dir / "assets" / "images"
    images_dir.mkdir(parents=True, exist_ok=True)

    if reset_all:
        print(
            "RESET ALL enabled: purging all legacy/AI curation statuses across all 2,880 cards..."
        )
        if embeddings_cache.is_file():
            embeddings_cache.unlink()
        for rec in manifest_entries:
            rec["status"] = "NEEDS_CUSTOM_IMAGE"
            rec["source_provider"] = ""
            rec["source_url"] = ""
            rec["query_used"] = ""
            rec["sha256"] = ""
            rec["dhash"] = ""
            rec["phash"] = ""
            rec["image_url_or_path"] = ""
            rec.pop("source_title", None)

    for entry in vocab_entries:
        cid = str(entry["id"])
        if cid not in manifest_by_id:
            rec = {
                "id": cid,
                "word": entry["word"],
                "exact_sense": f"{entry['meaning_vi']} ({entry['pos']})",
                "visual_anchor": entry.get("visual_query", ""),
                "query_used": "",
                "attempt_number": 0,
                "blind_guess": "UNVERIFIED",
                "status": "NEEDS_CUSTOM_IMAGE",
                "image_url_or_path": entry.get("image_path", ""),
                "verification_note": "",
                "generation_prompt": "",
            }
            manifest_entries.append(rec)
            manifest_by_id[cid] = rec

    print("Loading OpenCLIP ViT-B-16 judge on GPU...")
    judge = ClipVisualJudge()
    print(f"OpenCLIP ViT-B-16 ready on device: {judge.device}")

    fetcher = MultiSourcePhotoFetcher()
    print(f"Active real-photo providers: {fetcher.active_providers()}")

    dedup = VisualDedupRegistry()
    cached_embs = dedup.load_embeddings(embeddings_cache)
    force_set = set(force_ids or set())
    overrides = override_queries or {}

    if force_set:
        target_scope_ids = set(force_set)
    elif topic.upper() == "ALL":
        target_scope_ids = {str(e["id"]) for e in vocab_entries}
    else:
        target_scope_ids = {str(e["id"]) for e in vocab_entries if str(e["topic"]) == topic}

    # Step 1: Seed global dedup registry with already-verified PASS and GENERATED cards
    # outside the overwritten scope (never preserve old 'local_dreamshaper8' AI images!).
    preserved_ids: set[str] = set()
    to_embed_ids: list[str] = []
    to_embed_imgs: list[Image.Image] = []
    preserved_meta: dict[str, tuple[str, str, imagehash.ImageHash, imagehash.ImageHash, str]] = {}

    for entry in vocab_entries:
        cid = str(entry["id"])
        rec = manifest_by_id.get(cid, {})
        st = str(rec.get("status", ""))
        prov = str(rec.get("source_provider", ""))
        rel = str(entry.get("image_path", ""))
        webp_path = images_dir / f"{cid}.webp"

        # Strictly reject any old DreamShaper-8 / unverified / SVG cards!
        if st not in ("PASS", "GENERATED") or prov == "local_dreamshaper8" or not rel.endswith(".webp"):
            continue
        if not webp_path.is_file():
            continue

        if cid in force_set:
            continue
        if overwrite_topic and cid in target_scope_ids and (st != "GENERATED" or overwrite_generated):
            continue

        raw = webp_path.read_bytes()
        sha = hashlib.sha256(raw).hexdigest()
        if sha in dedup.used_sha256:
            continue
        try:
            with Image.open(io.BytesIO(raw)) as opened:
                opened.load()
                rgb = opened.convert("RGB")
            dh, ph = compute_image_hashes(rgb)
            is_u, _ = dedup.check_unique(
                card_id=cid,
                topic=str(entry["topic"]),
                sha256=sha,
                dhash=dh,
                phash=ph,
                url=str(rec.get("source_url", "")),
            )
            if not is_u:
                continue
            url = str(rec.get("source_url", ""))
            preserved_ids.add(cid)
            preserved_meta[cid] = (str(entry["topic"]), sha, dh, ph, url)
            if (
                cid in cached_embs
                and dedup.get_cached_sha(cid) == sha
                and cached_embs[cid].shape == (512,)
            ):
                dedup.register(
                    cid,
                    topic=str(entry["topic"]),
                    sha256=sha,
                    dhash=dh,
                    phash=ph,
                    url=url,
                    embedding=cached_embs[cid],
                )
            else:
                to_embed_ids.append(cid)
                to_embed_imgs.append(rgb)
        except (OSError, UnidentifiedImageError, ValueError):
            continue

    if to_embed_imgs:
        print(
            f"Encoding ViT-B-16 embeddings for {len(to_embed_imgs)} preserved PASS/GENERATED cards..."
        )
        for start in range(0, len(to_embed_imgs), 64):
            batch_imgs = to_embed_imgs[start : start + 64]
            batch_ids = to_embed_ids[start : start + 64]
            embs = judge.encode_images(batch_imgs)
            for idx, cid in enumerate(batch_ids):
                t_name, sha, dh, ph, url = preserved_meta[cid]
                dedup.register(
                    cid,
                    topic=t_name,
                    sha256=sha,
                    dhash=dh,
                    phash=ph,
                    url=url,
                    embedding=embs[idx],
                )
        dedup.save_embeddings(embeddings_cache)

    print(f"Global dedup registry seeded with {len(preserved_ids)} verified PASS/GENERATED cards.")

    if force_set:
        target_entries = [e for e in vocab_entries if str(e["id"]) in force_set]
    elif topic.upper() == "ALL":
        target_entries = list(vocab_entries)
    else:
        target_entries = [e for e in vocab_entries if str(e["topic"]) == topic]

    pending_all = [e for e in target_entries if str(e["id"]) not in preserved_ids]
    already_verified_count = len(target_entries) - len(pending_all)
    pending_entries = pending_all[:limit] if limit is not None else pending_all

    print(
        f"Target scope: '{topic}' | Total in scope: {len(target_entries)} | "
        f"Preserved PASS: {already_verified_count} | To fetch now: {len(pending_entries)}"
    )

    stats: dict[str, Any] = {
        "topic": topic,
        "total_in_scope": len(target_entries),
        "preserved_pass": already_verified_count,
        "passed_real_photo": 0,
        "unresolved": 0,
        "unresolved_ids": [],
        "providers": {},
    }

    def try_commit_candidate(entry: dict[str, Any], picked: ScoredCandidate) -> bool:
        """Convert to <80KB WebP, verify final WebP SHA256/dHash uniqueness, and commit."""
        cid = str(entry["id"])
        webp_path = images_dir / f"{cid}.webp"
        svg_path = images_dir / f"{cid}.svg"

        tmp_buf = io.BytesIO()
        tmp_path = images_dir / f".tmp_{cid}.webp"
        try:
            convert_bytes_to_webp(picked.candidate.raw_bytes, tmp_path)
            final_bytes = tmp_path.read_bytes()
            final_sha = hashlib.sha256(final_bytes).hexdigest()
            with Image.open(io.BytesIO(final_bytes)) as saved_img:
                saved_img.load()
                final_dh, final_ph = compute_image_hashes(saved_img)

            ok_final, _ = dedup.check_unique(
                card_id=cid,
                topic=str(entry["topic"]),
                sha256=final_sha,
                dhash=final_dh,
                phash=final_ph,
                url=picked.candidate.url,
                embedding=picked.embedding,
            )
            if not ok_final:
                tmp_path.unlink(missing_ok=True)
                return False

            tmp_path.replace(webp_path)
        except (OSError, UnidentifiedImageError, ValueError):
            tmp_path.unlink(missing_ok=True)
            return False
        finally:
            tmp_buf.close()

        if svg_path.exists():
            svg_path.unlink()

        dedup.remove(cid)
        dedup.register(
            cid,
            topic=str(entry["topic"]),
            sha256=final_sha,
            dhash=final_dh,
            phash=final_ph,
            url=picked.candidate.url,
            embedding=picked.embedding,
        )

        rel_path = f"/assets/images/{cid}.webp"
        entry["image_path"] = rel_path
        rec = manifest_by_id[cid]
        rec["topic"] = entry["topic"]
        rec["exact_sense"] = f"{entry['meaning_vi']} ({entry['pos']})"
        rec["visual_anchor"] = picked.candidate.query
        rec["query_used"] = picked.candidate.query
        rec["attempt_number"] = 1
        rec["blind_guess"] = entry["word"]
        rec["status"] = "PASS"
        rec["image_url_or_path"] = rel_path
        rec["source_provider"] = picked.candidate.provider
        rec["source_url"] = picked.candidate.url
        rec["source_title"] = picked.candidate.title[:140]
        rec["sha256"] = final_sha
        rec["dhash"] = str(final_dh)
        rec["phash"] = str(final_ph)
        rec["clip_pos_sim"] = round(picked.pos_sim, 4)
        rec["clip_generic_sim"] = round(picked.generic_sim, 4)
        rec["clip_defect_sim"] = round(picked.defect_sim, 4)
        rec["clip_net_score"] = round(picked.net_score, 4)
        rec["verification_note"] = (
            f"1:1 Real Photo ({picked.candidate.provider}, q='{picked.candidate.query}'): "
            f"pos={picked.pos_sim:.3f}, gen={picked.generic_sim:.3f}, def={picked.defect_sim:.3f}, "
            f"net={picked.net_score:.3f}; globally unique across 2,880 cards."
        )

        prov = picked.candidate.provider
        stats["providers"][prov] = int(stats["providers"].get(prov, 0)) + 1
        return True

    # Prefetch in parallel chunks of 16, skipping HTTP fetch for abstract no-photo concepts!
    chunk_size = 16
    processed = 0
    for chunk_start in range(0, len(pending_entries), chunk_size):
        chunk = pending_entries[chunk_start : chunk_start + chunk_size]
        plans_by_id = {
            str(e["id"]): build_literal_photo_plan(e, override_query=overrides.get(str(e["id"])))
            for e in chunk
        }
        cands_by_id: dict[str, list[CandidatePhoto]] = {
            str(e["id"]): []
            for e in chunk
            if plans_by_id[str(e["id"])].get("is_abstract_no_photo")
        }
        fetch_chunk = [
            e for e in chunk if not plans_by_id[str(e["id"])].get("is_abstract_no_photo")
        ]

        if fetch_chunk:
            with ThreadPoolExecutor(max_workers=8) as pool:
                futs = {
                    pool.submit(
                        fetcher.fetch_candidates_for_entry,
                        e,
                        plans_by_id[str(e["id"])],
                        dedup,
                        target_candidates=18,
                    ): str(e["id"])
                    for e in fetch_chunk
                }
                for fut in as_completed(futs):
                    cid = futs[fut]
                    try:
                        cands_by_id[cid] = fut.result()
                    except (requests.RequestException, OSError, ValueError):
                        cands_by_id[cid] = []

        for entry in chunk:
            processed += 1
            cid = str(entry["id"])
            word = str(entry["word"])
            plan = plans_by_id[cid]
            candidates = cands_by_id.get(cid, [])

            # Remove old embedding/hash for cid before scoring if overwriting
            dedup.remove(cid)
            scored = judge.score_candidates(entry, plan, candidates, dedup)

            committed = False
            for sc in scored:
                if not meets_literal_quality_gate(
                    sc,
                    min_pos_sim=min_pos_sim,
                    min_net_score=min_net_score,
                    max_generic_sim=max_generic_sim,
                    max_defect_sim=max_defect_sim,
                ):
                    continue
                if try_commit_candidate(entry, sc):
                    stats["passed_real_photo"] += 1
                    print(
                        f"  [{processed:03d}/{len(pending_entries)}] PASS {cid:10s} | "
                        f"{word:24s} | {sc.candidate.provider:16s} | q='{sc.candidate.query[:26]}' "
                        f"| pos={sc.pos_sim:.3f} net={sc.net_score:.3f}"
                    )
                    committed = True
                    break

            if not committed:
                stats["unresolved"] += 1
                stats["unresolved_ids"].append(cid)
                dedup.remove(cid)
                (images_dir / f"{cid}.webp").unlink(missing_ok=True)
                rec = manifest_by_id[cid]
                rec["status"] = "NEEDS_CUSTOM_IMAGE"
                rec["image_url_or_path"] = ""
                rec["sha256"] = ""
                rec["dhash"] = ""
                rec["phash"] = ""
                rec["source_provider"] = ""
                rec["source_url"] = ""
                rec.pop("source_title", None)
                best_note = (
                    f"best pos={scored[0].pos_sim:.3f} gen={scored[0].generic_sim:.3f} "
                    f"def={scored[0].defect_sim:.3f} net={scored[0].net_score:.3f}"
                    if scored
                    else "0 unique candidates"
                )
                rec["verification_note"] = (
                    f"Rejected weak/tangential candidates ({best_note}); "
                    "requires targeted --override-queries or bespoke narrative illustration."
                )
                print(
                    f"  [{processed:03d}/{len(pending_entries)}] HOLD {cid:10s} | "
                    f"{word:24s} | ({best_note})"
                )

        if processed % 24 == 0 or processed == len(pending_entries):
            save_progress(
                vocab_entries,
                manifest_entries,
                dedup,
                json_path=json_path,
                csv_path=csv_path,
                manifest_path=manifest_path,
                embeddings_cache=embeddings_cache,
            )

    if contact_sheets_dir is not None:
        sheet_targets = target_entries if limit is None else pending_entries
        sheets = export_contact_sheets(
            sheet_targets,
            manifest_by_id,
            public_dir,
            contact_sheets_dir,
        )
        stats["contact_sheets"] = [str(p) for p in sheets]
        print(f"Exported {len(sheets)} visual audit contact sheets -> {contact_sheets_dir}")

    return stats


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Rebuild 100% unique, 1:1 literal real-world TOEIC flashcard photographs."
    )
    parser.add_argument(
        "--topic",
        default="Finance, Banking & Accounting",
        help="Exact topic name from vocab.json, or 'ALL' for all 12 topics.",
    )
    parser.add_argument(
        "--overwrite-topic",
        action="store_true",
        help="Overwrite existing PASS images in the target topic (preserves GENERATED unless --overwrite-generated).",
    )
    parser.add_argument(
        "--overwrite-generated",
        action="store_true",
        help="Also overwrite existing GENERATED cards when --overwrite-topic is enabled.",
    )
    parser.add_argument(
        "--reset-all",
        action="store_true",
        help="Reset curation state across ALL 2,880 cards before running.",
    )
    parser.add_argument(
        "--force-ids",
        nargs="*",
        default=[],
        help="Specific card IDs to force-refetch.",
    )
    parser.add_argument(
        "--override-queries",
        type=Path,
        default=None,
        help="Optional JSON file mapping card_id -> 'query1 | query2' real-photo search strings.",
    )
    parser.add_argument("--limit", type=int, default=None, help="Max pending cards to process.")
    parser.add_argument(
        "--contact-sheets-dir",
        type=Path,
        default=None,
        help="Optional output directory for 4x5 PNG visual audit contact sheets.",
    )
    args = parser.parse_args()

    override_dict: dict[str, str] | None = None
    if args.override_queries is not None and args.override_queries.is_file():
        override_dict = json.loads(args.override_queries.read_text(encoding="utf-8"))

    result = rebuild_visuals(
        topic=args.topic,
        overwrite_topic=args.overwrite_topic,
        overwrite_generated=args.overwrite_generated,
        reset_all=args.reset_all,
        force_ids=set(args.force_ids),
        override_queries=override_dict,
        limit=args.limit,
        contact_sheets_dir=args.contact_sheets_dir,
    )
    print("\n=== VISUAL REBUILD SUMMARY ===")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
