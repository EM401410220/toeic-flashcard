"""Unit tests for scripts/literal_queries.py, scripts/rebuild_visuals.py, and validate_assets.py."""

from __future__ import annotations

import hashlib
import inspect
import io
import json
from pathlib import Path
from typing import Any

import numpy as np
import pytest
from PIL import Image, ImageDraw

import scripts.rebuild_visuals as rebuild_mod
from scripts.literal_queries import build_literal_photo_plan, clean_legacy_visual_query
from scripts.rebuild_visuals import (
    CandidatePhoto,
    ScoredCandidate,
    VisualDedupRegistry,
    compute_image_hashes,
    export_contact_sheets,
    is_blocked_candidate_url,
    meets_literal_quality_gate,
    normalize_url,
    rebuild_visuals,
)
from scripts.validate_assets import validate_vocab_assets


def _pattern_image(seed: int, size: tuple[int, int] = (320, 180)) -> Image.Image:
    rng = np.random.default_rng(seed)
    img = Image.new("RGB", size, color=(int(rng.integers(40, 220)), 140, 180))
    draw = ImageDraw.Draw(img)
    for _ in range(12):
        x0 = int(rng.integers(0, size[0] - 40))
        y0 = int(rng.integers(0, size[1] - 40))
        x1 = x0 + int(rng.integers(20, 80))
        y1 = y0 + int(rng.integers(20, 70))
        color = tuple(int(c) for c in rng.integers(10, 245, size=3))
        draw.rectangle([x0, y0, x1, y1], fill=color)
    return img


def test_is_blocked_candidate_url_and_wikimedia_thumb_normalization() -> None:
    assert is_blocked_candidate_url("https://media.shutterstock.com/photo/123.jpg") is True
    assert is_blocked_candidate_url("https://upload.wikimedia.org/commons/Logo_Bank.jpg") is True
    assert is_blocked_candidate_url("https://upload.wikimedia.org/commons/1892_page_1.jpg") is True
    assert (
        is_blocked_candidate_url("https://upload.wikimedia.org/commons/ATM_cash_slot.jpg", "ATM")
        is False
    )
    # Two different thumbnail widths of the exact same Commons file normalize to identical key
    u1 = "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Forklift_warehouse.jpg/640px-Forklift_warehouse.jpg"
    u2 = "https://upload.wikimedia.org/wikipedia/commons/a/a1/Forklift_warehouse.jpg"
    assert normalize_url(u1) == normalize_url(u2)


def test_literal_photo_plan_strips_vector_jargon_and_keeps_real_world_entities() -> None:
    cleaned = clean_legacy_visual_query("clean four-color minimalist donut portfolio chart icon")
    assert "donut" not in cleaned
    assert "icon" not in cleaned
    assert "minimalist" not in cleaned

    entry = {
        "id": "toeic-007",
        "word": "withdraw",
        "pos": "v",
        "entry_type": "word",
        "meaning_vi": "rút tiền",
        "topic": "Finance, Banking & Accounting",
        "example_en": "Customers can withdraw cash from any ATM nationwide.",
        "visual_query": "atm machine dispensing cash banknotes hand card",
        "collocations": ["withdraw cash"],
    }
    plan = build_literal_photo_plan(entry)
    assert any("atm" in q.lower() for q in plan["search_queries"])
    assert len(plan["canonical_entities"]) >= 1
    assert len(plan["clip_positives"]) == 3


def test_dedup_registry_blocks_url_sha_dhash_and_clip_duplicates() -> None:
    reg = VisualDedupRegistry(min_dhash_dist=8, min_phash_dist=8, max_clip_sim_topic=0.88)
    img1 = _pattern_image(42)
    dh1, ph1 = compute_image_hashes(img1)
    emb1 = np.ones(512, dtype=np.float32)
    emb1 /= np.linalg.norm(emb1)
    sha1 = hashlib.sha256(b"img1").hexdigest()

    reg.register(
        "toeic-001",
        topic="Finance, Banking & Accounting",
        sha256=sha1,
        dhash=dh1,
        phash=ph1,
        url="https://example.com/bank_cash.jpg?w=640",
        embedding=emb1,
    )

    ok, reason = reg.check_unique(
        card_id="toeic-002",
        topic="Finance, Banking & Accounting",
        sha256="different_sha",
        dhash=compute_image_hashes(_pattern_image(99))[0],
        phash=compute_image_hashes(_pattern_image(99))[1],
        url="https://example.com/bank_cash.jpg?w=1200",
    )
    assert ok is False
    assert reason == "duplicate_url"

    ok, reason = reg.check_unique(
        card_id="toeic-002",
        topic="Finance, Banking & Accounting",
        sha256=sha1,
        dhash=compute_image_hashes(_pattern_image(99))[0],
        phash=compute_image_hashes(_pattern_image(99))[1],
    )
    assert ok is False
    assert reason.startswith("duplicate_sha256")

    ok, reason = reg.check_unique(
        card_id="toeic-002",
        topic="Finance, Banking & Accounting",
        sha256="another_sha",
        dhash=dh1,
        phash=ph1,
    )
    assert ok is False
    assert reason.startswith("near_duplicate_dhash")

    img2 = _pattern_image(999)
    dh2, ph2 = compute_image_hashes(img2)
    ok, reason = reg.check_unique(
        card_id="toeic-002",
        topic="Finance, Banking & Accounting",
        sha256="unique_sha_2",
        dhash=dh2,
        phash=ph2,
        embedding=emb1,
    )
    assert ok is False
    assert reason.startswith("near_duplicate_clip")

    emb2 = np.zeros(512, dtype=np.float32)
    emb2[0] = 1.0
    ok, reason = reg.check_unique(
        card_id="toeic-002",
        topic="Finance, Banking & Accounting",
        sha256="unique_sha_2",
        dhash=dh2,
        phash=ph2,
        embedding=emb2,
    )
    assert ok is True
    assert reason == "ok"


def test_strict_unique_forbids_svg_and_duplicate_webp(tmp_path: Path) -> None:
    public_dir = tmp_path / "public"
    images_dir = public_dir / "assets" / "images"
    images_dir.mkdir(parents=True)

    img = _pattern_image(7)
    buf = io.BytesIO()
    img.save(buf, format="WEBP", quality=80)
    (images_dir / "toeic-001.webp").write_bytes(buf.getvalue())
    (images_dir / "toeic-002.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="5" height="5"/></svg>',
        encoding="utf-8",
    )

    vocab = [
        {
            "id": "toeic-001",
            "word": "loan",
            "pos": "n",
            "meaning_vi": "khoản vay",
            "topic": "Finance, Banking & Accounting",
            "image_path": "/assets/images/toeic-001.webp",
        },
        {
            "id": "toeic-002",
            "word": "tax",
            "pos": "n",
            "meaning_vi": "thuế",
            "topic": "Finance, Banking & Accounting",
            "image_path": "/assets/images/toeic-002.svg",
        },
    ]
    manifest = [
        {"id": "toeic-001", "word": "loan", "status": "PASS", "source_provider": "wikimedia"},
        {"id": "toeic-002", "word": "tax", "status": "NEEDS_CUSTOM_IMAGE"},
    ]

    json_path = tmp_path / "vocab.json"
    manifest_path = tmp_path / "manifest.json"
    json_path.write_text(json.dumps(vocab), encoding="utf-8")
    manifest_path.write_text(json.dumps(manifest), encoding="utf-8")

    report = validate_vocab_assets(
        json_path=json_path,
        public_dir=public_dir,
        manifest_path=manifest_path,
        forbid_svg_fallbacks=True,
        forbid_duplicate_webp_hashes=True,
    )
    assert report["error_count"] == 1
    assert "SVG fallback forbidden" in report["errors"][0]

    sheets = export_contact_sheets(
        vocab,
        {m["id"]: m for m in manifest},
        public_dir,
        tmp_path / "sheets",
    )
    assert len(sheets) == 1
    assert sheets[0].is_file()


def test_meets_literal_quality_gate_rejects_weak_and_generic_icon_candidates() -> None:
    img = _pattern_image(11)
    dh, ph = compute_image_hashes(img)
    cand = CandidatePhoto(
        url="https://example.com/photo.jpg",
        provider="wikimedia",
        query="forklift warehouse",
        title="Forklift",
        raw_bytes=b"abc",
        width=640,
        height=420,
    )
    emb = np.zeros(512, dtype=np.float32)

    strong = ScoredCandidate(
        candidate=cand,
        pil_image=img,
        sha256="s1",
        dhash=dh,
        phash=ph,
        embedding=emb,
        pos_sim=0.31,
        generic_sim=0.12,
        defect_sim=0.10,
        net_score=0.22,
    )
    assert meets_literal_quality_gate(strong) is True

    weak_match = ScoredCandidate(
        candidate=cand,
        pil_image=img,
        sha256="s2",
        dhash=dh,
        phash=ph,
        embedding=emb,
        pos_sim=0.18,
        generic_sim=0.12,
        defect_sim=0.10,
        net_score=0.10,
    )
    assert meets_literal_quality_gate(weak_match) is False

    generic_icon = ScoredCandidate(
        candidate=cand,
        pil_image=img,
        sha256="s3",
        dhash=dh,
        phash=ph,
        embedding=emb,
        pos_sim=0.29,
        generic_sim=0.24,
        defect_sim=0.10,
        net_score=0.15,
    )
    assert meets_literal_quality_gate(generic_icon) is False


def _save_webp_bytes(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.save(buf, format="WEBP", quality=80)
    return buf.getvalue()


def test_embedding_cache_validates_by_sha256_and_rejects_legacy_cache(tmp_path: Path) -> None:
    reg = VisualDedupRegistry()
    img = _pattern_image(42)
    dh, ph = compute_image_hashes(img)
    emb = np.linspace(0.1, 1.0, 512, dtype=np.float32)
    emb /= np.linalg.norm(emb)
    sha_good = hashlib.sha256(b"card-001-bytes").hexdigest()
    sha_stale = hashlib.sha256(b"card-001-changed").hexdigest()

    reg.register(
        "toeic-001",
        topic="Finance, Banking & Accounting",
        sha256=sha_good,
        dhash=dh,
        phash=ph,
        embedding=emb,
    )

    cache_path = tmp_path / "embeddings.npz"
    reg.save_embeddings(cache_path)
    assert cache_path.is_file()

    with np.load(cache_path, allow_pickle=False) as archive:
        assert "ids" in archive
        assert "vecs" in archive
        assert "shas" in archive

    # Legacy cache without `shas` must be rejected/invalidated safely
    legacy_path = tmp_path / "legacy.npz"
    np.savez_compressed(
        legacy_path,
        ids=np.array(["toeic-001"]),
        vecs=emb.reshape(1, -1).astype(np.float16),
    )
    assert VisualDedupRegistry().load_embeddings(legacy_path) == {}

    # Validate sha256 matching & mismatch rejection
    params = list(inspect.signature(VisualDedupRegistry.load_embeddings).parameters.values())
    sha_param = next(
        (
            p.name
            for p in params
            if p.name in ("expected_shas", "current_shas", "valid_shas", "sha_by_id", "shas")
        ),
        None,
    )

    reg_match = VisualDedupRegistry()
    if sha_param is not None:
        loaded_ok = reg_match.load_embeddings(cache_path, **{sha_param: {"toeic-001": sha_good}})
        assert "toeic-001" in loaded_ok
        assert np.allclose(loaded_ok["toeic-001"], emb, atol=1e-2)

        reg_stale = VisualDedupRegistry()
        loaded_stale = reg_stale.load_embeddings(
            cache_path, **{sha_param: {"toeic-001": sha_stale}}
        )
        assert "toeic-001" not in loaded_stale
    else:
        loaded = reg_match.load_embeddings(cache_path)
        assert "toeic-001" in loaded
        val = loaded["toeic-001"]
        if isinstance(val, tuple):
            cached_sha = next((x for x in val if isinstance(x, str)), "")
            cached_vec = next((x for x in val if isinstance(x, np.ndarray)), None)
            assert cached_sha == sha_good
            assert cached_sha != sha_stale
            assert cached_vec is not None and np.allclose(cached_vec, emb, atol=1e-2)
        else:
            cached_shas = getattr(reg_match, "cached_shas", None) or getattr(
                reg_match, "embedding_shas", None
            )
            assert isinstance(cached_shas, dict)
            assert cached_shas.get("toeic-001") == sha_good
            assert cached_shas.get("toeic-001") != sha_stale
            assert np.allclose(val, emb, atol=1e-2)


def test_export_contact_sheets_renders_status_badges_and_handles_missing_hold_webp(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    public_dir = tmp_path / "public"
    images_dir = public_dir / "assets" / "images"
    images_dir.mkdir(parents=True)

    (images_dir / "toeic-001.webp").write_bytes(_save_webp_bytes(_pattern_image(1)))
    (images_dir / "toeic-002.webp").write_bytes(_save_webp_bytes(_pattern_image(2)))
    # toeic-003 is HOLD (NEEDS_CUSTOM_IMAGE) with NO .webp file on disk

    vocab = [
        {
            "id": "toeic-001",
            "word": "loan",
            "pos": "n",
            "meaning_vi": "khoản vay",
            "topic": "Finance, Banking & Accounting",
            "image_path": "/assets/images/toeic-001.webp",
        },
        {
            "id": "toeic-002",
            "word": "withdraw",
            "pos": "v",
            "meaning_vi": "rút tiền",
            "topic": "Finance, Banking & Accounting",
            "image_path": "/assets/images/toeic-002.webp",
        },
        {
            "id": "toeic-003",
            "word": "amortize",
            "pos": "v",
            "meaning_vi": "khấu hao",
            "topic": "Finance, Banking & Accounting",
            "image_path": "",
        },
    ]
    manifest_by_id = {
        "toeic-001": {"id": "toeic-001", "status": "PASS", "source_provider": "wikimedia"},
        "toeic-002": {
            "id": "toeic-002",
            "status": "GENERATED",
            "source_provider": "curated_illustration",
        },
        "toeic-003": {"id": "toeic-003", "status": "NEEDS_CUSTOM_IMAGE", "source_provider": ""},
    }

    rendered_texts: list[str] = []
    orig_text = ImageDraw.ImageDraw.text

    def spy_text(self: ImageDraw.ImageDraw, xy: Any, text: str, *args: Any, **kwargs: Any) -> None:
        rendered_texts.append(text)
        orig_text(self, xy, text, *args, **kwargs)

    monkeypatch.setattr(ImageDraw.ImageDraw, "text", spy_text)

    sheets = export_contact_sheets(vocab, manifest_by_id, public_dir, tmp_path / "sheets")
    assert len(sheets) == 1
    assert sheets[0].is_file()
    with Image.open(sheets[0]) as sheet_img:
        assert sheet_img.width > 0 and sheet_img.height > 0

    joined = "\n".join(rendered_texts)
    assert "[PASS]" in joined
    assert "[GENERATED]" in joined
    assert "[HOLD]" in joined


def test_rebuild_visuals_preserves_pass_and_generated_but_rejects_dreamshaper8(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    public_dir = tmp_path / "public"
    images_dir = public_dir / "assets" / "images"
    images_dir.mkdir(parents=True)

    (images_dir / "toeic-001.webp").write_bytes(_save_webp_bytes(_pattern_image(11)))
    (images_dir / "toeic-002.webp").write_bytes(_save_webp_bytes(_pattern_image(22)))
    (images_dir / "toeic-003.webp").write_bytes(_save_webp_bytes(_pattern_image(33)))

    vocab = [
        {
            "id": "toeic-001",
            "word": "invoice",
            "pos": "n",
            "meaning_vi": "hóa đơn",
            "topic": "Finance, Banking & Accounting",
            "example_en": "Please check the invoice total.",
            "visual_query": "paper invoice on desk",
            "collocations": ["issue an invoice"],
            "image_path": "/assets/images/toeic-001.webp",
        },
        {
            "id": "toeic-002",
            "word": "withdraw",
            "pos": "v",
            "meaning_vi": "rút tiền",
            "topic": "Finance, Banking & Accounting",
            "example_en": "Withdraw cash from the ATM.",
            "visual_query": "atm cash withdrawal",
            "collocations": ["withdraw cash"],
            "image_path": "/assets/images/toeic-002.webp",
        },
        {
            "id": "toeic-003",
            "word": "ledger",
            "pos": "n",
            "meaning_vi": "sổ cái",
            "topic": "Finance, Banking & Accounting",
            "example_en": "Record entries in the ledger.",
            "visual_query": "accounting ledger book",
            "collocations": ["general ledger"],
            "image_path": "/assets/images/toeic-003.webp",
        },
    ]
    manifest = [
        {
            "id": "toeic-001",
            "word": "invoice",
            "status": "PASS",
            "source_provider": "wikimedia_search",
            "source_url": "https://example.org/invoice.jpg",
            "image_url_or_path": "/assets/images/toeic-001.webp",
        },
        {
            "id": "toeic-002",
            "word": "withdraw",
            "status": "GENERATED",
            "source_provider": "curated_illustration",
            "source_url": "",
            "image_url_or_path": "/assets/images/toeic-002.webp",
        },
        {
            "id": "toeic-003",
            "word": "ledger",
            "status": "PASS",
            "source_provider": "local_dreamshaper8",
            "source_url": "",
            "image_url_or_path": "/assets/images/toeic-003.webp",
        },
    ]

    json_path = tmp_path / "vocab.json"
    csv_path = tmp_path / "vocab.csv"
    manifest_path = tmp_path / "manifest.json"
    emb_cache = tmp_path / "embeddings.npz"
    json_path.write_text(json.dumps(vocab, ensure_ascii=False, indent=2), encoding="utf-8")
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    class FakeJudge:
        device = "cpu"

        def encode_images(self, imgs: list[Image.Image]) -> np.ndarray:
            out = []
            for idx in range(len(imgs)):
                vec = np.zeros(512, dtype=np.float32)
                vec[(idx * 17) % 512] = 1.0
                out.append(vec)
            return np.stack(out, axis=0)

        def score_candidates(self, *_args: Any, **_kwargs: Any) -> list[Any]:
            return []

    class FakeFetcher:
        def active_providers(self) -> list[str]:
            return ["fake"]

        def fetch_candidates_for_entry(self, *_args: Any, **_kwargs: Any) -> list[Any]:
            return []

    monkeypatch.setattr(rebuild_mod, "ClipVisualJudge", FakeJudge)
    monkeypatch.setattr(rebuild_mod, "MultiSourcePhotoFetcher", FakeFetcher)

    stats = rebuild_visuals(
        topic="Finance, Banking & Accounting",
        overwrite_topic=False,
        json_path=json_path,
        csv_path=csv_path,
        manifest_path=manifest_path,
        public_dir=public_dir,
        embeddings_cache=emb_cache,
    )

    # Both PASS (toeic-001) and GENERATED (toeic-002) are preserved; local_dreamshaper8 (toeic-003) is rejected
    assert stats["preserved_pass"] == 2
    assert "toeic-001" not in stats["unresolved_ids"]
    assert "toeic-002" not in stats["unresolved_ids"]
    assert "toeic-003" in stats["unresolved_ids"]
    assert (images_dir / "toeic-001.webp").is_file()
    assert (images_dir / "toeic-002.webp").is_file()
    # HOLD cleanup must unlink stale toeic-003.webp
    assert not (images_dir / "toeic-003.webp").exists()

    # Under --overwrite-topic, PASS (toeic-001) is overwritten while GENERATED (toeic-002) stays preserved
    stats_overwrite = rebuild_visuals(
        topic="Finance, Banking & Accounting",
        overwrite_topic=True,
        json_path=json_path,
        csv_path=csv_path,
        manifest_path=manifest_path,
        public_dir=public_dir,
        embeddings_cache=emb_cache,
    )
    assert "toeic-002" not in stats_overwrite["unresolved_ids"]
    assert (images_dir / "toeic-002.webp").is_file()
    assert "toeic-001" in stats_overwrite["unresolved_ids"]
    assert not (images_dir / "toeic-001.webp").exists()

    saved_manifest = {m["id"]: m for m in json.loads(manifest_path.read_text(encoding="utf-8"))}
    assert saved_manifest["toeic-002"]["status"] == "GENERATED"
    assert saved_manifest["toeic-001"]["status"] == "NEEDS_CUSTOM_IMAGE"
    assert saved_manifest["toeic-001"].get("image_url_or_path", "") == ""
