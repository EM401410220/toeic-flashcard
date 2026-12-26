---
trigger: always_on
description: Strict 1-Second Visual Recall Curation Standard for all current and future TOEIC flashcard vocabulary items.
---

# Mandatory Visual Curation Standard (Applies to ALL Current & Future Vocabulary)

Every vocabulary item added to or updated in this project (whether 1 word or 1,000+ words) MUST obey the **1-Second Visual Recall Rule** before its image can be marked verified in `public/assets/images/` and `scripts/visual_curation_manifest.json`.

## Non-Negotiable Core Rule
If the vocabulary word is completely hidden and a learner glances at ONLY the image for 1 second, their FIRST thought must immediately be the target word (or its exact intended meaning).
- **NEVER** accept decorative, generic, vague, watermarked, text-spoiler, or loosely related images.
- **NEVER** blindly scrape unverified photos from Wikimedia/Openverse directly into `public/assets/images/`.
- **STRICTLY FORBIDDEN (ZERO TEXT-BOX PLACEHOLDERS):** NEVER leave a blank rectangle or text-only SVG placeholder displaying the target word (e.g. `<text>schedule</text>`) on ANY card—current or future. 100% of cards MUST have either a visually verified real photo (`PASS`) or a bespoke zero-text 16:9 minimalist editorial illustration (`GENERATED`, `.webp` or zero-text vector scene `.svg` with zero `<text>` tags). `scripts/validate_assets.py` enforces this gate automatically and fails if any `<text>` placeholder SVG exists.

## Mandatory 4-Step Workflow for Every Word
1. **Disambiguate & Build a Visual Anchor:** Disambiguate exact sense from `meaning_vi` + `example_en` and write a concrete 1-sentence Visual Anchor (single clear subject for nouns; peak unmistakable posture/motion for verbs; clear contrast/scale for adjectives; relatable real-life cause-and-effect scenario for abstract words — zero corporate clichés like handshakes, puzzle pieces, floating lightbulbs, or upward arrows).
2. **Targeted Search Queries (up to 3 attempts):** Search using concrete descriptive visual queries (never the raw word alone). Automatically reject watermarked stock domains (`shutterstock`, `gettyimages`, `istockphoto`, `alamy`, `canstockphoto`, `dreamstime`, `123rf`, `depositphotos`).
3. **Visual Inspection & 5-Rule Reject Filter (MANDATORY):** Open and visually inspect every candidate image before approving:
   - **Rule 1 (Blind Guess Test):** First word guessed without seeing the target word must match the exact target word/meaning.
   - **Rule 2 (Exact Sense & POS Match):** Matches exact intended sense and part of speech.
   - **Rule 3 (Single Clear Focus):** One dominant focal point, uncluttered background.
   - **Rule 4 (Zero Text Spoilers):** No target word, definitions, captions, subtitles, or dense text walls.
   - **Rule 5 (Visual Quality):** Crisp, well-lit, uncropped subject, zero watermarks or heavy logos.
4. **Fallback & Manifest Persistence:**
   - If no real photo passes after 3 attempts, generate a clean **zero-text 16:9 minimalist editorial flat illustration** (soft off-white `#F8F8F7` background, crisp charcoal `#1A1A1A` linework, restrained sage green `#2E7D5B` / warm gold `#C99A3B` / coral `#C24D3A` accents, zero text/letters/numbers/logos), visually inspect it to confirm 5/5 pass, compress to `.webp` (`<= 640px`, `< 80KB`), and ingest via `uv run python scripts/curate_visuals.py --ingest <dir>`.
   - If image generation is unavailable/rate-limited, keep the clean monochrome `.svg` fallback, set `status: "NEEDS_CUSTOM_IMAGE"` in `scripts/visual_curation_manifest.json`, and store the exact text-free `generation_prompt`.
