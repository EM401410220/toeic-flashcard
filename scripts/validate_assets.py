"""Validate 100% integrity and uniqueness of local vocabulary data and image assets."""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

import imagehash
from PIL import Image, UnidentifiedImageError

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from scripts.build_dataset import DEFAULT_JSON_OUT

DEFAULT_PUBLIC_DIR = PROJECT_ROOT / "public"
DEFAULT_MANIFEST_FILE = PROJECT_ROOT / "scripts" / "visual_curation_manifest.json"


def validate_vocab_assets(
    *,
    json_path: Path = DEFAULT_JSON_OUT,
    public_dir: Path = DEFAULT_PUBLIC_DIR,
    manifest_path: Path | None = None,
    forbid_text_svg_placeholders: bool = False,
    forbid_duplicate_webp_hashes: bool = False,
    forbid_svg_fallbacks: bool = False,
    forbid_duplicate_verified_hashes: bool = True,
    min_verified_dhash_distance: int = 8,
) -> dict[str, Any]:
    """Verify zero duplicate IDs/words, valid assets, and uniqueness across curated WebP images."""
    entries: list[dict[str, Any]] = json.loads(json_path.read_text(encoding="utf-8"))

    verified_ids: set[str] = set()
    if manifest_path is not None and manifest_path.is_file():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        for rec in manifest:
            if str(rec.get("status", "")) in ("PASS", "GENERATED"):
                verified_ids.add(str(rec.get("id", "")))

    webp_count = 0
    svg_count = 0
    remote_url_count = 0
    seen_ids: set[str] = set()
    seen_words: set[str] = set()
    seen_webp_sha: dict[str, str] = {}
    seen_verified_sha: dict[str, str] = {}
    seen_verified_dhash: dict[str, imagehash.ImageHash] = {}

    duplicate_id_count = 0
    duplicate_word_count = 0
    duplicate_webp_sha256_count = 0
    duplicate_verified_sha256_count = 0
    near_duplicate_verified_dhash_count = 0
    errors: list[str] = []

    for item in entries:
        entry_id = str(item.get("id", "<missing-id>")).strip()
        norm_word = str(item.get("word", "")).strip().lower()

        if entry_id in seen_ids:
            duplicate_id_count += 1
            errors.append(f"{entry_id}: duplicate id")
        else:
            seen_ids.add(entry_id)

        if not norm_word:
            errors.append(f"{entry_id}: empty word")
        elif norm_word in seen_words:
            duplicate_word_count += 1
            errors.append(f"{entry_id}: duplicate word '{norm_word}'")
        else:
            seen_words.add(norm_word)

        rel_path = str(item.get("image_path", "")).strip()
        if not rel_path:
            errors.append(f"{entry_id}: empty image_path")
            continue

        if rel_path.startswith(("https://", "http://")):
            remote_url_count += 1
            continue

        asset_file = public_dir / rel_path.lstrip("/")
        if not asset_file.is_file():
            errors.append(f"{entry_id}: missing file {asset_file}")
            continue

        size = asset_file.stat().st_size
        if size <= 0:
            errors.append(f"{entry_id}: zero-byte file {asset_file}")
            continue

        suffix = asset_file.suffix.lower()
        if suffix == ".webp":
            try:
                raw = asset_file.read_bytes()
                with Image.open(asset_file) as img:
                    img.load()
                    rgb = img.convert("RGB")
                webp_count += 1

                sha = hashlib.sha256(raw).hexdigest()
                if sha in seen_webp_sha:
                    duplicate_webp_sha256_count += 1
                    if forbid_duplicate_webp_hashes:
                        errors.append(
                            f"{entry_id}: duplicate WebP SHA-256 with {seen_webp_sha[sha]}"
                        )
                else:
                    seen_webp_sha[sha] = entry_id

                if entry_id in verified_ids:
                    if sha in seen_verified_sha:
                        duplicate_verified_sha256_count += 1
                        if forbid_duplicate_verified_hashes:
                            errors.append(
                                f"{entry_id}: duplicate verified WebP SHA-256 with "
                                f"{seen_verified_sha[sha]}"
                            )
                    else:
                        seen_verified_sha[sha] = entry_id

                    dh = imagehash.dhash(rgb, hash_size=8)
                    for other_id, other_dh in seen_verified_dhash.items():
                        if (dh - other_dh) < min_verified_dhash_distance:
                            near_duplicate_verified_dhash_count += 1
                            if forbid_duplicate_verified_hashes:
                                errors.append(
                                    f"{entry_id}: near-duplicate verified WebP dHash with "
                                    f"{other_id} (dist={dh - other_dh})"
                                )
                            break
                    seen_verified_dhash[entry_id] = dh
            except (OSError, UnidentifiedImageError, ValueError) as exc:
                errors.append(f"{entry_id}: corrupt WebP ({exc})")
        elif suffix == ".svg":
            if forbid_svg_fallbacks:
                errors.append(
                    f"{entry_id}: SVG fallback forbidden under --strict-unique ({asset_file})"
                )
                continue
            text = asset_file.read_text(encoding="utf-8", errors="replace")
            if "<svg" not in text or "</svg>" not in text:
                errors.append(f"{entry_id}: malformed SVG {asset_file}")
            elif forbid_text_svg_placeholders and "<text" in text.lower():
                errors.append(f"{entry_id}: forbidden text-placeholder SVG {asset_file}")
            else:
                try:
                    ET.fromstring(text)
                    svg_count += 1
                except ET.ParseError as exc:
                    errors.append(f"{entry_id}: invalid XML in SVG ({exc})")
        else:
            errors.append(f"{entry_id}: unsupported extension '{suffix}'")

    return {
        "total": len(entries),
        "webp_count": webp_count,
        "svg_count": svg_count,
        "remote_url_count": remote_url_count,
        "duplicate_id_count": duplicate_id_count,
        "duplicate_word_count": duplicate_word_count,
        "unique_webp_sha256_count": len(seen_webp_sha),
        "duplicate_webp_sha256_count": duplicate_webp_sha256_count,
        "duplicate_verified_sha256_count": duplicate_verified_sha256_count,
        "near_duplicate_verified_dhash_count": near_duplicate_verified_dhash_count,
        "error_count": len(errors),
        "errors": errors,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Validate TOEIC vocabulary local image assets")
    parser.add_argument("--json", type=Path, default=DEFAULT_JSON_OUT)
    parser.add_argument("--public-dir", type=Path, default=DEFAULT_PUBLIC_DIR)
    parser.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST_FILE)
    parser.add_argument(
        "--strict-unique",
        action="store_true",
        help="Fail if ANY WebP image (even uncurated) has a duplicate SHA-256 hash.",
    )
    args = parser.parse_args()

    report = validate_vocab_assets(
        json_path=args.json,
        public_dir=args.public_dir,
        manifest_path=args.manifest,
        forbid_text_svg_placeholders=True,
        forbid_duplicate_webp_hashes=args.strict_unique,
        forbid_svg_fallbacks=args.strict_unique,
        forbid_duplicate_verified_hashes=True,
    )
    print("=== BÁO CÁO KIỂM TRA TOÀN VẸN DỮ LIỆU & ẢNH ===")
    print(f"- Tổng số từ: {report['total']}")
    print(f"- Trùng lặp id: {report['duplicate_id_count']}")
    print(f"- Trùng lặp word: {report['duplicate_word_count']}")
    print(
        f"- Số ảnh .webp: {report['webp_count']} (độc nhất SHA-256: {report['unique_webp_sha256_count']})"
    )
    print(f"- Số ảnh .svg fallback (zero-text): {report['svg_count']}")
    print(f"- Trùng SHA-256 (toàn bộ .webp): {report['duplicate_webp_sha256_count']}")
    print(
        f"- Trùng SHA-256 (ảnh đã kiểm duyệt PASS/GENERATED): {report['duplicate_verified_sha256_count']}"
    )
    print(
        f"- Gần trùng dHash (ảnh đã kiểm duyệt PASS/GENERATED): {report['near_duplicate_verified_dhash_count']}"
    )
    print(f"- Số lỗi: {report['error_count']}")
    if args.manifest.is_file():
        manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
        statuses: dict[str, int] = {}
        for rec in manifest:
            st = str(rec.get("status", "UNKNOWN"))
            statuses[st] = statuses.get(st, 0) + 1
        print(f"- Trạng thái kiểm duyệt 1 giây (visual_curation_manifest.json): {statuses}")
    if report["errors"]:
        for err in report["errors"]:
            print(f"  [ERROR] {err}")
        sys.exit(1)


if __name__ == "__main__":
    main()
