"""Assemble scripts/batches/batch_01.json (+456 entries) and src/data/recognition_lexicon.json (Tier 0)."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from scripts.batches.b01_part1 import PART1_TOPICS
from scripts.batches.b01_part2 import PART2_TOPICS
from scripts.batches.b01_part3 import PART3_TOPICS
from scripts.batches.b01_part4 import PART4_TOPICS

VOCAB_PATH = PROJECT_ROOT / "src" / "data" / "vocab.json"
BATCH_OUT = PROJECT_ROOT / "scripts" / "batches" / "batch_01.json"
RECOGNITION_OUT = PROJECT_ROOT / "src" / "data" / "recognition_lexicon.json"
CRAWLED_ZIM = PROJECT_ROOT / "scripts" / "raw" / "crawled_zim_600.json"
CRAWLED_T600 = PROJECT_ROOT / "scripts" / "raw" / "crawled_toeic_600.json"


def build_batch_01() -> list[dict[str, Any]]:
    all_topics: dict[str, list[tuple]] = {}
    for part in (PART1_TOPICS, PART2_TOPICS, PART3_TOPICS, PART4_TOPICS):
        all_topics.update(part)

    existing = json.loads(VOCAB_PATH.read_text(encoding="utf-8"))
    existing_words = {str(x["word"]).strip().lower() for x in existing}

    entries: list[dict[str, Any]] = []
    seen_in_batch: set[str] = set()
    collisions: list[tuple[str, str, str]] = []

    for topic, rows in all_topics.items():
        for row in rows:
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
                "source": "Phase 6 batch_01 — Curated TOEIC 900+ 3-Tier Corpus",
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
        print(f"COLLISIONS DETECTED ({len(collisions)}):")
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


def build_recognition_lexicon(batch_entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Initialize Tier 0 (recognition_lexicon.json) separated from main SRS vocab.json."""
    existing = json.loads(VOCAB_PATH.read_text(encoding="utf-8"))
    blocked_words = {str(x["word"]).strip().lower() for x in existing} | {
        str(x["word"]).strip().lower() for x in batch_entries
    }

    # Build topic -> first core_ref_id map for optional cross-referencing
    core_ref_by_keyword: dict[str, str] = {}
    for item in existing:
        core_ref_by_keyword[str(item["word"]).strip().lower()] = str(item["id"])

    rec_items: list[dict[str, Any]] = []
    seen_rec: set[str] = set()

    # Source 1: ZIM 600 crawled corpus (unused general/recognition words)
    if CRAWLED_ZIM.exists():
        zim_rows = json.loads(CRAWLED_ZIM.read_text(encoding="utf-8"))
        for row in zim_rows:
            raw_wp = str(row.get("word_pos", "")).strip()
            match = re.match(r"^([A-Za-z][A-Za-z\- ]+?)\s*\(([^)]+)\)", raw_wp)
            if not match:
                continue
            word = match.group(1).strip().lower()
            pos = match.group(2).strip().rstrip(".")
            ipa = str(row.get("ipa", "")).strip()
            meaning_vi = str(row.get("meaning_vi", "")).strip()
            domain = str(row.get("topic", "General Workplace")).strip()
            if not word or not meaning_vi or word in blocked_words or word in seen_rec:
                continue
            seen_rec.add(word)
            entry: dict[str, Any] = {
                "id": f"rec-{len(rec_items) + 1:04d}",
                "word": word,
                "ipa": ipa or f"/{word}/",
                "pos": pos or "n",
                "meaning_vi": meaning_vi,
                "tier": "recognition",
                "domain": domain,
            }
            # Attach optional core_ref_id if a related root word exists in core 144
            for root, cid in core_ref_by_keyword.items():
                if len(root) >= 5 and (word.startswith(root[:5]) or root.startswith(word[:5])):
                    entry["core_ref_id"] = cid
                    break
            rec_items.append(entry)

    # Source 2: crawled_toeic_600.json (additional unused recognition words)
    if CRAWLED_T600.exists():
        t600_rows = json.loads(CRAWLED_T600.read_text(encoding="utf-8"))
        for row in t600_rows:
            word = str(row.get("w", "")).strip().lower()
            pos = str(row.get("p", "n")).strip().strip("().").lower() or "n"
            ipa = str(row.get("ipa", "")).strip()
            meaning_vi = str(row.get("vi", "")).strip()
            domain = str(row.get("t", "General Business")).strip()
            if not word or not meaning_vi or word in blocked_words or word in seen_rec:
                continue
            seen_rec.add(word)
            entry = {
                "id": f"rec-{len(rec_items) + 1:04d}",
                "word": word,
                "ipa": ipa or f"/{word}/",
                "pos": pos,
                "meaning_vi": meaning_vi,
                "tier": "recognition",
                "domain": domain,
            }
            rec_items.append(entry)

    RECOGNITION_OUT.parent.mkdir(parents=True, exist_ok=True)
    RECOGNITION_OUT.write_text(
        json.dumps(rec_items, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(rec_items)} Tier 0 recognition entries -> {RECOGNITION_OUT}")
    return rec_items


if __name__ == "__main__":
    batch = build_batch_01()
    build_recognition_lexicon(batch)
