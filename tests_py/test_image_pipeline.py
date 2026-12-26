"""Unit tests for scripts/download_images.py and scripts/validate_assets.py (Phase 3 TDD)."""

from __future__ import annotations

import inspect
import io
import json
from pathlib import Path
from typing import Any

import numpy as np
import pytest
from PIL import Image, ImageDraw

from scripts.download_images import (
    build_topic_fallback_query,
    convert_bytes_to_webp,
    generate_fallback_svg,
    process_vocab_images,
)
from scripts.validate_assets import validate_vocab_assets


def _make_sample_jpeg_bytes(width: int = 1200, height: int = 800) -> bytes:
    image = Image.new("RGB", (width, height), color=(210, 215, 220))
    buf = io.BytesIO()
    image.save(buf, format="JPEG", quality=92)
    return buf.getvalue()


def test_convert_bytes_to_webp_resizes_max_640_and_keeps_under_80kb(tmp_path: Path) -> None:
    raw_bytes = _make_sample_jpeg_bytes(1280, 960)
    out_file = tmp_path / "toeic-001.webp"

    convert_bytes_to_webp(raw_bytes, out_file, max_width=640, target_max_bytes=80 * 1024)

    assert out_file.exists()
    assert 0 < out_file.stat().st_size < 80 * 1024
    with Image.open(out_file) as img:
        assert img.format == "WEBP"
        assert img.width == 640
        assert img.height == 480


def test_generate_fallback_svg_renders_monochrome_card_with_word_and_topic(
    tmp_path: Path,
) -> None:
    svg_path = tmp_path / "toeic-002.svg"
    generate_fallback_svg(
        word="stipulate",
        topic="Contracts & Legal",
        output_path=svg_path,
    )

    content = svg_path.read_text(encoding="utf-8")
    assert content.strip().startswith("<svg")
    assert "stipulate" in content
    assert "Contracts &amp; Legal" in content


def test_process_vocab_images_retries_once_with_topic_then_falls_back_to_svg(
    tmp_path: Path,
) -> None:
    public_dir = tmp_path / "public"
    images_dir = public_dir / "assets" / "images"
    images_dir.mkdir(parents=True)

    # Pre-create existing valid WebP for toeic-001 to verify resume skip
    existing_webp = images_dir / "toeic-001.webp"
    convert_bytes_to_webp(_make_sample_jpeg_bytes(400, 300), existing_webp)

    entries = [
        {
            "id": "toeic-001",
            "word": "reimburse",
            "ipa": "/ˌriː.ɪmˈbɜːrs/",
            "pos": "v",
            "meaning_vi": "hoàn tiền",
            "topic": "Finance, Banking & Accounting",
            "level": 750,
            "collocations": ["reimburse expenses", "reimburse staff"],
            "example_en": "We reimburse travel expenses.",
            "example_vi": "Chúng tôi hoàn chi phí đi lại.",
            "visual_query": "business expense receipt cash refund",
            "image_path": "/assets/images/toeic-001.webp",
            "image_fallback_text": "reimburse",
            "source": "test",
        },
        {
            "id": "toeic-002",
            "word": "invoice",
            "ipa": "/ˈɪn.vɔɪs/",
            "pos": "n",
            "meaning_vi": "hóa đơn",
            "topic": "Finance, Banking & Accounting",
            "level": 600,
            "collocations": ["issue an invoice", "pay an invoice"],
            "example_en": "Please pay the invoice.",
            "example_vi": "Vui lòng thanh toán hóa đơn.",
            "visual_query": "unmatched primary visual query",
            "image_path": "/assets/images/toeic-002.webp",
            "image_fallback_text": "invoice",
            "source": "test",
        },
        {
            "id": "toeic-003",
            "word": "stipulate",
            "ipa": "/ˈstɪp.jə.leɪt/",
            "pos": "v",
            "meaning_vi": "quy định",
            "topic": "Contracts & Legal",
            "level": 900,
            "collocations": ["stipulate terms", "as stipulated"],
            "example_en": "The contract stipulates terms.",
            "example_vi": "Hợp đồng quy định điều khoản.",
            "visual_query": "always failing query",
            "image_path": "/assets/images/toeic-003.webp",
            "image_fallback_text": "stipulate",
            "source": "test",
        },
    ]

    json_path = tmp_path / "vocab.json"
    csv_path = tmp_path / "vocab.csv"
    json_path.write_text(json.dumps(entries, ensure_ascii=False, indent=2), encoding="utf-8")

    queries_called: list[str] = []
    topic_query_finance = build_topic_fallback_query("Finance, Banking & Accounting")

    def fake_fetcher(query: str) -> bytes | None:
        queries_called.append(query)
        if query == topic_query_finance:
            return _make_sample_jpeg_bytes(900, 600)
        return None

    stats = process_vocab_images(
        json_path=json_path,
        csv_path=csv_path,
        public_dir=public_dir,
        fetcher=fake_fetcher,
        rate_limit_seconds=0.0,
    )

    assert stats["skipped_existing"] == 1
    assert stats["downloaded_webp"] == 1
    assert stats["fallback_svg"] == 1

    # Verify toeic-001 was skipped (no query made for its visual_query)
    assert "business expense receipt cash refund" not in queries_called
    # Verify toeic-002 tried primary query then 1 topic fallback query
    assert "unmatched primary visual query" in queries_called
    assert topic_query_finance in queries_called
    # Verify toeic-003 tried primary query + 1 topic fallback query, then created SVG and updated vocab.json
    updated = json.loads(json_path.read_text(encoding="utf-8"))
    assert updated[1]["image_path"] == "/assets/images/toeic-002.webp"
    assert updated[2]["image_path"] == "/assets/images/toeic-003.svg"
    assert (images_dir / "toeic-002.webp").exists()
    assert (images_dir / "toeic-003.svg").exists()

    report = validate_vocab_assets(json_path=json_path, public_dir=public_dir)
    assert report["total"] == 3
    assert report["webp_count"] == 2
    assert report["svg_count"] == 1
    assert report["error_count"] == 0


def test_real_project_assets_have_zero_errors_and_compact_webp_sizes() -> None:
    project_root = Path(__file__).resolve().parent.parent
    report = validate_vocab_assets(
        json_path=project_root / "src" / "data" / "vocab.json",
        public_dir=project_root / "public",
        forbid_text_svg_placeholders=True,
    )
    assert report["total"] >= 120
    assert report["error_count"] == 0
    assert report["webp_count"] + report["svg_count"] == report["total"]

    images_dir = project_root / "public" / "assets" / "images"
    for webp_file in images_dir.glob("*.webp"):
        assert 0 < webp_file.stat().st_size < 80 * 1024
        with Image.open(webp_file) as img:
            assert img.width <= 640


def test_convert_bytes_to_webp_strictly_enforces_target_max_bytes(tmp_path: Path) -> None:
    # Normal detailed image compresses strictly under target_max_bytes and width <= max_width
    normal = Image.new("RGB", (1280, 720), color=(248, 248, 247))
    draw = ImageDraw.Draw(normal)
    draw.rectangle([120, 120, 560, 580], fill=(46, 125, 91), outline=(26, 26, 26), width=4)
    draw.ellipse([700, 180, 1080, 560], fill=(201, 154, 59), outline=(26, 26, 26), width=4)
    normal_buf = io.BytesIO()
    normal.save(normal_buf, format="PNG")

    out_ok = tmp_path / "ok.webp"
    convert_bytes_to_webp(normal_buf.getvalue(), out_ok, max_width=640, target_max_bytes=80 * 1024)
    assert out_ok.is_file()
    assert out_ok.stat().st_size < 80 * 1024
    with Image.open(out_ok) as img:
        assert img.width <= 640

    # High-entropy noisy image that cannot fit a tiny target_max_bytes must raise ValueError
    rng = np.random.default_rng(2026)
    noise_arr = rng.integers(0, 256, size=(480, 640, 3), dtype=np.uint8)
    noisy_img = Image.fromarray(noise_arr, mode="RGB")
    noisy_buf = io.BytesIO()
    noisy_img.save(noisy_buf, format="PNG")

    out_fail = tmp_path / "too_big.webp"
    with pytest.raises(ValueError):
        convert_bytes_to_webp(
            noisy_buf.getvalue(),
            out_fail,
            max_width=640,
            target_max_bytes=512,
        )
    assert not out_fail.exists()


@pytest.mark.parametrize(
    "bad_html",
    [
        '<html><body><svg viewBox="0 0 100 100"><text x="10" y="20">invoice</text></svg></body></html>',
        '<html><body><svg viewBox="0 0 100 100"><tspan>123</tspan></svg></body></html>',
        '<html><body><canvas id="c"></canvas><script>ctx.fillText("sale", 10, 10);</script></body></html>',
        "<html><body><div>Visible label text</div></body></html>",
    ],
)
def test_render_editorial_webp_zero_text_guard_rejects_text(bad_html: str) -> None:
    from scripts.render_editorial_webp import assert_zero_text_html

    with pytest.raises((ValueError, AssertionError)):
        assert_zero_text_html(bad_html)


def test_render_editorial_webp_zero_text_guard_accepts_clean_scene() -> None:
    from scripts.render_editorial_webp import assert_zero_text_html

    clean_html = """<!doctype html>
<html>
<head>
<style>body { margin: 0; background: #F8F8F7; }</style>
</head>
<body>
  <svg viewBox="0 0 1280 720" width="1280" height="720" xmlns="http://www.w3.org/2000/svg">
    <rect x="0" y="0" width="1280" height="720" fill="#F8F8F7" />
    <rect x="220" y="180" width="320" height="380" rx="14" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="6" />
    <circle cx="820" cy="360" r="120" fill="#2E7D5B" stroke="#1A1A1A" stroke-width="6" />
    <path d="M 560 360 L 680 360" stroke="#C99A3B" stroke-width="10" />
  </svg>
</body>
</html>"""
    assert_zero_text_html(clean_html)


def _invoke_richness_guard(guard_fn: Any, img: Image.Image, img_path: Path) -> None:
    params = list(inspect.signature(guard_fn).parameters.values())
    first = params[0] if params else None
    ann = str(first.annotation).lower() if first else ""
    name = first.name.lower() if first else ""
    if "bytes" in ann or "bytes" in name:
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        guard_fn(buf.getvalue())
    elif "path" in ann or "path" in name:
        img.save(img_path, format="PNG")
        guard_fn(img_path)
    else:
        guard_fn(img)


def test_render_editorial_webp_richness_guard_rejects_blank_and_accepts_rich(
    tmp_path: Path,
) -> None:
    from scripts.render_editorial_webp import assert_editorial_richness

    blank = Image.new("RGB", (1280, 720), color=(248, 248, 247))
    with pytest.raises((ValueError, AssertionError)):
        _invoke_richness_guard(assert_editorial_richness, blank, tmp_path / "blank.png")

    low_contrast = Image.new("RGB", (1280, 720), color=(248, 248, 247))
    low_draw = ImageDraw.Draw(low_contrast)
    low_draw.rectangle([500, 260, 780, 460], fill=(242, 242, 240))
    with pytest.raises((ValueError, AssertionError)):
        _invoke_richness_guard(assert_editorial_richness, low_contrast, tmp_path / "low.png")

    rich = Image.new("RGB", (1280, 720), color=(248, 248, 247))
    draw = ImageDraw.Draw(rich)
    # Multi-part high-contrast editorial scene with charcoal, sage green, warm gold, and coral
    draw.rectangle([160, 140, 480, 560], fill=(26, 26, 26), outline=(26, 26, 26), width=6)
    draw.rectangle([200, 180, 440, 520], fill=(255, 255, 255), outline=(26, 26, 26), width=4)
    draw.ellipse([600, 180, 880, 460], fill=(46, 125, 91), outline=(26, 26, 26), width=5)
    draw.polygon([(920, 520), (1120, 220), (1160, 520)], fill=(201, 154, 59), outline=(26, 26, 26))
    draw.line([(490, 340), (590, 340)], fill=(194, 77, 58), width=12)
    draw.rectangle([120, 570, 1180, 585], fill=(26, 26, 26))
    _invoke_richness_guard(assert_editorial_richness, rich, tmp_path / "rich.png")
