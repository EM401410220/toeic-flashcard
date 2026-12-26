"""Render word-specific 16:9 zero-text HTML5/Canvas/SVG editorial scenes to <80KB WebP via headless Chrome."""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from html.parser import HTMLParser
from pathlib import Path
from typing import TYPE_CHECKING, Any

import imagehash
import numpy as np
from PIL import Image, UnidentifiedImageError

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from scripts.build_dataset import DEFAULT_CSV_OUT, DEFAULT_JSON_OUT
from scripts.curate_visuals import DEFAULT_MANIFEST_PATH, ingest_curated_images
from scripts.download_images import DEFAULT_PUBLIC_DIR, convert_bytes_to_webp

if TYPE_CHECKING:
    from scripts.rebuild_visuals import ClipVisualJudge, VisualDedupRegistry

_ALLOWED_XMLNS_PREFIXES = (
    "http://www.w3.org/2000/svg",
    "http://www.w3.org/1999/xhtml",
    "http://www.w3.org/1999/xlink",
)


class _BodyTextAndSvgGuardParser(HTMLParser):
    """Detect forbidden SVG text elements and any visible DOM text inside <body>."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.in_body = False
        self.skip_depth = 0
        self.forbidden_tags: list[str] = []
        self.visible_texts: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        if t in ("text", "tspan", "textpath"):
            self.forbidden_tags.append(t)
        if t == "body":
            self.in_body = True
        elif t in ("style", "script", "title"):
            self.skip_depth += 1

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t == "body":
            self.in_body = False
        elif t in ("style", "script", "title") and self.skip_depth > 0:
            self.skip_depth -= 1

    def handle_data(self, data: str) -> None:
        if self.in_body and self.skip_depth == 0:
            stripped = data.strip()
            if stripped:
                self.visible_texts.append(stripped)


def _strip_js_and_css_comments(raw: str) -> str:
    without_block = re.sub(r"/\*.*?\*/", " ", raw, flags=re.DOTALL)
    without_html_comments = re.sub(r"<!--.*?-->", " ", without_block, flags=re.DOTALL)
    return re.sub(r"//[^\n]*", " ", without_html_comments)


def assert_zero_text_html(html_str: str) -> None:
    """Reject any HTML/SVG/Canvas scene containing text elements, canvas text calls, or visible body text."""
    if not html_str or not html_str.strip():
        raise ValueError("Editorial HTML content is empty.")

    cleaned_no_comments = _strip_js_and_css_comments(html_str)
    if re.search(r"<\s*(?:text|tspan|textPath)\b", cleaned_no_comments, flags=re.IGNORECASE):
        raise ValueError("Forbidden SVG <text>/<tspan> element detected in editorial HTML.")

    if re.search(r"\b(?:fillText|strokeText)\s*\(", cleaned_no_comments):
        raise ValueError("Forbidden Canvas fillText/strokeText call detected in editorial HTML.")

    for match in re.finditer(r"https?://[^\s\"'<>)]+", cleaned_no_comments, flags=re.IGNORECASE):
        url = match.group(0)
        if not any(url.startswith(prefix) for prefix in _ALLOWED_XMLNS_PREFIXES):
            raise ValueError(f"Editorial HTML must be 100% offline self-contained; found URL: {url}")

    parser = _BodyTextAndSvgGuardParser()
    parser.feed(html_str)
    parser.close()

    if parser.forbidden_tags:
        raise ValueError(f"Forbidden SVG text tags detected: {parser.forbidden_tags}")
    if parser.visible_texts:
        preview = " | ".join(parser.visible_texts[:3])[:120]
        raise ValueError(f"Forbidden visible text nodes detected in <body>: {preview}")


def assert_editorial_richness(png_bytes: bytes) -> None:
    """Verify rendered scene has sufficient contrast, non-blank composition, and multi-region detail."""
    try:
        with Image.open(io.BytesIO(png_bytes)) as opened:
            opened.load()
            w, h = opened.size
            rgb = opened.convert("RGB")
    except (OSError, UnidentifiedImageError, ValueError) as exc:
        raise ValueError(f"Invalid rendered PNG bytes: {exc}") from exc

    if w < 640 or h < 360:
        raise ValueError(f"Rendered editorial image too small ({w}x{h}); expected >= 640x360.")
    if w <= h:
        raise ValueError(f"Rendered editorial image must be landscape 16:9 (got {w}x{h}).")

    arr = np.asarray(rgb, dtype=np.float32)
    gray = np.asarray(rgb.convert("L"), dtype=np.float32)

    std_contrast = float(gray.std())
    if std_contrast <= 20.0:
        raise ValueError(
            f"Editorial scene contrast too low (std={std_contrast:.2f} <= 20.0); blank or uniform."
        )

    # Reject predominantly solid / single-color backgrounds or blank rectangles.
    bg_pixel = arr[0, 0]
    diff_from_bg = np.max(np.abs(arr - bg_pixel), axis=-1)
    non_bg_mask = diff_from_bg > 12.0
    non_bg_ratio = float(non_bg_mask.mean())
    if non_bg_ratio < 0.06:
        raise ValueError(
            f"Editorial scene is too empty (non-background coverage={non_bg_ratio:.3f} < 0.06)."
        )
    if non_bg_ratio > 0.97:
        raise ValueError(
            f"Editorial scene lacks clean framing/background contrast (coverage={non_bg_ratio:.3f})."
        )

    # Ensure composition spans multiple regions (not a single tiny icon or solid strip).
    grid_rows, grid_cols = 4, 4
    cell_h = h // grid_rows
    cell_w = w // grid_cols
    active_cells = 0
    for r in range(grid_rows):
        for c in range(grid_cols):
            cell = non_bg_mask[r * cell_h : (r + 1) * cell_h, c * cell_w : (c + 1) * cell_w]
            if float(cell.mean()) > 0.02:
                active_cells += 1
    if active_cells < 4:
        raise ValueError(
            f"Editorial scene lacks multi-part spatial composition (active_cells={active_cells}/16 < 4)."
        )

    # Require distinct color/tonal variation across foreground elements (at least 3 quantized clusters).
    quantized = (arr[non_bg_mask] // 32).astype(np.int32)
    unique_bins = len({(int(r), int(g), int(b)) for r, g, b in quantized[::16]})
    if unique_bins < 3:
        raise ValueError(
            f"Editorial scene lacks multi-tone detail (unique_color_bins={unique_bins} < 3)."
        )


def find_chrome_binary(explicit_path: Path | None = None) -> Path:
    """Locate local headless Chrome/Chromium/Edge binary on Windows."""
    if explicit_path is not None:
        if explicit_path.is_file():
            return explicit_path
        raise FileNotFoundError(f"Configured Chrome binary not found: {explicit_path}")

    local_appdata = os.environ.get("LOCALAPPDATA", "")
    candidates: list[Path] = []
    if local_appdata:
        ms_pw = Path(local_appdata) / "ms-playwright"
        if ms_pw.is_dir():
            candidates.extend(sorted(ms_pw.glob("chromium-*/chrome-win*/chrome.exe"), reverse=True))

    candidates.extend(
        [
            Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
            Path(r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"),
            Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
            Path(r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"),
        ]
    )

    for cand in candidates:
        if cand.is_file():
            return cand

    for exe_name in ("chrome", "chromium", "msedge"):
        found = shutil.which(exe_name)
        if found:
            return Path(found)

    raise FileNotFoundError(
        "No local Chromium, Google Chrome, or Microsoft Edge binary found for headless rendering."
    )


def render_html_to_png_bytes(
    html_str: str,
    *,
    width: int = 1280,
    height: int = 720,
    timeout: float = 30.0,
    chrome_path: Path | None = None,
) -> bytes:
    """Render offline self-contained HTML to PNG bytes using local headless Chrome/Chromium."""
    assert_zero_text_html(html_str)
    binary = find_chrome_binary(chrome_path)

    with tempfile.TemporaryDirectory(prefix="editorial_render_") as tmp_dir_str:
        tmp_dir = Path(tmp_dir_str)
        html_path = tmp_dir / "scene.html"
        png_path = tmp_dir / "scene.png"
        user_data_dir = tmp_dir / "chrome_profile"
        user_data_dir.mkdir(parents=True, exist_ok=True)

        html_path.write_text(html_str, encoding="utf-8")

        cmd = [
            str(binary),
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--disable-dev-shm-usage",
            "--disable-extensions",
            "--disable-background-networking",
            "--no-first-run",
            "--no-default-browser-check",
            "--hide-scrollbars",
            f"--user-data-dir={user_data_dir}",
            f"--window-size={width},{height}",
            f"--screenshot={png_path}",
            html_path.as_uri(),
        ]
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
        if proc.returncode != 0 or not png_path.is_file() or png_path.stat().st_size == 0:
            raise RuntimeError(
                f"Headless Chrome render failed (exit={proc.returncode}): "
                f"{proc.stderr.strip()[:400]}"
            )
        return png_path.read_bytes()


def check_editorial_clip_and_dedup(
    image_bytes: bytes,
    *,
    card_id: str,
    topic: str,
    judge: ClipVisualJudge | None = None,
    dedup: VisualDedupRegistry | None = None,
    max_generic_sim: float = 0.21,
    max_defect_sim: float = 0.21,
) -> dict[str, Any]:
    """Run OpenCLIP generic/defect guard and 4-layer VisualDedupRegistry uniqueness check."""
    with Image.open(io.BytesIO(image_bytes)) as opened:
        opened.load()
        rgb = opened.convert("RGB")

    sha = hashlib.sha256(image_bytes).hexdigest()
    dh = imagehash.dhash(rgb, hash_size=8)
    ph = imagehash.phash(rgb, hash_size=8)

    emb: np.ndarray | None = None
    generic_sim: float | None = None
    defect_sim: float | None = None

    if judge is not None:
        emb = judge.encode_images([rgb])[0]
        generic_vecs = judge.encode_texts(list(judge.GENERIC_BANNED_PROMPTS))
        defect_vecs = judge.encode_texts(list(judge.DEFECT_PROMPTS))
        generic_sim = float(np.max(generic_vecs @ emb))
        defect_sim = float(np.max(defect_vecs @ emb))
        if generic_sim >= max_generic_sim:
            raise ValueError(
                f"Editorial scene for {card_id} failed generic_sim guard "
                f"({generic_sim:.3f} >= {max_generic_sim:.3f})."
            )
        if defect_sim >= max_defect_sim:
            raise ValueError(
                f"Editorial scene for {card_id} failed defect_sim guard "
                f"({defect_sim:.3f} >= {max_defect_sim:.3f})."
            )

    if dedup is not None:
        is_unique, reason = dedup.check_unique(
            card_id=card_id,
            topic=topic,
            sha256=sha,
            dhash=dh,
            phash=ph,
            embedding=emb,
        )
        if not is_unique:
            raise ValueError(f"Editorial scene for {card_id} failed 4-layer dedup: {reason}")
        for other_id, other_dh in dedup.dhashes.items():
            if other_id == card_id:
                continue
            dist_d = dh - other_dh
            if dist_d < 10:
                raise ValueError(
                    f"Editorial scene for {card_id} failed strict ingest dHash guard "
                    f"(dist={dist_d} < 10 with {other_id})."
                )
        for other_id, other_ph in dedup.phashes.items():
            if other_id == card_id:
                continue
            dist_p = ph - other_ph
            if dist_p < 10:
                raise ValueError(
                    f"Editorial scene for {card_id} failed strict ingest pHash guard "
                    f"(dist={dist_p} < 10 with {other_id})."
                )

    return {
        "sha256": sha,
        "dhash": str(dh),
        "phash": str(ph),
        "generic_sim": generic_sim,
        "defect_sim": defect_sim,
        "embedding": emb,
    }


def render_editorial_scene_to_webp(
    html_str: str,
    output_webp_path: Path,
    *,
    card_id: str = "",
    topic: str = "",
    judge: ClipVisualJudge | None = None,
    dedup: VisualDedupRegistry | None = None,
    chrome_path: Path | None = None,
    timeout: float = 30.0,
    max_width: int = 640,
    target_max_bytes: int = 80 * 1024,
    max_generic_sim: float = 0.21,
    max_defect_sim: float = 0.21,
) -> dict[str, Any]:
    """Render HTML editorial scene -> richness check -> <80KB WebP -> optional CLIP/dedup check."""
    png_bytes = render_html_to_png_bytes(
        html_str,
        width=1280,
        height=720,
        timeout=timeout,
        chrome_path=chrome_path,
    )
    assert_editorial_richness(png_bytes)

    with tempfile.TemporaryDirectory(prefix="editorial_webp_") as tmp_dir_str:
        tmp_webp = Path(tmp_dir_str) / "scene.webp"
        convert_bytes_to_webp(
            png_bytes,
            tmp_webp,
            max_width=max_width,
            target_max_bytes=target_max_bytes,
        )
        webp_bytes = tmp_webp.read_bytes()

        check_info = check_editorial_clip_and_dedup(
            webp_bytes,
            card_id=card_id or output_webp_path.stem,
            topic=topic,
            judge=judge,
            dedup=dedup,
            max_generic_sim=max_generic_sim,
            max_defect_sim=max_defect_sim,
        )

        output_webp_path.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(tmp_webp, output_webp_path)

    return {
        "output_path": str(output_webp_path),
        "bytes": len(webp_bytes),
        "sha256": check_info["sha256"],
        "dhash": check_info["dhash"],
        "phash": check_info["phash"],
        "generic_sim": check_info["generic_sim"],
        "defect_sim": check_info["defect_sim"],
    }


def _resolve_embeddings_cache_path(
    manifest_path: Path,
    public_dir: Path,
    embeddings_cache: Path | None = None,
) -> Path:
    if embeddings_cache is not None:
        return embeddings_cache
    if manifest_path == DEFAULT_MANIFEST_PATH and public_dir == DEFAULT_PUBLIC_DIR:
        return PROJECT_ROOT / "scripts" / ".visual_embeddings.npz"
    return manifest_path.parent / ".visual_embeddings.npz"


def _seed_judge_and_dedup(
    vocab_entries: list[dict[str, Any]],
    *,
    manifest_path: Path,
    public_dir: Path,
    embeddings_cache: Path,
    exclude_ids: set[str] | None = None,
    verify_clip: bool = True,
) -> tuple[ClipVisualJudge | None, VisualDedupRegistry]:
    from scripts.rebuild_visuals import (
        ClipVisualJudge,
        VisualDedupRegistry,
        compute_image_hashes,
    )

    judge = ClipVisualJudge() if verify_clip else None
    dedup = VisualDedupRegistry()
    manifest: list[dict[str, Any]] = (
        json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.is_file() else []
    )
    manifest_by_id = {str(m["id"]): m for m in manifest}
    images_dir = public_dir / "assets" / "images"
    cached_embs = dedup.load_embeddings(embeddings_cache) if verify_clip else {}
    excluded = exclude_ids or set()

    to_embed_ids: list[str] = []
    to_embed_imgs: list[Image.Image] = []
    meta: dict[str, tuple[str, str, imagehash.ImageHash, imagehash.ImageHash, str]] = {}

    for other in vocab_entries:
        oid = str(other["id"])
        if oid in excluded:
            continue
        rec = manifest_by_id.get(oid, {})
        if str(rec.get("status", "")) not in ("PASS", "GENERATED"):
            continue
        wp = images_dir / f"{oid}.webp"
        if not wp.is_file():
            continue
        try:
            raw = wp.read_bytes()
            sha = hashlib.sha256(raw).hexdigest()
            with Image.open(io.BytesIO(raw)) as im:
                im.load()
                rgb = im.convert("RGB")
            dh, ph = compute_image_hashes(rgb)
            ot = str(other.get("topic", ""))
            url = str(rec.get("source_url", ""))
            if not verify_clip:
                dedup.register(
                    oid,
                    topic=ot,
                    sha256=sha,
                    dhash=dh,
                    phash=ph,
                    url=url,
                    embedding=None,
                )
                continue
            cid_emb = cached_embs.get(oid)
            if (
                cid_emb is not None
                and dedup.get_cached_sha(oid) == sha
                and cid_emb.shape == (512,)
            ):
                dedup.register(
                    oid,
                    topic=ot,
                    sha256=sha,
                    dhash=dh,
                    phash=ph,
                    url=url,
                    embedding=cid_emb,
                )
                continue
            meta[oid] = (ot, sha, dh, ph, url)
            to_embed_ids.append(oid)
            to_embed_imgs.append(rgb)
        except (OSError, UnidentifiedImageError, ValueError):
            continue

    if verify_clip and judge is not None and to_embed_imgs:
        for start in range(0, len(to_embed_imgs), 64):
            embs = judge.encode_images(to_embed_imgs[start : start + 64])
            for idx, oid in enumerate(to_embed_ids[start : start + 64]):
                ot, sha, dh, ph, url = meta[oid]
                dedup.register(
                    oid,
                    topic=ot,
                    sha256=sha,
                    dhash=dh,
                    phash=ph,
                    url=url,
                    embedding=embs[idx],
                )

    return judge, dedup


def render_and_ingest_editorial_html(
    html_str: str,
    *,
    card_id: str,
    json_path: Path = DEFAULT_JSON_OUT,
    csv_path: Path = DEFAULT_CSV_OUT,
    manifest_path: Path = DEFAULT_MANIFEST_PATH,
    public_dir: Path = DEFAULT_PUBLIC_DIR,
    verify_clip: bool = True,
    chrome_path: Path | None = None,
) -> dict[str, Any]:
    """Render an HTML scene for a vocabulary card, verify CLIP + 4-layer dedup, and ingest."""
    vocab_entries: list[dict[str, Any]] = json.loads(json_path.read_text(encoding="utf-8"))
    entry = next((e for e in vocab_entries if str(e["id"]) == card_id), None)
    if entry is None:
        raise ValueError(f"Card ID '{card_id}' not found in {json_path}")

    topic = str(entry.get("topic", ""))
    judge: ClipVisualJudge | None = None
    dedup: VisualDedupRegistry | None = None

    if verify_clip:
        emb_cache = _resolve_embeddings_cache_path(manifest_path, public_dir)
        judge, dedup = _seed_judge_and_dedup(
            vocab_entries,
            manifest_path=manifest_path,
            public_dir=public_dir,
            embeddings_cache=emb_cache,
            exclude_ids={card_id},
            verify_clip=True,
        )

    with tempfile.TemporaryDirectory(prefix="editorial_stage_") as stage_dir_str:
        stage_dir = Path(stage_dir_str)
        staged_webp = stage_dir / f"{card_id}.webp"
        summary = render_editorial_scene_to_webp(
            html_str,
            staged_webp,
            card_id=card_id,
            topic=topic,
            judge=judge,
            dedup=dedup,
            chrome_path=chrome_path,
        )
        ingested = ingest_curated_images(
            source_dir=stage_dir,
            status="GENERATED",
            json_path=json_path,
            csv_path=csv_path,
            manifest_path=manifest_path,
            public_dir=public_dir,
        )
        summary["ingested"] = ingested
        return summary


def batch_render_and_ingest_editorial_html(
    items: list[dict[str, str]],
    *,
    json_path: Path = DEFAULT_JSON_OUT,
    csv_path: Path = DEFAULT_CSV_OUT,
    manifest_path: Path = DEFAULT_MANIFEST_PATH,
    public_dir: Path = DEFAULT_PUBLIC_DIR,
    embeddings_cache: Path | None = None,
    verify_clip: bool = True,
    chrome_path: Path | None = None,
    max_workers: int = 8,
    timeout: float = 30.0,
    max_width: int = 640,
    target_max_bytes: int = 80 * 1024,
    max_generic_sim: float = 0.21,
    max_defect_sim: float = 0.21,
) -> dict[str, Any]:
    """Render & ingest a batch of HTML editorial scenes with shared CLIP/dedup & 1 commit."""
    vocab_entries: list[dict[str, Any]] = json.loads(json_path.read_text(encoding="utf-8"))
    vocab_by_id = {str(e["id"]): e for e in vocab_entries}

    failed: dict[str, str] = {}
    render_tasks: list[tuple[str, str]] = []
    seen_ids: set[str] = set()

    for idx, item in enumerate(items):
        cid = str(item.get("card_id", "")).strip()
        if not cid:
            failed[f"item_{idx}"] = "Missing non-empty 'card_id' in batch item."
            continue
        if cid in seen_ids:
            failed[f"{cid}#dup_{idx}"] = f"Duplicate card_id '{cid}' in batch."
            continue
        seen_ids.add(cid)

        if cid not in vocab_by_id:
            failed[cid] = f"Card ID '{cid}' not found in {json_path}"
            continue

        raw_html = item.get("html")
        raw_path = item.get("html_path")
        if raw_html is not None:
            html_str = str(raw_html)
        elif raw_path:
            try:
                html_str = Path(raw_path).read_text(encoding="utf-8")
            except OSError as exc:
                failed[cid] = f"Unable to read html_path '{raw_path}': {exc}"
                continue
        else:
            failed[cid] = f"Missing 'html' or 'html_path' for card '{cid}'."
            continue

        render_tasks.append((cid, html_str))

    if not render_tasks:
        return {
            "total": len(items),
            "succeeded": [],
            "failed": failed,
            "ingested": 0,
            "results": {},
        }

    with tempfile.TemporaryDirectory(prefix="editorial_batch_") as tmp_dir_str:
        tmp_dir = Path(tmp_dir_str)
        render_dir = tmp_dir / "rendered"
        stage_dir = tmp_dir / "stage"
        render_dir.mkdir(parents=True, exist_ok=True)
        stage_dir.mkdir(parents=True, exist_ok=True)

        def _render_single_to_webp(cid: str, html_str: str) -> bytes:
            png_bytes = render_html_to_png_bytes(
                html_str,
                width=1280,
                height=720,
                timeout=timeout,
                chrome_path=chrome_path,
            )
            assert_editorial_richness(png_bytes)
            tmp_webp = render_dir / f"{cid}.webp"
            convert_bytes_to_webp(
                png_bytes,
                tmp_webp,
                max_width=max_width,
                target_max_bytes=target_max_bytes,
            )
            return tmp_webp.read_bytes()

        rendered_webp: dict[str, bytes] = {}
        workers = max(1, min(max_workers, len(render_tasks)))
        with ThreadPoolExecutor(max_workers=workers) as pool:
            futs = {
                pool.submit(_render_single_to_webp, cid, html_str): cid
                for cid, html_str in render_tasks
            }
            for fut in as_completed(futs):
                cid = futs[fut]
                try:
                    rendered_webp[cid] = fut.result()
                except (
                    ValueError,
                    RuntimeError,
                    OSError,
                    UnidentifiedImageError,
                    subprocess.SubprocessError,
                ) as exc:
                    failed[cid] = str(exc)

        if not rendered_webp:
            return {
                "total": len(items),
                "succeeded": [],
                "failed": failed,
                "ingested": 0,
                "results": {},
            }

        emb_cache_path = _resolve_embeddings_cache_path(manifest_path, public_dir, embeddings_cache)
        judge, dedup = _seed_judge_and_dedup(
            vocab_entries,
            manifest_path=manifest_path,
            public_dir=public_dir,
            embeddings_cache=emb_cache_path,
            exclude_ids=None,
            verify_clip=verify_clip,
        )

        succeeded: list[str] = []
        results_by_id: dict[str, dict[str, Any]] = {}

        for cid, _html_str in render_tasks:
            webp_bytes = rendered_webp.get(cid)
            if webp_bytes is None:
                continue
            topic = str(vocab_by_id[cid].get("topic", ""))
            try:
                check_info = check_editorial_clip_and_dedup(
                    webp_bytes,
                    card_id=cid,
                    topic=topic,
                    judge=judge,
                    dedup=dedup,
                    max_generic_sim=max_generic_sim,
                    max_defect_sim=max_defect_sim,
                )
            except (ValueError, RuntimeError, OSError, UnidentifiedImageError) as exc:
                failed[cid] = str(exc)
                continue

            dh_obj = imagehash.hex_to_hash(check_info["dhash"])
            ph_obj = imagehash.hex_to_hash(check_info["phash"])
            dedup.remove(cid)
            dedup.register(
                cid,
                topic=topic,
                sha256=check_info["sha256"],
                dhash=dh_obj,
                phash=ph_obj,
                url="",
                embedding=check_info.get("embedding"),
            )
            (stage_dir / f"{cid}.webp").write_bytes(webp_bytes)
            succeeded.append(cid)
            results_by_id[cid] = {
                "bytes": len(webp_bytes),
                "sha256": check_info["sha256"],
                "dhash": check_info["dhash"],
                "phash": check_info["phash"],
                "generic_sim": check_info["generic_sim"],
                "defect_sim": check_info["defect_sim"],
            }

        ingested = 0
        if succeeded:
            ingested = ingest_curated_images(
                source_dir=stage_dir,
                status="GENERATED",
                json_path=json_path,
                csv_path=csv_path,
                manifest_path=manifest_path,
                public_dir=public_dir,
            )
            if verify_clip:
                images_dir = public_dir / "assets" / "images"
                for cid in succeeded:
                    committed_webp = images_dir / f"{cid}.webp"
                    if not committed_webp.is_file():
                        continue
                    final_bytes = committed_webp.read_bytes()
                    final_sha = hashlib.sha256(final_bytes).hexdigest()
                    if dedup.card_shas.get(cid) != final_sha:
                        emb = dedup.embeddings.get(cid)
                        dh_obj = dedup.dhashes[cid]
                        ph_obj = dedup.phashes[cid]
                        topic = dedup.card_topics.get(cid, "")
                        dedup.remove(cid)
                        dedup.register(
                            cid,
                            topic=topic,
                            sha256=final_sha,
                            dhash=dh_obj,
                            phash=ph_obj,
                            url="",
                            embedding=emb,
                        )
                        results_by_id[cid]["sha256"] = final_sha
                        results_by_id[cid]["bytes"] = len(final_bytes)
                dedup.save_embeddings(emb_cache_path)

    return {
        "total": len(items),
        "succeeded": succeeded,
        "failed": failed,
        "ingested": ingested,
        "results": results_by_id,
    }


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Render 16:9 zero-text HTML editorial scene to <80KB WebP via headless Chrome."
    )
    parser.add_argument("--html", type=Path, default=None, help="Path to self-contained HTML scene.")
    parser.add_argument(
        "--batch-json",
        type=Path,
        default=None,
        help="Path to JSON list of {'card_id': '...', 'html_path': '...'} or {'card_id': '...', 'html': '...'} items.",
    )
    parser.add_argument("--out", type=Path, default=None, help="Output .webp path.")
    parser.add_argument("--card-id", type=str, default="", help="TOEIC card ID (e.g. toeic-001).")
    parser.add_argument(
        "--ingest",
        action="store_true",
        help="Validate and ingest directly into vocab.json / visual_curation_manifest.json.",
    )
    parser.add_argument(
        "--no-clip",
        action="store_true",
        help="Skip OpenCLIP judge & embedding dedup (still enforces zero-text, richness, <80KB WebP).",
    )
    args = parser.parse_args()

    if args.batch_json is not None:
        raw_items = json.loads(args.batch_json.read_text(encoding="utf-8"))
        if not isinstance(raw_items, list):
            raise SystemExit("--batch-json must point to a JSON array.")
        resolved_items: list[dict[str, str]] = []
        base_dir = args.batch_json.parent
        for raw_item in raw_items:
            item_copy = dict(raw_item)
            hp = item_copy.get("html_path")
            if isinstance(hp, str) and hp:
                p = Path(hp)
                if not p.is_absolute() and not p.is_file() and (base_dir / p).is_file():
                    item_copy["html_path"] = str(base_dir / p)
            resolved_items.append(item_copy)
        result = batch_render_and_ingest_editorial_html(
            resolved_items,
            verify_clip=not args.no_clip,
        )
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return

    if args.html is None:
        parser.error("Either --html or --batch-json is required.")

    html_str = args.html.read_text(encoding="utf-8")
    if args.ingest:
        if not args.card_id:
            raise SystemExit("--card-id is required when --ingest is set.")
        result = render_and_ingest_editorial_html(
            html_str,
            card_id=args.card_id,
            verify_clip=not args.no_clip,
        )
    else:
        out_path = args.out or Path(f"{args.card_id or args.html.stem}.webp")
        result = render_editorial_scene_to_webp(
            html_str,
            out_path,
            card_id=args.card_id or out_path.stem,
        )
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
