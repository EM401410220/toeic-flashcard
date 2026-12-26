"""Normalize and export TOEIC vocabulary dataset to vocab.json and vocab.csv."""

from __future__ import annotations

import argparse
import csv
import json
import re
from collections import Counter
from pathlib import Path
from typing import Any

ALLOWED_LEVELS: tuple[int, ...] = (450, 600, 750, 900)

ALLOWED_TIERS: tuple[str, ...] = ("recognition", "core", "extended_900")
ALLOWED_ENTRY_TYPES: tuple[str, ...] = ("word", "collocation", "phrasal_verb", "idiom")

ALLOWED_TOPICS: tuple[str, ...] = (
    "Contracts & Legal",
    "Marketing & Sales",
    "Office & Administration",
    "Human Resources & Recruitment",
    "Finance, Banking & Accounting",
    "Business Meetings & Negotiations",
    "Corporate Travel & Hospitality",
    "Logistics, Shipping & Supply Chain",
    "Manufacturing & Operations",
    "Technology & IT Workplace",
    "Customer Service & Retail",
    "Real Estate & Facilities",
)

REQUIRED_FIELDS: tuple[str, ...] = (
    "id",
    "word",
    "ipa",
    "pos",
    "meaning_vi",
    "topic",
    "level",
    "collocations",
    "example_en",
    "example_vi",
    "visual_query",
    "image_path",
    "image_fallback_text",
    "source",
)

OPTIONAL_FIELDS: tuple[str, ...] = (
    "tier",
    "entry_type",
    "word_forms",
    "synonyms",
    "confusing_pairs",
    "register_note",
)

CSV_FIELDS: tuple[str, ...] = REQUIRED_FIELDS + OPTIONAL_FIELDS

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SEED_PATH = PROJECT_ROOT / "scripts" / "raw" / "toeic_seed_entries.json"
DEFAULT_JSON_OUT = PROJECT_ROOT / "src" / "data" / "vocab.json"
DEFAULT_CSV_OUT = PROJECT_ROOT / "src" / "data" / "vocab.csv"


def _parse_string_list(raw_value: Any) -> list[str]:
    if isinstance(raw_value, str):
        parts = [part.strip() for part in raw_value.split("|")]
    elif isinstance(raw_value, list):
        parts = [str(part).strip() for part in raw_value]
    else:
        parts = []
    return [part for part in parts if part]


def _parse_collocations(raw_value: Any) -> list[str]:
    cleaned = _parse_string_list(raw_value)
    if len(cleaned) < 2:
        raise ValueError("Field 'collocations' must contain at least 2 non-empty phrases.")
    return cleaned


def _normalize_single_entry(raw: dict[str, Any], entry_id: str) -> dict[str, Any]:
    word = str(raw.get("word", "")).strip().lower()
    if not word:
        raise ValueError("Field 'word' must be a non-empty string.")

    ipa = str(raw.get("ipa", "")).strip()
    pos = str(raw.get("pos", "")).strip().rstrip(".")
    meaning_vi = str(raw.get("meaning_vi", "")).strip()
    topic = str(raw.get("topic", "")).strip()
    example_en = str(raw.get("example_en", "")).strip()
    example_vi = str(raw.get("example_vi", "")).strip()
    visual_query = str(raw.get("visual_query", "")).strip()
    source = str(raw.get("source", "Collected & normalized TOEIC vocabulary")).strip()

    if not ipa:
        raise ValueError(f"Word '{word}': missing 'ipa'.")
    if not pos:
        raise ValueError(f"Word '{word}': missing 'pos'.")
    if not meaning_vi:
        raise ValueError(f"Word '{word}': missing 'meaning_vi'.")
    if topic not in ALLOWED_TOPICS:
        raise ValueError(f"Word '{word}': invalid 'topic' '{topic}'.")

    try:
        level = int(raw.get("level", 0))
    except (TypeError, ValueError) as exc:
        raise ValueError(f"Word '{word}': invalid 'level'.") from exc
    if level not in ALLOWED_LEVELS:
        raise ValueError(f"Word '{word}': 'level' {level} not in {ALLOWED_LEVELS}.")

    collocations = _parse_collocations(raw.get("collocations"))

    if not example_en or not example_vi:
        raise ValueError(f"Word '{word}': 'example_en' and 'example_vi' are required.")

    if len(visual_query.split()) < 3:
        raise ValueError(
            f"Word '{word}': 'visual_query' must contain at least 3 concrete words."
        )
    if not source:
        raise ValueError(f"Word '{word}': 'source' is required.")

    entry: dict[str, Any] = {
        "id": entry_id,
        "word": word,
        "ipa": ipa,
        "pos": pos,
        "meaning_vi": meaning_vi,
        "topic": topic,
        "level": level,
        "collocations": collocations,
        "example_en": example_en,
        "example_vi": example_vi,
        "visual_query": visual_query,
        "image_path": f"/assets/images/{entry_id}.webp",
        "image_fallback_text": word,
        "source": source,
    }

    # Optional backward-compatible Phase 6 fields
    raw_tier = raw.get("tier")
    if raw_tier is not None and str(raw_tier).strip():
        tier = str(raw_tier).strip()
        if tier not in ALLOWED_TIERS:
            raise ValueError(f"Word '{word}': invalid 'tier' '{tier}'.")
        entry["tier"] = tier

    raw_entry_type = raw.get("entry_type")
    if raw_entry_type is not None and str(raw_entry_type).strip():
        entry_type = str(raw_entry_type).strip()
        if entry_type not in ALLOWED_ENTRY_TYPES:
            raise ValueError(f"Word '{word}': invalid 'entry_type' '{entry_type}'.")
        entry["entry_type"] = entry_type

    for list_field in ("word_forms", "synonyms", "confusing_pairs"):
        parsed_list = _parse_string_list(raw.get(list_field))
        if parsed_list:
            entry[list_field] = parsed_list

    raw_register = raw.get("register_note")
    if raw_register is not None and str(raw_register).strip():
        entry["register_note"] = str(raw_register).strip()

    missing = [field for field in REQUIRED_FIELDS if field not in entry]
    if missing:
        raise ValueError(f"Word '{word}': missing fields {missing}.")

    return entry


def normalize_entries(raw_entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Deduplicate by word and validate 100% of required schema fields."""
    seen_words: set[str] = set()
    normalized: list[dict[str, Any]] = []

    for raw in raw_entries:
        word = str(raw.get("word", "")).strip().lower()
        if not word:
            raise ValueError("Field 'word' must be a non-empty string.")
        if word in seen_words:
            continue

        seen_words.add(word)
        index = len(normalized) + 1
        entry_id = f"toeic-{index:03d}"
        normalized.append(_normalize_single_entry(raw, entry_id))

    return normalized


def _extract_numeric_id(entry_id: str) -> int:
    match = re.search(r"(\d+)$", str(entry_id).strip())
    return int(match.group(1)) if match else 0


def append_batch_entries(
    existing_entries: list[dict[str, Any]],
    batch_raw_entries: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Append new batch entries without modifying existing IDs, order, or assets."""
    preserved = [dict(item) for item in existing_entries]
    seen_words: set[str] = {
        str(item.get("word", "")).strip().lower() for item in preserved
    }
    max_num = max((_extract_numeric_id(str(item.get("id", ""))) for item in preserved), default=0)

    added: list[dict[str, Any]] = []
    duplicate_words: list[str] = []

    for raw in batch_raw_entries:
        word = str(raw.get("word", "")).strip().lower()
        if not word:
            raise ValueError("Batch entry has empty 'word'.")
        if word in seen_words:
            duplicate_words.append(word)
            continue

        seen_words.add(word)
        max_num += 1
        entry_id = f"toeic-{max_num:03d}"
        added.append(_normalize_single_entry(raw, entry_id))

    merged = preserved + added

    high_diff = sum(
        1
        for item in added
        if int(item["level"]) >= 750
        or item.get("entry_type") in ("collocation", "phrasal_verb", "idiom")
        or bool(item.get("confusing_pairs"))
    )

    stats = {
        "existing_count": len(preserved),
        "added_count": len(added),
        "total_count": len(merged),
        "duplicate_count": len(duplicate_words),
        "duplicate_words": duplicate_words,
        "first_new_id": added[0]["id"] if added else None,
        "last_new_id": added[-1]["id"] if added else None,
        "batch_by_topic": dict(Counter(str(item["topic"]) for item in added)),
        "batch_by_level": dict(Counter(int(item["level"]) for item in added)),
        "batch_by_tier": dict(Counter(str(item.get("tier", "core")) for item in added)),
        "batch_by_entry_type": dict(
            Counter(str(item.get("entry_type", "word")) for item in added)
        ),
        "high_difficulty_count": high_diff,
        "high_difficulty_ratio": (high_diff / len(added)) if added else 0.0,
    }
    return merged, stats


def validate_dataset_coverage(
    entries: list[dict[str, Any]],
    *,
    min_total: int = 120,
    min_per_topic: int = 10,
) -> dict[str, Any]:
    """Verify minimum count, all 12 topics, and all 4 score levels."""
    if len(entries) < min_total:
        raise ValueError(f"Dataset has {len(entries)} entries, expected at least {min_total}.")

    topic_counts = Counter(str(item["topic"]) for item in entries)
    for topic in ALLOWED_TOPICS:
        count = topic_counts.get(topic, 0)
        if count < min_per_topic:
            raise ValueError(
                f"Topic '{topic}' has {count} entries, expected at least {min_per_topic}."
            )

    level_counts = Counter(int(item["level"]) for item in entries)
    for level in ALLOWED_LEVELS:
        if level_counts.get(level, 0) < 1:
            raise ValueError(f"Level {level} has 0 entries.")

    return {
        "total": len(entries),
        "by_topic": dict(topic_counts),
        "by_level": dict(level_counts),
    }


def load_raw_entries(input_path: Path) -> list[dict[str, Any]]:
    """Load raw entries from JSON or UTF-8/BOM CSV for repeatable expansion."""
    if input_path.suffix.lower() == ".csv":
        with input_path.open("r", encoding="utf-8-sig", newline="") as handle:
            return list(csv.DictReader(handle))
    return list(json.loads(input_path.read_text(encoding="utf-8")))


def export_dataset(
    entries: list[dict[str, Any]],
    *,
    json_path: Path = DEFAULT_JSON_OUT,
    csv_path: Path = DEFAULT_CSV_OUT,
) -> None:
    """Write normalized entries simultaneously to JSON (UTF-8) and CSV (UTF-8 BOM)."""
    json_path.parent.mkdir(parents=True, exist_ok=True)
    csv_path.parent.mkdir(parents=True, exist_ok=True)

    json_path.write_text(
        json.dumps(entries, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    with csv_path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(CSV_FIELDS), extrasaction="ignore")
        writer.writeheader()
        for item in entries:
            row: dict[str, Any] = {field: "" for field in CSV_FIELDS}
            for key, value in item.items():
                if key not in row:
                    continue
                if isinstance(value, list):
                    row[key] = " | ".join(str(v) for v in value)
                else:
                    row[key] = value
            writer.writerow(row)


def main() -> None:
    parser = argparse.ArgumentParser(description="Build TOEIC vocab.json and vocab.csv")
    parser.add_argument(
        "--input",
        type=Path,
        default=DEFAULT_SEED_PATH,
        help="Path to raw JSON or CSV vocabulary seed file (full rebuild mode)",
    )
    parser.add_argument(
        "--append-batch",
        type=Path,
        default=None,
        help="Path to batch JSON/CSV to append & deduplicate onto existing vocab.json",
    )
    parser.add_argument("--json-out", type=Path, default=DEFAULT_JSON_OUT)
    parser.add_argument("--csv-out", type=Path, default=DEFAULT_CSV_OUT)
    parser.add_argument("--min-total", type=int, default=120)
    parser.add_argument("--min-per-topic", type=int, default=10)
    args = parser.parse_args()

    if args.append_batch is not None:
        existing = load_raw_entries(args.json_out) if args.json_out.exists() else []
        batch_raw = load_raw_entries(args.append_batch)
        merged, stats = append_batch_entries(existing, batch_raw)
        summary = validate_dataset_coverage(
            merged,
            min_total=args.min_total,
            min_per_topic=args.min_per_topic,
        )
        export_dataset(merged, json_path=args.json_out, csv_path=args.csv_out)
        print(
            f"Appended batch {args.append_batch.name}: "
            f"+{stats['added_count']} new ({stats['first_new_id']} -> {stats['last_new_id']}), "
            f"removed {stats['duplicate_count']} duplicate(s), "
            f"total={summary['total']}"
        )
        print(
            f"Batch high-difficulty (>=750 or collocation/phrasal_verb/idiom/confusing_pairs): "
            f"{stats['high_difficulty_count']}/{stats['added_count']} "
            f"({stats['high_difficulty_ratio'] * 100:.1f}%)"
        )
        print(f"Batch tiers: {stats['batch_by_tier']}")
        print(f"Batch entry types: {stats['batch_by_entry_type']}")
        print(f"Total levels: {summary['by_level']}")
        for topic, count in summary["by_topic"].items():
            print(f"  - {topic}: {count}")
        return

    raw_entries = load_raw_entries(args.input)
    normalized = normalize_entries(raw_entries)
    summary = validate_dataset_coverage(
        normalized,
        min_total=args.min_total,
        min_per_topic=args.min_per_topic,
    )
    export_dataset(normalized, json_path=args.json_out, csv_path=args.csv_out)

    print(f"Exported {summary['total']} TOEIC words -> {args.json_out} & {args.csv_out}")
    print(f"Levels: {summary['by_level']}")
    for topic, count in summary["by_topic"].items():
        print(f"  - {topic}: {count}")


if __name__ == "__main__":
    main()
