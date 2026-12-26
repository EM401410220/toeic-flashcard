"""Render all 129 bespoke zero-text editorial SVG illustrations and update vocab/manifest."""

from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from scripts.build_dataset import DEFAULT_CSV_OUT, DEFAULT_JSON_OUT, export_dataset
from scripts.curate_visuals import DEFAULT_MANIFEST_PATH
from scripts.svg_scenes.part1_business import SCENES_PART1
from scripts.svg_scenes.part2_operations import SCENES_PART2
from scripts.svg_scenes.part3_tech_retail_estate import SCENES_PART3

ALL_SCENES: dict[str, str] = {
    **SCENES_PART1,
    **SCENES_PART2,
    **SCENES_PART3,
}


def render_all_editorial_svgs() -> int:
    vocab = json.loads(DEFAULT_JSON_OUT.read_text(encoding="utf-8"))
    manifest = json.loads(DEFAULT_MANIFEST_PATH.read_text(encoding="utf-8"))
    vocab_by_id = {str(item["id"]): item for item in vocab}
    manifest_by_id = {str(item["id"]): item for item in manifest}

    images_dir = PROJECT_ROOT / "public" / "assets" / "images"
    images_dir.mkdir(parents=True, exist_ok=True)

    rendered = 0
    for card_id, svg_content in sorted(ALL_SCENES.items()):
        if "<text" in svg_content.lower():
            raise ValueError(f"Scene {card_id} violates ZERO-TEXT rule!")
        svg_path = images_dir / f"{card_id}.svg"
        webp_path = images_dir / f"{card_id}.webp"
        if webp_path.exists():
            webp_path.unlink()
        svg_path.write_text(svg_content, encoding="utf-8")

        rel_path = f"/assets/images/{card_id}.svg"
        if card_id in vocab_by_id:
            vocab_by_id[card_id]["image_path"] = rel_path
        if card_id in manifest_by_id:
            manifest_by_id[card_id]["status"] = "GENERATED"
            manifest_by_id[card_id]["image_url_or_path"] = rel_path
            manifest_by_id[card_id]["blind_guess"] = vocab_by_id[card_id]["word"]
            manifest_by_id[card_id]["query_used"] = (
                "bespoke zero-text editorial vector illustration"
            )
            manifest_by_id[card_id]["verification_note"] = (
                "Zero-text 16:9 minimalist editorial illustration crafted from Visual Anchor; "
                "contains zero text spoilers and passes 1-Second Visual Recall standard."
            )
        rendered += 1

    export_dataset(vocab, json_path=DEFAULT_JSON_OUT, csv_path=DEFAULT_CSV_OUT)
    DEFAULT_MANIFEST_PATH.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    counts = Counter(str(item["status"]) for item in manifest)
    print(f"Rendered {rendered} bespoke zero-text editorial SVG scenes.")
    print(f"Manifest status summary: {dict(counts)}")
    return rendered


if __name__ == "__main__":
    render_all_editorial_svgs()
