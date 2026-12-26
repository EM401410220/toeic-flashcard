"""Unit tests for scripts/build_dataset.py (Phase 2 TDD)."""

from __future__ import annotations

import csv
import json
from pathlib import Path

import pytest

from scripts.build_dataset import (
    ALLOWED_LEVELS,
    ALLOWED_TOPICS,
    REQUIRED_FIELDS,
    export_dataset,
    normalize_entries,
    validate_dataset_coverage,
)


def _make_raw_entry(
    word: str = "reimburse",
    topic: str = "Finance, Banking & Accounting",
    level: int = 750,
    **overrides: object,
) -> dict[str, object]:
    base: dict[str, object] = {
        "word": word,
        "ipa": "/ˌriː.ɪmˈbɜːrs/",
        "pos": "v",
        "meaning_vi": "hoàn tiền, bồi hoàn chi phí",
        "topic": topic,
        "level": level,
        "collocations": [
            "reimburse expenses",
            "be reimbursed for travel costs",
            "reimburse employees",
        ],
        "example_en": (
            "The company will reimburse employees for all approved business travel expenses."
        ),
        "example_vi": (
            "Công ty sẽ hoàn trả cho nhân viên toàn bộ chi phí công tác đã được phê duyệt."
        ),
        "visual_query": "business expense receipt cash refund office desk",
        "source": "ZIM Academy & Barron's 600 Essential Words for the TOEIC",
    }
    base.update(overrides)
    return base


def test_normalize_deduplicates_by_case_insensitive_word() -> None:
    raw = [
        _make_raw_entry(word="Reimburse"),
        _make_raw_entry(word="  reimburse  ", meaning_vi="bản trùng lặp"),
        _make_raw_entry(
            word="stipulate",
            ipa="/ˈstɪp.jə.leɪt/",
            topic="Contracts & Legal",
            level=900,
            collocations=["stipulate a condition", "as stipulated in the contract"],
            example_en="The contract stipulates that payment must be made within thirty days.",
            example_vi="Hợp đồng quy định rằng khoản thanh toán phải được thực hiện trong 30 ngày.",
            visual_query="legal contract paper pen signature magnifying glass desk",
        ),
    ]

    normalized = normalize_entries(raw)

    assert len(normalized) == 2
    assert [item["id"] for item in normalized] == ["toeic-001", "toeic-002"]
    assert normalized[0]["word"] == "Reimburse" or normalized[0]["word"] == "reimburse"
    assert normalized[0]["word"] == "reimburse"
    assert normalized[0]["image_path"] == "/assets/images/toeic-001.webp"
    assert normalized[0]["image_fallback_text"] == "reimburse"
    for item in normalized:
        assert set(item.keys()) == set(REQUIRED_FIELDS)


def test_normalize_rejects_invalid_topic_level_or_missing_fields() -> None:
    with pytest.raises(ValueError, match="topic"):
        normalize_entries([_make_raw_entry(topic="Invalid Topic")])

    with pytest.raises(ValueError, match="level"):
        normalize_entries([_make_raw_entry(level=500)])

    with pytest.raises(ValueError, match="visual_query"):
        normalize_entries([_make_raw_entry(visual_query="too short")])

    with pytest.raises(ValueError, match="collocations"):
        normalize_entries([_make_raw_entry(collocations=[])])


def test_export_dataset_writes_valid_json_and_utf8_bom_csv(tmp_path: Path) -> None:
    normalized = normalize_entries([_make_raw_entry()])
    json_path = tmp_path / "vocab.json"
    csv_path = tmp_path / "vocab.csv"

    export_dataset(normalized, json_path=json_path, csv_path=csv_path)

    loaded_json = json.loads(json_path.read_text(encoding="utf-8"))
    assert len(loaded_json) == 1
    assert loaded_json[0]["id"] == "toeic-001"
    assert loaded_json[0]["meaning_vi"] == "hoàn tiền, bồi hoàn chi phí"

    raw_bytes = csv_path.read_bytes()
    assert raw_bytes.startswith(b"\xef\xbb\xbf"), "CSV must include UTF-8 BOM for Excel"

    with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
        rows = list(csv.DictReader(handle))
    assert len(rows) == 1
    assert rows[0]["word"] == "reimburse"
    assert "reimburse expenses" in rows[0]["collocations"]


def test_validate_dataset_coverage_checks_minimum_120_words_12_topics_4_levels() -> None:
    entries: list[dict[str, object]] = []
    idx = 0
    levels = sorted(ALLOWED_LEVELS)
    for topic in ALLOWED_TOPICS:
        for i in range(10):
            idx += 1
            entries.append(
                _make_raw_entry(
                    word=f"term_{idx}",
                    topic=topic,
                    level=levels[i % len(levels)],
                )
            )
    normalized = normalize_entries(entries)
    summary = validate_dataset_coverage(normalized, min_total=120, min_per_topic=10)
    assert summary["total"] == 120
    assert len(summary["by_topic"]) == 12
    assert len(summary["by_level"]) == 4


def test_generated_project_vocab_json_and_csv_meet_phase2_criteria() -> None:
    project_root = Path(__file__).resolve().parent.parent
    json_path = project_root / "src" / "data" / "vocab.json"
    csv_path = project_root / "src" / "data" / "vocab.csv"

    assert json_path.exists()
    assert csv_path.exists()
    assert csv_path.read_bytes().startswith(b"\xef\xbb\xbf")

    entries = json.loads(json_path.read_text(encoding="utf-8"))
    summary = validate_dataset_coverage(entries, min_total=120, min_per_topic=10)
    assert summary["total"] >= 120

    words = [item["word"] for item in entries]
    ids = [item["id"] for item in entries]
    assert len(words) == len(set(words))
    assert len(ids) == len(set(ids))
    for item in entries:
        assert set(item.keys()) == set(REQUIRED_FIELDS)
        assert len(str(item["visual_query"]).split()) >= 3

    with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
        csv_rows = list(csv.DictReader(handle))
    assert len(csv_rows) == len(entries)
