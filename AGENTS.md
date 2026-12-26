# Project Rules — Ultra-Minimalist TOEIC Flashcard

1. **Ultra-Minimalist Monochrome UI (`0.md`):** Keep the single-focus Notion-style monochrome design (`#FFFFFF`/`#FAFAFA`/`#111111`/`#666666`/`#E5E5E5` in Light Mode; `#121212`/`#1A1A1A`/`#EDEDED`/`#999999`/`#2A2A2A` in Dark Mode). Never add hero banners, gamification, streaks, XP, charts, or login walls.
2. **Strict 1-Second Visual Recall Curation (`.agents/rules/visual-curation.md`):** Whenever new vocabulary is added or existing images are updated, NEVER leave unverified/misleading/watermarked photos OR text-only placeholder SVGs (e.g., boxes displaying the target word) in `public/assets/images/`. 100% of cards MUST have a visually verified real photo (`PASS`) or a bespoke zero-text 16:9 minimalist editorial illustration (`GENERATED`, `.webp` or zero-text vector scene `.svg`) tracked in `scripts/visual_curation_manifest.json`.
3. **Standard Expansion Workflow:**
   - Add/edit words → `uv run python scripts/build_dataset.py`
   - Create bespoke zero-text illustration (via Image Generator `--ingest <folder>` or `scripts/svg_scenes/`) and sync manifest → `uv run python scripts/curate_visuals.py --sync`
   - Verify 100% asset integrity & zero text-only placeholders → `uv run python scripts/validate_assets.py`
