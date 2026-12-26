# TOEIC Flashcard Upgrade — Sequential Prompt Plan (Modules 1 → 5)

> **For agentic workers:** Run each module prompt **one at a time** in order (Module 1 → Module 2 → Module 3 → Module 4 → Module 5). Complete all unit tests, lint, build, and browser verification for a module before starting the next.

**Goal:** Upgrade the Ultra-Minimalist TOEIC Flashcard app (`2,880` cards) with FSRS-6 scheduling, backlog triage, 4-stage active recall & Leech Clinic, 2-tier Progressive Disclosure + Consistency Score, Local-First IndexedDB/PWA + Audio-First, and Lite Reading (`1T / i+1`) + cost-disciplined AI practice — with 0% data loss and 100% preservation of the monochrome minimalist UI.

**Architecture:** Additive migration layered over existing `localStorage` keys (`toeic_srs_v1`, `toeic_sentences_v1`, `toeic_settings_v1`, `toeic_custom_vocab_v1`, `toeic_gmail_sync_v1`), modularized under `src/lib/` (`src/lib/srs/`, `src/lib/study/`, `src/lib/db/`, `src/lib/ai/`), with all advanced controls tucked behind Tier 2 / Settings toggles so Tier 1 stays distraction-free.

**Tech Stack:** Vite 6, React 19, TypeScript 5.7, Tailwind CSS 3.4, Framer Motion, Lucide React, Vitest, `ts-fsrs` (Module 1), `dexie` + `vite-plugin-pwa` (Module 4).

**Spec:** [bổ sung tính năng.md](../../../bổ%20sung%20tính%20năng.md)

## Global Constraints
- **Ultra-Minimalist Monochrome UI (`AGENTS.md`):** Light `#FFFFFF`/`#FAFAFA`/`#111111`/`#666666`/`#E5E5E5`, Dark `#121212`/`#1A1A1A`/`#EDEDED`/`#999999`/`#2A2A2A`. Lucide SVG icons only (zero emojis). No blocking login walls, no gamification/XP/streaks that reset to 0.
- **Preserve Recent Card Design:** Zero images on flashcards, zero inner borders/boxes inside cards, Cambridge English definition on front face, Vietnamese example translation hidden behind `Xem dịch`, auto-hide `TopBar` with audio controls (`Nghe`, `US/UK`, `Tự đọc`).
- **Additive Migration Only:** Never delete or break existing `localStorage` keys (`toeic_srs_v1`, `toeic_settings_v1`, `toeic_gmail_sync_v1`, etc.) or `src/data/vocab.json` (`toeic-001` → `toeic-2880`).
- **Windows Toolchain Verification Gate:** Every module MUST pass `npx.cmd prettier --check "src/**/*.{ts,tsx,css}" "index.html"`, `npm.cmd run lint`, `npm.cmd test`, and `npm.cmd run build` before finishing.

## Review Focus
1. **Legacy `toeic_srs_v1` migration:** Existing 5-level cards (`level: 1..5`, `nextReview`) must seamlessly map into FSRS states on first load without resetting learned cards to New.
2. **Keyboard shortcut isolation:** Space, ArrowLeft/Right, `1-4`, `R`, `E` must never fire while typing in `<input>`, `<textarea>`, `<select>`, or when any `aria-modal="true"` dialog is open.
3. **Mobile `375px` layout integrity:** Zero horizontal overflow (`scrollWidth <= innerWidth`) across auto-hide `TopBar`, modals, Card Table, and Reader.
4. **Offline resilience:** Missing network or missing AI API key must fall back gracefully (mock mode / `"Cần kết nối mạng"` notice) without throwing unhandled errors.
5. **Backlog & Leech edge cases:** `> 50` overdue cards triggers triage banner cleanly; latency `> 30,000ms` (user walked away) is excluded from fluency metrics.

---

## Prompt 1 — Mô-đun 1: Lõi Lập lịch FSRS-6 & Quản trị Tải ôn (Chạy đầu tiên)

```text
Hãy triển khai Mô-đun 1 (Lõi FSRS-6 & Quản trị Tải ôn) cho dự án TOEIC Flashcard hiện tại (Vite + React 19 + TypeScript + Tailwind CSS), tuân thủ tuyệt đối kiến trúc additive migration và giao diện tối giản đơn sắc (không thêm ảnh, không phá vỡ TopBar tự ẩn và thẻ hiện tại).

Yêu cầu kỹ thuật:
1. Cài đặt thư viện `ts-fsrs` (`npm.cmd install ts-fsrs`).
2. Tạo module độc lập `src/lib/srs/` gồm:
   - `fsrsEngine.ts`: Lõi FSRS với 3 trạng thái Difficulty (D), Stability (S), Retrievability (R). Tự động ánh xạ ngược/xuôi tương thích 100% với `toeic_srs_v1` (5 cấp độ cũ) để không mất tiến độ cũ của người dùng.
   - `reviewLog.ts`: Lưu lịch sử ôn tập dạng append-only (`toeic_review_logs_v1`) gồm `card_id`, `rating`, `review_time`, `response_latency_ms`, `elapsed_days`, `scheduled_days`.
   - `loadBalancer.ts`: Smart Fuzz (giãn nhẹ ngày ôn sang ngày ít thẻ), Easy Days (chọn ngày trong tuần giảm 50% tải ôn, VD T7/CN), Desired Retention (thanh trượt 70%–95%, mặc định 90%, cảnh báo đỏ nếu > 92%), và Time-Budget Simulator (nhập số từ mới/ngày -> ước tính lượt ôn/ngày & số phút học/ngày sau 3 tháng).
   - `backlogTriage.ts`: Khi thẻ quá hạn > 50 thẻ, hiện banner đề xuất "Chế độ Giải cứu Backlog" (khóa từ mới về 0, giới hạn 60–80 thẻ/ngày, sắp xếp theo Descending Retrievability ưu tiên thẻ ~80–90% trước).
   - `examScheduler.ts`: Gắn `target_exam_date` cho bộ thẻ để tăng nhịp ôn trước ngày thi và hạ về chế độ duy trì sau khi thi.
3. Nối vào UI tối giản:
   - Thêm cài đặt chọn chế độ chấm điểm: Mặc định 2 nút (`Chưa thuộc` / `Đã thuộc`) và Nâng cao 4 nút (`Quên` / `Khó` / `Tốt` / `Dễ`, có nhãn nhỏ dưới nút Khó: "Nhớ đúng nhưng rất chật vật").
   - Đặt cấu hình FSRS (Retention, Easy Days, Simulator, Exam Date) trong một modal/ngăn cài đặt gọn gàng, không làm rối màn hình học thẻ.
4. Viết đầy đủ unit test trong `src/lib/srs/*.test.ts` và chạy pass 100%: `npm.cmd run format:check`, `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build`.
```

---

## Prompt 2 — Mô-đun 2: Thẻ Nguyên tử 4 Bậc, Xoay vòng Ngữ cảnh, Fluency Sprint & Phòng khám Leech

```text
Hãy triển khai Mô-đun 2 (Lộ trình Chủ động 4 Bậc, Fluency Sprint 90s & Phòng khám Leech) nối tiếp trên lõi FSRS ở Mô-đun 1, giữ nguyên màn hình thẻ mặc định sạch sẽ (mọi chế độ luyện tập nâng cao bật/tắt gọn trong cài đặt).

Yêu cầu kỹ thuật:
1. Tạo `src/lib/study/`:
   - `activeStages.ts`: Hỗ trợ gán mục tiêu cho phiên học: `Nhận diện (Receptive)` (mặc định) hoặc `Sản sinh (Productive)`. Ở chế độ Sản sinh, tự động nâng bậc theo Stability (S) của FSRS:
     + Bậc 1: Tiếp nhận ngữ cảnh + âm thanh.
     + Bậc 2: Điền khuyết Cloze (ẩn từ mục tiêu trong câu ví dụ, gợi ý nghĩa/chữ cái đầu).
     + Bậc 3: Gõ chính tả chủ động (chấp nhận sai 1 ký tự theo khoảng cách Levenshtein và highlight vị trí sai chính tả).
     + Bậc 4: Đặt câu ngắn thực tế (chỉ hiện ở các mốc ổn định cao, không bắt buộc mọi lượt).
   - `contextRotation.ts`: Xoay vòng câu ví dụ (nếu từ có nhiều ngữ cảnh) và Smart Sibling Dispersion + Chống nhiễu từ mới (tránh xếp từ đồng nghĩa/cùng nhóm nghĩa sát nhau trong ngày; mở Contrast Drill khi đã thuộc chắc hoặc hay nhầm).
   - `fluencyAndLeech.ts`:
     + Đo âm thầm `response_latency_ms` từ lúc hiện mặt trước đến lúc lật thẻ (bỏ qua nếu > 30.000ms).
     + Chế độ **Fluency Sprint (90 giây)**: lọc thẻ đã thuộc chắc nhưng phản xạ > 3.5 giây để luyện tốc độ không có từ mới.
     + **Phòng khám Leech**: tự gắn cờ thẻ bấm Again >= 5 lần và cung cấp 4 công cụ 1 chạm (xem từ dễ nhầm, tách thẻ, chuyển sang Cloze, thêm ghi chú mẹo nhớ cá nhân).
2. Tích hợp UI tối giản (monochrome, không ảnh, không khung thừa) vào tab Sổ tay & chế độ học.
3. Viết unit test cho Levenshtein, phân bậc 4 giai đoạn, lọc Fluency Sprint & Leech, sau đó chạy pass 100%: `npm.cmd run format:check`, `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build`.
```

---

## Prompt 3 — Mô-đun 3: Giao diện Hai Tầng (Progressive Disclosure), Card Table & Điểm Nhất quán (Consistency Score)

```text
Hãy triển khai Mô-đun 3 (Giao diện 2 Tầng, Card Table & Động lực Nhân văn) cho dự án TOEIC Flashcard, giữ nguyên phong cách Notion tối giản đơn sắc.

Yêu cầu kỹ thuật:
1. **Giao diện 2 Tầng (Progressive Disclosure):**
   - Tầng 1 (Mặc định): Màn hình chính sạch sẽ gồm nút CTA "Bắt đầu phiên hôm nay" (hiển thị số thẻ cần ôn + ước lượng phút), nút mở nhanh thu nạp từ/chọn chủ đề, và tóm tắt năng lực thực chất.
   - Tầng 2 (Không gian Chuyên sâu — bật/tắt bằng 1 nút toggle có lưu `localStorage`):
     + **Card Table** (`src/components/CardTable.tsx`): Quản lý toàn bộ 2.880 thẻ dạng bảng (lọc New / Learning / Review / Leech / Chậm phản xạ, lọc theo độ ổn định S, tìm kiếm tức thì, thao tác hàng loạt đổi tag / tạm ẩn / reset).
     + Phím tắt đầy đủ (`Space` lật, `1–4` chấm điểm, `R` nghe lại, `E` sửa nhanh ghi chú thẻ).
2. **Động lực Nhân văn (thay thế Streak cứng nhắc):**
   - Tạo `src/lib/analytics/consistency.ts` tính **Điểm Nhất quán (0%–100%)** trên cửa sổ trượt 30 ngày, cho phép 1–2 ngày nghỉ/tuần không mất trắng thành tích.
   - Thêm **Sàn tối thiểu ngày bận (5–10 thẻ / 3 phút)** và nhắc nhẹ quy tắc "Không bỏ quá 2 ngày liên tiếp".
   - Hiển thị biểu đồ tiến bộ thực chất (số từ phản xạ < 2 giây, tỷ lệ nắm vững kho TOEIC) và tùy chọn nhắc ôn 5 phút trước giờ ngủ.
3. Viết unit test cho `consistency.ts` và `CardTable.tsx`, kiểm tra responsive 375px và chạy pass 100%: `npm.cmd run format:check`, `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build`.
```

---

## Prompt 4 — Mô-đun 4: Kiến trúc Local-First (IndexedDB + PWA), Audio-First & Chủ quyền Dữ liệu

```text
Hãy triển khai Mô-đun 4 (Local-First IndexedDB/PWA, Audio-First/Commute Mode & Import/Export Toàn vẹn) cho dự án TOEIC Flashcard.

Yêu cầu kỹ thuật:
1. **Local-First & PWA:**
   - Cài đặt `dexie` (`npm.cmd install dexie`) và tạo `src/lib/db/flashcardDb.ts` lưu toàn bộ thẻ, FSRS state, `review_logs` và ghi chú cá nhân trong IndexedDB (tự động migrate 1 lần từ `localStorage` cũ, giữ tốc độ phản hồi < 50ms khi offline 100%).
   - Cấu hình PWA (`vite-plugin-pwa` hoặc Service Worker + `manifest.webmanifest`) để cài app trên điện thoại/desktop và chạy mượt khi mất mạng.
   - Nối lớp đồng bộ nền với tính năng Gmail Sync hiện có (`src/utils/gmailSync.ts`), tự đẩy `review_logs` khi có mạng lại và báo trạng thái offline êm ái.
2. **Audio-First & Chế độ Rảnh tay (Commute Mode):**
   - Thêm chế độ **Audio-First**: tự phát âm thanh trước, ẩn chữ viết ở mặt trước và chỉ hiện khi bấm gợi ý hoặc lật thẻ; hỗ trợ tốc độ `0.75x / 1.0x / 1.25x`.
   - Thêm **Commute Mode (Rảnh tay)**: tự phát câu hỏi -> đếm ngược 4 giây -> tự phát đáp án -> chuyển thẻ kế tiếp, tích hợp `Media Session API` để điều khiển bằng tai nghe/màn hình khóa.
3. **Chủ quyền Dữ liệu:**
   - Nâng cấp Export hỗ trợ **JSON, CSV và Markdown** (kèm đầy đủ lịch sử FSRS).
   - Nâng cấp Import hỗ trợ **CSV, JSON** và trình đọc tệp **`.apkg` của Anki** trên trình duyệt (dùng `jszip` + `sql.js` hoặc lazy-load để không làm nặng bundle chính).
4. Viết unit test cho lớp DB migration, Audio/Commute timer và Export/Import, rồi chạy pass 100%: `npm.cmd run format:check`, `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build`.
```

---

## Prompt 5 — Mô-đun 5: Trình Đọc & Đào câu (`1T / i+1`) + AI Thực hành Có kỷ luật Chi phí

```text
Hãy triển khai Mô-đun 5 (Trình Đọc & Đào câu 1T/i+1 + 2 Tính năng AI Thực hành) cho dự án TOEIC Flashcard, chạy mặc định ở **chế độ Mock hoàn chỉnh** để test mượt không cần API key và sẵn sàng nối API backend khi cần.

Yêu cầu kỹ thuật:
1. **Trình Đọc & Đào câu (`src/components/LiteReader.tsx`):**
   - Cho phép dán bài báo, đoạn văn hoặc phụ đề `.srt` / `.vtt`.
   - Đối chiếu từng từ (chuẩn hóa lemma) với kho từ đã học trong IndexedDB:
     + Hiển thị **% Độ phủ từ vựng** (đánh dấu vùng tối ưu 95%–98%).
     + Tự động highlight các câu chỉ có **đúng 1 từ mới (1T / i+1)**.
     + Bấm vào từ lạ mở popup nghĩa + nút **[+ Lưu thẻ 1 chạm]** mang theo đúng câu gốc vào kho thẻ.
2. **2 Tính năng AI Đầu ra (Strict JSON, tối ưu chi phí):**
   - **Chấm câu 30 giây:** Gõ 1 câu dùng từ mục tiêu -> trả về JSON chuẩn `{ is_natural, corrected_sentence, brief_explanation_vi, collocation_tip }` (tối đa ~150 token).
   - **Hội thoại Nhập vai 5 lượt (Structured Roleplay):** Cuối phiên ôn rút 3–5 từ vừa học tạo tình huống công sở TOEIC, hiện checklist từ mục tiêu và tự gạch dấu hoàn thành khi người dùng dùng đúng từ trong đoạn chat.
   - Thiết kế sẵn adapter `src/lib/ai/aiClient.ts` hỗ trợ chế độ **Mock offline** (mặc định) và gọi qua **backend proxy endpoint** (tuyệt đối không lộ API key ở frontend), có Shared Context Pool cache câu ví dụ và không sinh ảnh AI.
3. Viết unit test cho bộ phân tích `1T / i+1` (kèm parser `.srt`/`.vtt`) và `aiClient.ts`, sau đó chạy pass 100%: `npm.cmd run format:check`, `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build`.
```
