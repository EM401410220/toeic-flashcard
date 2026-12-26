"""Assemble scripts/batches/batch_06.json (+456 entries) and expand src/data/recognition_lexicon.json (+700+ Tier 0)."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from scripts.batches.b06_part1 import PART1_TOPICS
from scripts.batches.b06_part2 import PART2_TOPICS
from scripts.batches.b06_part3 import PART3_TOPICS
from scripts.batches.b06_part4 import PART4_TOPICS
from scripts.batches.b06_replacements_a import REPLACEMENTS_A
from scripts.batches.b06_replacements_b import REPLACEMENTS_B
from scripts.batches.tier0_b06_words import TIER0_B06_RAW

VOCAB_PATH = PROJECT_ROOT / "src" / "data" / "vocab.json"
BATCH_OUT = PROJECT_ROOT / "scripts" / "batches" / "batch_06.json"
RECOGNITION_PATH = PROJECT_ROOT / "src" / "data" / "recognition_lexicon.json"


def build_batch_06() -> list[dict[str, Any]]:
    all_topics: dict[str, list[tuple]] = {}
    for part in (PART1_TOPICS, PART2_TOPICS, PART3_TOPICS, PART4_TOPICS):
        all_topics.update(part)

    existing = json.loads(VOCAB_PATH.read_text(encoding="utf-8"))
    existing_words = {str(x["word"]).strip().lower() for x in existing}

    entries: list[dict[str, Any]] = []
    seen_in_batch: set[str] = set()
    collisions: list[tuple[str, str, str]] = []

    replacements: dict[tuple[str, str], tuple] = {}
    replacements.update(REPLACEMENTS_A)
    replacements.update(REPLACEMENTS_B)

    for topic, rows in all_topics.items():
        for raw_row in rows:
            row = replacements.get((topic, raw_row[0]), raw_row)
            (
                word,
                ipa,
                pos,
                meaning_vi,
                level,
                tier,
                entry_type,
                collocations,
                example_en,
                example_vi,
                visual_query,
                word_forms,
                synonyms,
                confusing_pairs,
                register_note,
            ) = row
            norm = word.strip().lower()
            if norm in existing_words:
                collisions.append((topic, word, "existing_vocab"))
                continue
            if norm in seen_in_batch:
                collisions.append((topic, word, "intra_batch"))
                continue
            seen_in_batch.add(norm)

            item: dict[str, Any] = {
                "word": norm,
                "ipa": ipa,
                "pos": pos,
                "meaning_vi": meaning_vi,
                "topic": topic,
                "level": level,
                "tier": tier,
                "entry_type": entry_type,
                "collocations": collocations,
                "example_en": example_en,
                "example_vi": example_vi,
                "visual_query": visual_query,
                "source": "Phase 6 batch_06 — Curated TOEIC 900+ Upper-Ceiling Corpus",
            }
            if word_forms:
                item["word_forms"] = word_forms
            if synonyms:
                item["synonyms"] = synonyms
            if confusing_pairs:
                item["confusing_pairs"] = confusing_pairs
            if register_note:
                item["register_note"] = register_note
            entries.append(item)

    if collisions:
        print(f"BATCH_06 COLLISIONS DETECTED ({len(collisions)}):")
        for c in collisions:
            print(" ", c)
        sys.exit(2)

    BATCH_OUT.parent.mkdir(parents=True, exist_ok=True)
    BATCH_OUT.write_text(
        json.dumps(entries, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(entries)} unique entries -> {BATCH_OUT}")
    return entries


def expand_recognition_lexicon(batch_entries: list[dict[str, Any]]) -> None:
    existing_vocab = json.loads(VOCAB_PATH.read_text(encoding="utf-8"))
    blocked_words = {str(x["word"]).strip().lower() for x in existing_vocab} | {
        str(x["word"]).strip().lower() for x in batch_entries
    }

    existing_rec: list[dict[str, Any]] = (
        json.loads(RECOGNITION_PATH.read_text(encoding="utf-8"))
        if RECOGNITION_PATH.exists()
        else []
    )
    filtered_rec = [
        item for item in existing_rec if str(item["word"]).strip().lower() not in blocked_words
    ]
    graduated = len(existing_rec) - len(filtered_rec)

    seen_rec = {str(item["word"]).strip().lower() for item in filtered_rec}
    max_num = max(
        (int(str(item["id"]).split("-")[-1]) for item in existing_rec if "-" in str(item.get("id", ""))),
        default=0,
    )
    next_num = max_num + 1
    added = 0
    skipped_dup = 0

    for word, pos, ipa, meaning_vi, domain in TIER0_B06_RAW:
        norm = word.strip().lower()
        if not norm or norm in blocked_words or norm in seen_rec:
            skipped_dup += 1
            continue
        seen_rec.add(norm)
        filtered_rec.append(
            {
                "id": f"rec-{next_num:04d}",
                "word": norm,
                "ipa": ipa,
                "pos": pos,
                "meaning_vi": meaning_vi,
                "tier": "recognition",
                "domain": domain,
            }
        )
        next_num += 1
        added += 1

    RECOGNITION_PATH.write_text(
        json.dumps(filtered_rec, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(
        f"Tier 0 recognition_lexicon.json updated: prev={len(existing_rec)}, "
        f"graduated_to_vocab={graduated}, added=+{added}, skipped_dup={skipped_dup}, "
        f"total={len(filtered_rec)}"
    )


if __name__ == "__main__":
    batch = build_batch_06()
    expand_recognition_lexicon(batch)
