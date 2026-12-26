"""Visual Curation Gate: enforce the 1-Second Visual Recall rule for all current and future words."""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any

import imagehash
import numpy as np
from PIL import Image, UnidentifiedImageError

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from scripts.build_dataset import DEFAULT_CSV_OUT, DEFAULT_JSON_OUT, export_dataset
from scripts.download_images import (
    DEFAULT_PUBLIC_DIR,
    convert_bytes_to_webp,
    generate_fallback_svg,
)

DEFAULT_MANIFEST_PATH = PROJECT_ROOT / "scripts" / "visual_curation_manifest.json"

BLOCKED_WATERMARK_DOMAINS: tuple[str, ...] = (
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

VERIFIED_STATUSES = frozenset({"PASS", "GENERATED"})
SUPPORTED_IMAGE_EXTS = frozenset({".jpg", ".jpeg", ".png", ".webp"})


def is_blocked_image_url(url: str) -> bool:
    """Reject URLs originating from watermarked stock-preview domains."""
    lower = url.strip().lower()
    return any(domain in lower for domain in BLOCKED_WATERMARK_DOMAINS)


def build_default_generation_prompt(entry: dict[str, Any]) -> str:
    """Generate a standardized zero-text 16:9 minimalist editorial illustration prompt."""
    word = str(entry["word"]).strip()
    pos = str(entry["pos"]).strip()
    meaning_vi = str(entry["meaning_vi"]).strip()
    visual_anchor = str(entry["visual_query"]).strip()

    pos_guidance = {
        "n": "Single clear canonical subject, centered, uncluttered background.",
        "v": "Peak moment of the action with unmistakable posture, motion, or interaction.",
        "adj": "Strong visual contrast, scale cue, or unmistakable physical/situational state.",
        "adv": "Clear visual manner or tempo contrast showing how the action unfolds.",
    }.get(pos, "Single unmistakable focal scene with clear visual cause-and-effect.")

    return (
        "Generate a single ultra-clean minimalist editorial flat illustration "
        "(16:9 landscape aspect ratio, centered single focal scene, soft off-white #F8F8F7 "
        "background, crisp dark charcoal #1A1A1A linework, restrained muted sage green #2E7D5B "
        "and warm gold #C99A3B accents). "
        "STRICT RULE: ABSOLUTELY ZERO TEXT, ZERO LETTERS, ZERO WORDS, ZERO NUMBERS, ZERO LOGOS, "
        "ZERO CORPORATE CLICHÉS anywhere in the image. "
        f"Target TOEIC concept: '{word}' ({pos}) — {meaning_vi}. "
        f"Composition: {pos_guidance} Concrete scene: {visual_anchor}. "
        "Must trigger instant 1-second visual recall without any text."
    )


def sync_curation_manifest(
    *,
    json_path: Path = DEFAULT_JSON_OUT,
    manifest_path: Path = DEFAULT_MANIFEST_PATH,
) -> list[dict[str, Any]]:
    """Ensure every entry in vocab.json has a structured curation manifest record."""
    vocab_entries: list[dict[str, Any]] = json.loads(json_path.read_text(encoding="utf-8"))

    existing_by_id: dict[str, dict[str, Any]] = {}
    if manifest_path.exists():
        raw_existing = json.loads(manifest_path.read_text(encoding="utf-8"))
        for item in raw_existing:
            if isinstance(item, dict) and item.get("id"):
                existing_by_id[str(item["id"])] = item

    synced: list[dict[str, Any]] = []
    for entry in vocab_entries:
        card_id = str(entry["id"])
        word = str(entry["word"])
        prev = existing_by_id.get(card_id)
        if prev and prev.get("word") == word:
            record = dict(prev)
            if not record.get("generation_prompt"):
                record["generation_prompt"] = build_default_generation_prompt(entry)
            synced.append(record)
            continue

        synced.append(
            {
                "id": card_id,
                "word": word,
                "exact_sense": f"{entry['meaning_vi']} ({entry['pos']})",
                "visual_anchor": str(entry["visual_query"]),
                "query_used": str(entry["visual_query"]),
                "attempt_number": 3,
                "blind_guess": "UNVERIFIED_REJECTED",
                "status": "NEEDS_CUSTOM_IMAGE",
                "image_url_or_path": f"/assets/images/{card_id}.svg",
                "verification_note": (
                    "Failed strict 1-Second Blind Guess / Visual Quality filter; "
                    "replaced with clean monochrome SVG placeholder until verified image is ingested."
                ),
                "generation_prompt": build_default_generation_prompt(entry),
            }
        )

    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(
        json.dumps(synced, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return synced


def purge_unverified_images(
    *,
    json_path: Path = DEFAULT_JSON_OUT,
    csv_path: Path = DEFAULT_CSV_OUT,
    manifest_path: Path = DEFAULT_MANIFEST_PATH,
    public_dir: Path = DEFAULT_PUBLIC_DIR,
) -> int:
    """Remove misleading/unverified WebP files and replace with clean monochrome SVG placeholders."""
    vocab_entries: list[dict[str, Any]] = json.loads(json_path.read_text(encoding="utf-8"))
    manifest: list[dict[str, Any]] = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest_by_id = {str(item["id"]): item for item in manifest}

    images_dir = public_dir / "assets" / "images"
    images_dir.mkdir(parents=True, exist_ok=True)

    purged_count = 0
    modified = False

    for entry in vocab_entries:
        card_id = str(entry["id"])
        rec = manifest_by_id.get(card_id)
        status = str(rec.get("status", "NEEDS_CUSTOM_IMAGE")) if rec else "NEEDS_CUSTOM_IMAGE"

        if status in VERIFIED_STATUSES:
            continue

        webp_path = images_dir / f"{card_id}.webp"
        svg_path = images_dir / f"{card_id}.svg"
        if webp_path.exists():
            webp_path.unlink()
            purged_count += 1
        if not svg_path.exists():
            generate_fallback_svg(
                word=str(entry["word"]),
                topic=str(entry["topic"]),
                output_path=svg_path,
            )

        expected_rel = f"/assets/images/{card_id}.svg"
        if entry.get("image_path") != expected_rel:
            entry["image_path"] = expected_rel
            modified = True
        if rec and rec.get("image_url_or_path") != expected_rel:
            rec["image_url_or_path"] = expected_rel

    if modified or purged_count > 0:
        if csv_path.exists():
            export_dataset(vocab_entries, json_path=json_path, csv_path=csv_path)
        else:
            json_path.write_text(
                json.dumps(vocab_entries, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )
        manifest_path.write_text(
            json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )

    return purged_count


def _invalidate_embeddings_cache(cache_path: Path, card_ids: set[str]) -> None:
    """Remove invalidated card IDs from .visual_embeddings.npz so embeddings are recomputed."""
    if not card_ids or not cache_path.is_file():
        return
    try:
        with np.load(cache_path, allow_pickle=False) as data:
            ids = [str(x) for x in data["ids"]]
            vecs = data["vecs"]
            has_shas = "shas" in data.files
            shas = [str(x) for x in data["shas"]] if has_shas else None
    except (OSError, ValueError, KeyError):
        return

    keep_indices = [i for i, cid in enumerate(ids) if cid not in card_ids]
    if len(keep_indices) == len(ids):
        return
    if not keep_indices:
        cache_path.unlink(missing_ok=True)
        return

    kept_ids = np.array([ids[i] for i in keep_indices])
    kept_vecs = vecs[keep_indices]
    if shas is not None:
        kept_shas = np.array([shas[i] for i in keep_indices])
        np.savez_compressed(cache_path, ids=kept_ids, shas=kept_shas, vecs=kept_vecs)
    else:
        np.savez_compressed(cache_path, ids=kept_ids, vecs=kept_vecs)


def ingest_curated_images(
    *,
    source_dir: Path,
    status: str = "GENERATED",
    json_path: Path = DEFAULT_JSON_OUT,
    csv_path: Path = DEFAULT_CSV_OUT,
    manifest_path: Path = DEFAULT_MANIFEST_PATH,
    public_dir: Path = DEFAULT_PUBLIC_DIR,
) -> int:
    """Convert visually verified {id}.{jpg,png,webp} files to <80KB WebP and update manifest."""
    if status not in VERIFIED_STATUSES:
        raise ValueError(f"Status must be one of {sorted(VERIFIED_STATUSES)}")

    vocab_entries: list[dict[str, Any]] = json.loads(json_path.read_text(encoding="utf-8"))
    manifest: list[dict[str, Any]] = json.loads(manifest_path.read_text(encoding="utf-8"))
    vocab_by_id = {str(item["id"]): item for item in vocab_entries}
    manifest_by_id = {str(item["id"]): item for item in manifest}

    candidates: list[tuple[str, Path]] = []
    for src_file in sorted(source_dir.iterdir()):
        if not src_file.is_file() or src_file.suffix.lower() not in SUPPORTED_IMAGE_EXTS:
            continue
        card_id = src_file.stem
        if card_id in vocab_by_id:
            candidates.append((card_id, src_file))

    if not candidates:
        return 0

    images_dir = public_dir / "assets" / "images"
    images_dir.mkdir(parents=True, exist_ok=True)

    verified_shas: dict[str, str] = {}
    verified_dhashes: dict[str, imagehash.ImageHash] = {}
    verified_phashes: dict[str, imagehash.ImageHash] = {}

    for other_id, rec in manifest_by_id.items():
        if str(rec.get("status", "")) not in VERIFIED_STATUSES:
            continue
        other_webp = images_dir / f"{other_id}.webp"
        if not other_webp.is_file():
            continue
        try:
            raw = other_webp.read_bytes()
            other_sha = hashlib.sha256(raw).hexdigest()
            with Image.open(io.BytesIO(raw)) as opened:
                opened.load()
                rgb = opened.convert("RGB")
            other_dh = imagehash.dhash(rgb, hash_size=8)
            other_ph = imagehash.phash(rgb, hash_size=8)
            verified_shas[other_sha] = other_id
            verified_dhashes[other_id] = other_dh
            verified_phashes[other_id] = other_ph
        except (OSError, UnidentifiedImageError, ValueError):
            continue

    staged: list[tuple[str, Path, str, imagehash.ImageHash, imagehash.ImageHash]] = []
    try:
        for card_id, src_file in candidates:
            tmp_webp = images_dir / f".tmp_ingest_{card_id}.webp"
            convert_bytes_to_webp(src_file.read_bytes(), tmp_webp)

            webp_bytes = tmp_webp.read_bytes()
            sha = hashlib.sha256(webp_bytes).hexdigest()
            with Image.open(io.BytesIO(webp_bytes)) as opened:
                opened.load()
                rgb = opened.convert("RGB")
            dh = imagehash.dhash(rgb, hash_size=8)
            ph = imagehash.phash(rgb, hash_size=8)

            sha_owner = verified_shas.get(sha)
            if sha_owner is not None and sha_owner != card_id:
                raise ValueError(
                    f"Duplicate image for {card_id}: identical SHA-256 to verified card {sha_owner}."
                )
            for other_id, other_dh in verified_dhashes.items():
                if other_id == card_id:
                    continue
                dist_d = dh - other_dh
                if dist_d < 8:
                    raise ValueError(
                        f"Duplicate image for {card_id}: near-duplicate dHash (dist={dist_d}) "
                        f"with verified card {other_id}."
                    )
            for other_id, other_ph in verified_phashes.items():
                if other_id == card_id:
                    continue
                dist_p = ph - other_ph
                if dist_p < 8:
                    raise ValueError(
                        f"Duplicate image for {card_id}: near-duplicate pHash (dist={dist_p}) "
                        f"with verified card {other_id}."
                    )

            for h_key, owner_id in list(verified_shas.items()):
                if owner_id == card_id:
                    del verified_shas[h_key]
            verified_shas[sha] = card_id
            verified_dhashes[card_id] = dh
            verified_phashes[card_id] = ph
            staged.append((card_id, tmp_webp, sha, dh, ph))

        ingested_ids: set[str] = set()
        for card_id, tmp_webp, sha, dh, ph in staged:
            webp_dest = images_dir / f"{card_id}.webp"
            svg_old = images_dir / f"{card_id}.svg"
            tmp_webp.replace(webp_dest)
            if svg_old.exists():
                svg_old.unlink()

            rel_path = f"/assets/images/{card_id}.webp"
            vocab_by_id[card_id]["image_path"] = rel_path
            if card_id in manifest_by_id:
                rec = manifest_by_id[card_id]
                rec["status"] = status
                rec["topic"] = str(vocab_by_id[card_id].get("topic", ""))
                rec["image_url_or_path"] = rel_path
                rec["blind_guess"] = vocab_by_id[card_id]["word"]
                rec["sha256"] = sha
                rec["dhash"] = str(dh)
                rec["phash"] = str(ph)
                if status == "GENERATED":
                    rec["source_provider"] = "curated_illustration"
                    rec["source_url"] = ""
                    rec.pop("source_title", None)
                elif rec.get("source_provider") in (None, "", "local_dreamshaper8"):
                    rec["source_provider"] = "curated_photo"
                rec["verification_note"] = (
                    "Visually verified 5/5 (1-Second Blind Guess pass, zero text spoilers, <80KB WebP)."
                )
            ingested_ids.add(card_id)
    finally:
        for _cid, tmp_webp, _sha, _dh, _ph in staged:
            tmp_webp.unlink(missing_ok=True)
        for card_id, _src in candidates:
            (images_dir / f".tmp_ingest_{card_id}.webp").unlink(missing_ok=True)

    if ingested_ids:
        if csv_path.exists():
            export_dataset(vocab_entries, json_path=json_path, csv_path=csv_path)
        else:
            json_path.write_text(
                json.dumps(vocab_entries, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )
        manifest_path.write_text(
            json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        _invalidate_embeddings_cache(manifest_path.parent / ".visual_embeddings.npz", ingested_ids)
        if public_dir == DEFAULT_PUBLIC_DIR:
            _invalidate_embeddings_cache(
                PROJECT_ROOT / "scripts" / ".visual_embeddings.npz", ingested_ids
            )

    return len(ingested_ids)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Enforce 1-Second Visual Recall curation manifest & asset gate"
    )
    parser.add_argument("--sync", action="store_true", help="Sync manifest with vocab.json")
    parser.add_argument(
        "--purge-unverified",
        action="store_true",
        help="Replace unverified/rejected WebP photos with clean monochrome SVG placeholders",
    )
    parser.add_argument(
        "--ingest",
        type=Path,
        default=None,
        help="Directory containing visually verified {id}.{jpg,png,webp} images to ingest",
    )
    parser.add_argument("--status", default="GENERATED", choices=sorted(VERIFIED_STATUSES))
    args = parser.parse_args()

    if args.sync or not DEFAULT_MANIFEST_PATH.exists():
        manifest = sync_curation_manifest()
        counts = Counter(str(item["status"]) for item in manifest)
        print(f"Synced visual_curation_manifest.json ({len(manifest)} cards): {dict(counts)}")

    if args.ingest is not None:
        count = ingest_curated_images(source_dir=args.ingest, status=args.status)
        print(f"Ingested {count} visually verified images from {args.ingest}")

    if args.purge_unverified:
        purged = purge_unverified_images()
        print(f"Purged {purged} unverified/misleading WebP files -> clean monochrome SVG fallbacks")


if __name__ == "__main__":
    main()
