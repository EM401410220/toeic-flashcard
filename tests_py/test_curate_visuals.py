"""Unit tests for scripts/curate_visuals.py (Visual Curation Gate TDD)."""

from __future__ import annotations

import hashlib
import io
import json
from pathlib import Path

import imagehash
import numpy as np
from PIL import Image, ImageDraw

from scripts.curate_visuals import (
    ingest_curated_images,
    is_blocked_image_url,
    purge_unverified_images,
    sync_curation_manifest,
)
from scripts.download_images import convert_bytes_to_webp


def _make_sample_jpeg(path: Path, width: int = 1280, height: int = 720) -> None:
    img = Image.new("RGB", (width, height), color=(248, 248, 247))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=90)
    path.write_bytes(buf.getvalue())


def _sample_vocab() -> list[dict[str, object]]:
    return [
        {
            "id": "toeic-001",
            "word": "reimburse",
            "ipa": "/ˌriːɪmˈbɜːrs/",
            "pos": "v",
            "meaning_vi": "hoàn tiền, bồi hoàn chi phí",
            "topic": "Finance, Banking & Accounting",
            "level": 750,
            "collocations": ["reimburse expenses", "reimburse employees"],
            "example_en": "The company will reimburse approved travel expenses.",
            "example_vi": "Công ty sẽ hoàn trả chi phí công tác được duyệt.",
            "visual_query": "business expense receipt cash refund",
            "image_path": "/assets/images/toeic-001.webp",
            "image_fallback_text": "reimburse",
            "source": "test",
        },
        {
            "id": "toeic-013",
            "word": "agreement",
            "ipa": "/əˈɡriːmənt/",
            "pos": "n",
            "meaning_vi": "hợp đồng, sự thỏa thuận",
            "topic": "Contracts & Legal",
            "level": 450,
            "collocations": ["reach an agreement", "sign an agreement"],
            "example_en": "Both companies reached a formal agreement.",
            "example_vi": "Cả hai công ty đã đạt được thỏa thuận chính thức.",
            "visual_query": "signed paper contract fountain pen desk",
            "image_path": "/assets/images/toeic-013.webp",
            "image_fallback_text": "agreement",
            "source": "test",
        },
    ]


def test_is_blocked_image_url_rejects_watermarked_stock_domains() -> None:
    assert is_blocked_image_url("https://cdn.canstockphoto.com/csp17960805.jpg") is True
    assert is_blocked_image_url("https://image.shutterstock.com/sample.jpg") is True
    assert is_blocked_image_url("https://media.istockphoto.com/id/123.jpg") is True
    assert (
        is_blocked_image_url("https://upload.wikimedia.org/wikipedia/commons/a/a1/Hotel.jpg")
        is False
    )


def test_sync_manifest_and_purge_unverified_replaces_misleading_webp_with_clean_svg(
    tmp_path: Path,
) -> None:
    public_dir = tmp_path / "public"
    images_dir = public_dir / "assets" / "images"
    images_dir.mkdir(parents=True)

    # Create dummy webp files for both cards
    _make_sample_jpeg(images_dir / "toeic-001.webp")
    _make_sample_jpeg(images_dir / "toeic-013.webp")

    json_path = tmp_path / "vocab.json"
    csv_path = tmp_path / "vocab.csv"
    manifest_path = tmp_path / "visual_curation_manifest.json"

    json_path.write_text(
        json.dumps(_sample_vocab(), ensure_ascii=False, indent=2), encoding="utf-8"
    )

    # Pre-seed toeic-001 as GENERATED; toeic-013 is new/uncurated
    manifest_path.write_text(
        json.dumps(
            [
                {
                    "id": "toeic-001",
                    "word": "reimburse",
                    "exact_sense": "pay back business travel expenses",
                    "visual_anchor": "hand returning cash over crumpled travel receipt",
                    "query_used": "custom minimalist illustration",
                    "attempt_number": 3,
                    "blind_guess": "reimburse",
                    "status": "GENERATED",
                    "image_url_or_path": "/assets/images/toeic-001.webp",
                    "verification_note": "Visually verified 5/5.",
                    "generation_prompt": "Minimalist zero-text illustration...",
                }
            ],
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    manifest = sync_curation_manifest(json_path=json_path, manifest_path=manifest_path)
    assert len(manifest) == 2
    by_id = {m["id"]: m for m in manifest}
    assert by_id["toeic-001"]["status"] == "GENERATED"
    assert by_id["toeic-013"]["status"] == "NEEDS_CUSTOM_IMAGE"
    assert "ZERO TEXT" in by_id["toeic-013"]["generation_prompt"].upper()

    purged = purge_unverified_images(
        json_path=json_path,
        csv_path=csv_path,
        manifest_path=manifest_path,
        public_dir=public_dir,
    )
    assert purged == 1
    assert (images_dir / "toeic-001.webp").exists()
    assert not (images_dir / "toeic-013.webp").exists()
    assert (images_dir / "toeic-013.svg").exists()

    updated_vocab = json.loads(json_path.read_text(encoding="utf-8"))
    assert updated_vocab[1]["image_path"] == "/assets/images/toeic-013.svg"


def test_ingest_curated_images_converts_to_webp_and_marks_generated(tmp_path: Path) -> None:
    public_dir = tmp_path / "public"
    images_dir = public_dir / "assets" / "images"
    images_dir.mkdir(parents=True)
    incoming_dir = tmp_path / "incoming"
    incoming_dir.mkdir()

    json_path = tmp_path / "vocab.json"
    csv_path = tmp_path / "vocab.csv"
    manifest_path = tmp_path / "visual_curation_manifest.json"
    json_path.write_text(
        json.dumps(_sample_vocab(), ensure_ascii=False, indent=2), encoding="utf-8"
    )

    sync_curation_manifest(json_path=json_path, manifest_path=manifest_path)
    _make_sample_jpeg(incoming_dir / "toeic-013.jpg")

    ingested = ingest_curated_images(
        source_dir=incoming_dir,
        json_path=json_path,
        csv_path=csv_path,
        manifest_path=manifest_path,
        public_dir=public_dir,
    )
    assert ingested == 1
    assert (images_dir / "toeic-013.webp").exists()

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    rec = next(item for item in manifest if item["id"] == "toeic-013")
    assert rec["status"] == "GENERATED"
    assert rec["image_url_or_path"] == "/assets/images/toeic-013.webp"


def _make_patterned_jpeg(
    path: Path,
    seed: int,
    width: int = 1280,
    height: int = 720,
    *,
    tweak: bool = False,
) -> None:
    rng = np.random.default_rng(seed)
    img = Image.new("RGB", (width, height), color=(248, 248, 247))
    draw = ImageDraw.Draw(img)
    for _ in range(18):
        x0 = int(rng.integers(20, width - 180))
        y0 = int(rng.integers(20, height - 180))
        x1 = x0 + int(rng.integers(60, 160))
        y1 = y0 + int(rng.integers(60, 160))
        color = tuple(int(c) for c in rng.integers(20, 220, size=3))
        draw.rectangle([x0, y0, x1, y1], fill=color, outline=(26, 26, 26), width=3)
    if tweak:
        draw.rectangle([10, 10, 24, 24], fill=(46, 125, 91))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=75 if tweak else 92)
    path.write_bytes(buf.getvalue())


def test_ingest_curated_images_records_hashes_provider_and_clears_stale_metadata(
    tmp_path: Path,
) -> None:
    public_dir = tmp_path / "public"
    images_dir = public_dir / "assets" / "images"
    images_dir.mkdir(parents=True)
    incoming_dir = tmp_path / "incoming"
    incoming_dir.mkdir()

    json_path = tmp_path / "vocab.json"
    csv_path = tmp_path / "vocab.csv"
    manifest_path = tmp_path / "visual_curation_manifest.json"
    json_path.write_text(
        json.dumps(_sample_vocab(), ensure_ascii=False, indent=2), encoding="utf-8"
    )

    manifest_path.write_text(
        json.dumps(
            [
                {
                    "id": "toeic-001",
                    "word": "reimburse",
                    "status": "NEEDS_CUSTOM_IMAGE",
                    "source_provider": "local_dreamshaper8",
                    "source_url": "https://stale.example.com/old.jpg",
                    "image_url_or_path": "/assets/images/toeic-001.svg",
                },
                {
                    "id": "toeic-013",
                    "word": "agreement",
                    "status": "NEEDS_CUSTOM_IMAGE",
                    "image_url_or_path": "/assets/images/toeic-013.svg",
                },
            ],
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    (images_dir / "toeic-001.svg").write_text("<svg/>", encoding="utf-8")
    _make_patterned_jpeg(incoming_dir / "toeic-001.jpg", seed=101)

    ingested = ingest_curated_images(
        source_dir=incoming_dir,
        json_path=json_path,
        csv_path=csv_path,
        manifest_path=manifest_path,
        public_dir=public_dir,
    )
    assert ingested == 1

    webp_path = images_dir / "toeic-001.webp"
    assert webp_path.is_file()
    assert not (images_dir / "toeic-001.svg").exists()

    expected_sha = hashlib.sha256(webp_path.read_bytes()).hexdigest()
    with Image.open(webp_path) as saved:
        rgb = saved.convert("RGB")
        expected_dh = str(imagehash.dhash(rgb, hash_size=8))
        expected_ph = str(imagehash.phash(rgb, hash_size=8))

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    rec = next(item for item in manifest if item["id"] == "toeic-001")
    assert rec["status"] == "GENERATED"
    assert rec["source_provider"] == "curated_illustration"
    assert rec.get("source_url", "") == ""
    assert rec.get("topic") == "Finance, Banking & Accounting"
    assert rec["sha256"] == expected_sha
    assert rec["dhash"] == expected_dh
    assert rec["phash"] == expected_ph


def test_ingest_curated_images_rejects_duplicate_sha256_and_near_duplicate_hashes(
    tmp_path: Path,
) -> None:
    public_dir = tmp_path / "public"
    images_dir = public_dir / "assets" / "images"
    images_dir.mkdir(parents=True)

    json_path = tmp_path / "vocab.json"
    csv_path = tmp_path / "vocab.csv"
    manifest_path = tmp_path / "visual_curation_manifest.json"
    json_path.write_text(
        json.dumps(_sample_vocab(), ensure_ascii=False, indent=2), encoding="utf-8"
    )
    sync_curation_manifest(json_path=json_path, manifest_path=manifest_path)

    # First ingest toeic-001 as a verified GENERATED card
    first_dir = tmp_path / "first"
    first_dir.mkdir()
    _make_patterned_jpeg(first_dir / "toeic-001.jpg", seed=77)
    assert (
        ingest_curated_images(
            source_dir=first_dir,
            json_path=json_path,
            csv_path=csv_path,
            manifest_path=manifest_path,
            public_dir=public_dir,
        )
        == 1
    )
    verified_webp = images_dir / "toeic-001.webp"
    assert verified_webp.is_file()

    # Case A: Exact SHA-256 duplicate (same source image bytes ingested for toeic-013)
    dup_sha_dir = tmp_path / "dup_sha"
    dup_sha_dir.mkdir()
    (dup_sha_dir / "toeic-013.jpg").write_bytes((first_dir / "toeic-001.jpg").read_bytes())

    try:
        ingested_dup = ingest_curated_images(
            source_dir=dup_sha_dir,
            json_path=json_path,
            csv_path=csv_path,
            manifest_path=manifest_path,
            public_dir=public_dir,
        )
    except ValueError:
        ingested_dup = 0
    assert ingested_dup == 0
    assert not (images_dir / "toeic-013.webp").exists()

    # Case B: Near-duplicate dHash/pHash with distinct SHA-256
    near_dup_dir = tmp_path / "near_dup"
    near_dup_dir.mkdir()
    near_jpg = near_dup_dir / "toeic-013.jpg"
    _make_patterned_jpeg(near_jpg, seed=77, tweak=True)

    probe_webp = tmp_path / "probe.webp"
    convert_bytes_to_webp(near_jpg.read_bytes(), probe_webp)
    assert (
        hashlib.sha256(probe_webp.read_bytes()).hexdigest()
        != hashlib.sha256(verified_webp.read_bytes()).hexdigest()
    )
    with Image.open(verified_webp) as img1, Image.open(probe_webp) as img2:
        assert (imagehash.dhash(img1.convert("RGB")) - imagehash.dhash(img2.convert("RGB"))) < 8

    try:
        ingested_near = ingest_curated_images(
            source_dir=near_dup_dir,
            json_path=json_path,
            csv_path=csv_path,
            manifest_path=manifest_path,
            public_dir=public_dir,
        )
    except ValueError:
        ingested_near = 0
    assert ingested_near == 0
    assert not (images_dir / "toeic-013.webp").exists()

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    rec_013 = next(item for item in manifest if item["id"] == "toeic-013")
    assert rec_013["status"] == "NEEDS_CUSTOM_IMAGE"
