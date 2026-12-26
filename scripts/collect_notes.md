# Ghi chú Thu thập & Chuẩn hóa Dữ liệu Từ vựng TOEIC (Phase 2)

## 1. Công cụ MCP đã sử dụng
- **Firecrawl MCP (`firecrawl_mcp_auth_status`):** Đã kiểm tra trạng thái cài đặt; hệ thống yêu cầu biến môi trường `FIRECRAWL_API_KEY` để kích hoạt remote scraping, nên quy trình chuyển sang sử dụng **Playwright MCP** theo đúng hướng dẫn tại `2.md`.
- **Playwright MCP (`browser_navigate`, `browser_evaluate`, `browser_close`):** Sử dụng trình duyệt thật để truy cập, render DOM và trích xuất bảng từ vựng trực tiếp từ các nguồn học thuật/luyện thi TOEIC công khai.
  - *Lưu ý tuân thủ an toàn:* Trang `englishclub.com/business-english/vocabulary.php` trả về cổng chặn tự động HTTP 403 (`Just a moment...`) nên đã dừng ngay lập tức, không vượt cổng anti-bot và chuyển sang các nguồn mở hợp lệ bên dưới.

## 2. Các nguồn dữ liệu công khai đã thu thập
1. **ZIM Academy — Tổng hợp 600 Từ vựng TOEIC theo chủ đề thường gặp**
   - **URL:** `https://zim.vn/600-tu-vung-toeic`
   - **Dữ liệu trích xuất:** 50 bảng chủ đề chuẩn *600 Essential Words for the TOEIC* (~600 mục từ), bao gồm từ vựng, từ loại (`pos`), phiên âm IPA chuẩn Anh-Mỹ (`ipa`) và nghĩa tiếng Việt cốt lõi.
   - **Bản lưu thô:** `scripts/raw/crawled_zim_600.json`
2. **TOEIC 600 Words Open Dataset (Barron's / TFLAT Blog Corpus)**
   - **URL:** `https://github.com/tranngocminhhieu/toeic-600-words-dataset` (`data/toeic_600_words.csv`)
   - **Dữ liệu trích xuất:** 615 mục từ thuộc 50 chủ đề TOEIC, cung cấp câu ví dụ ngữ cảnh công sở (`example_en`), bản dịch câu mẫu tiếng Việt (`example_vi`), nghĩa tiếng Việt chi tiết và chủ đề gốc.
   - **Bản lưu thô:** `scripts/raw/crawled_toeic_600.json`
3. **TOEIC Practice Open Lexical Structure Reference**
   - **URL:** `https://github.com/seikaikyo/toeic-practice`
   - **Dữ liệu tham chiếu:** Cấu trúc phân tầng độ khó đọc hiểu TOEIC Reading Parts 5–7 theo các dải điểm mục tiêu (`450`, `600`, `750`, `900`).

## 3. Quy tắc ánh xạ & chuẩn hóa (`scripts/build_dataset.py`)
- **Ánh xạ 50 bài học gốc vào 12 chủ đề trọng tâm (`topic`):**
  1. `Contracts & Legal` ← *Contracts, Warranties (legal clauses)*
  2. `Marketing & Sales` ← *Marketing, Business Planning*
  3. `Office & Administration` ← *Office Procedures, Correspondence, Ordering Supplies*
  4. `Human Resources & Recruitment` ← *Job Advertising & Recruiting, Applying & Interviewing, Hiring & Training, Salaries & Benefits*
  5. `Finance, Banking & Accounting` ← *Banking, Accounting, Financial Statements, Taxes, Investments, Invoices*
  6. `Business Meetings & Negotiations` ← *Conferences, Board Meetings & Committees*
  7. `Corporate Travel & Hospitality` ← *General Travel, Airlines, Hotels, Car Rentals, Trains*
  8. `Logistics, Shipping & Supply Chain` ← *Shipping, Inventory*
  9. `Manufacturing & Operations` ← *Quality Control, Product Development*
  10. `Technology & IT Workplace` ← *Computers, Office Technology, Electronics*
  11. `Customer Service & Retail` ← *Shopping, Warranties (customer claims & refunds)*
  12. `Real Estate & Facilities` ← *Renting & Leasing, Property & Departments*
- **Phân bổ quy mô khởi tạo:** **144 từ vựng TOEIC thực tế** (12 từ/chủ đề × 12 chủ đề; mỗi chủ đề gồm đúng 3 từ mốc `450`, 3 từ mốc `600`, 3 từ mốc `750`, 3 từ mốc `900` → 36 từ mỗi mốc điểm).
- **Quy tắc `visual_query`:** Mọi từ (đặc biệt các động từ/danh từ trừu tượng như *reimburse, stipulate, obligate, comply, fluctuate, negotiate*) đều được gắn cụm danh từ tiếng Anh mô tả vật thể/bối cảnh thị giác cụ thể tại văn phòng, sân bay, nhà máy hoặc quầy giao dịch (tối thiểu 4 từ khóa cụ thể) để pipeline ảnh ở Phase 3 truy vấn chính xác.
- **Định dạng xuất:**
  - `src/data/vocab.json`: UTF-8 JSON chuẩn, định dạng mảng object thụt lề 2 dấu cách.
  - `src/data/vocab.csv`: UTF-8 kèm BOM (`utf-8-sig`) giúp Microsoft Excel mở trực tiếp tiếng Việt và ký tự IPA không bị lỗi font.


---

# Ghi chú Mở rộng Kho Từ vựng 3 Tầng — Phase 6 (`batch_01`)

## 1. Nguồn dữ liệu & Phương pháp tổng hợp (`batch_01`)
- **Tầng 0 (`src/data/recognition_lexicon.json`):** Khởi tạo **622 mục từ nhận diện nền tảng** tách biệt hoàn toàn khỏi `src/data/vocab.json` (không trộn vào hàng đợi SRS chính), trích xuất & khử trùng lặp từ hai nguồn công khai đã thu thập hợp lệ (`scripts/raw/crawled_zim_600.json` và `scripts/raw/crawled_toeic_600.json`), có gắn trường tham chiếu tùy chọn `core_ref_id` khi liên hệ với từ gốc.
- **Tầng 1 & Tầng 2 (`scripts/batches/batch_01.json` → gộp vào `src/data/vocab.json` & `vocab.csv`):**
  - Bổ sung **+456 mục mới** (`toeic-145` → `toeic-600`), chia đều chính xác **38 mục/chủ đề × 12 chủ đề** (đưa mỗi chủ đề từ 12 lên **50 mục/chủ đề**, tổng kho đạt **600 mục**).
  - Bảo toàn 100% ID (`toeic-001` → `toeic-144`), thứ tự, `image_path` và khả năng khớp `localStorage` của 144 từ gốc.
  - Khử trùng lặp cứng theo `word.trim().toLowerCase()` (phát hiện & loại 1 từ trùng `distribute` với kho gốc khi biên soạn, thay thế bằng `photocopy`, đạt `0` trùng lặp khi gộp).
  - Tỷ lệ độ khó 900+: **336 / 456 mục (`73.7%`, vượt ngưỡng 70%)** thuộc mốc `750`–`900` hoặc nhóm `collocation` / `phrasal_verb` / `idiom` / `confusing_pairs`.


---

# Ghi chú Mở rộng Kho Từ vựng 3 Tầng — Phase 6 (`batch_02`)

## 1. Phạm vi & Tổng hợp dữ liệu (`batch_02`)
- **Tầng 0 (`src/data/recognition_lexicon.json`):** Bổ sung mới **+810 mục** nền tảng đọc/nghe (loại `205` mục trùng lặp và nâng hạng `42` mục đã xuất hiện trong `batch_02` lên Tầng 1/2), đưa tổng Tầng 0 lên **1.390 mục** tách biệt hoàn toàn khỏi hàng đợi SRS chính.
- **Tầng 1 & Tầng 2 (`scripts/batches/batch_02.json` → gộp vào `src/data/vocab.json` & `vocab.csv`):**
  - Bổ sung **+456 mục mới** (`toeic-601` → `toeic-1056`), chia đều chính xác **38 mục/chủ đề × 12 chủ đề** (đưa mỗi chủ đề từ 50 lên **88 mục/chủ đề**, tổng kho đạt **1.056 mục**).
  - Bảo toàn 100% ID (`toeic-001` → `toeic-600`), thứ tự, `image_path` và dữ liệu `localStorage`.
  - Khử trùng lặp cứng theo `word.trim().toLowerCase()`: `0` mục trùng lặp khi gộp `batch_02.json` (`205` mục trùng đã bị lọc ở luồng mở rộng Tầng 0).


---

# Ghi chú Mở rộng Kho Từ vựng 3 Tầng — Phase 6 (`batch_03`)

## 1. Phạm vi & Tổng hợp dữ liệu (`batch_03`)
- **Tầng 0 (`src/data/recognition_lexicon.json`):** Bổ sung mới **+981 mục** nền tảng đọc/nghe (loại `204` mục trùng lặp và nâng hạng `34` mục đã xuất hiện trong `batch_03` lên Tầng 1/2), đưa tổng Tầng 0 lên **2.337 mục** tách biệt hoàn toàn khỏi hàng đợi SRS chính.
- **Tầng 1 & Tầng 2 (`scripts/batches/batch_03.json` → gộp vào `src/data/vocab.json` & `vocab.csv`):**
  - Bổ sung **+456 mục mới** (`toeic-1057` → `toeic-1512`), chia đều chính xác **38 mục/chủ đề × 12 chủ đề** (đưa mỗi chủ đề từ 88 lên **126 mục/chủ đề**, tổng kho đạt **1.512 mục**).
  - **Cột mốc Tầng 2:** Tầng 2 (`extended_900`) đạt **1.008 mục** (chính thức vượt ngưỡng tối thiểu `1.000` mục của Tầng 2; Tầng 1 đạt `504 / 1.200` nên tiếp tục mở rộng từ `batch_04`).
  - Bảo toàn 100% ID (`toeic-001` → `toeic-1056`), thứ tự, `image_path` và dữ liệu `localStorage`.
  - Khử trùng lặp cứng theo `word.trim().toLowerCase()`: phát hiện và thay thế `1` từ trùng khi biên soạn (`charter` → `ordinance`), `0` trùng lặp khi gộp vào `vocab.json`.

## Phase 6 — `batch_04` (`toeic-1513` → `toeic-1968`, +456 entries)
- **Tầng 1 (`core`) added:** +288 entries (cumulative: `792` / 1,200–2,000).
- **Tầng 2 (`extended_900`) added:** +168 entries (cumulative: `1,176` / 1,000–2,500).
- **High-difficulty ratio (`750`–`900` or `collocation`/`phrasal_verb`/`idiom`/`confusing_pairs`):** `379/456` (`83.1%`).
- **Tầng 0 (`src/data/recognition_lexicon.json`) expanded:** `2,337` → `4,037` (`+1,774` net new unique entries, `74` graduated into `vocab.json`, `81` raw duplicates skipped).
- **Deduplication:** `0` duplicates against `toeic-001`..`toeic-1512`; `100%` of existing IDs, order, `image_path`, and `localStorage` keys preserved.
- **Topic balance:** 12/12 topics at exactly `164` entries each (`total = 1,968`).

## Phase 6 — `batch_05` (`toeic-1969` → `toeic-2424`, +456 entries) — ALL 3 TIERS MINIMUM THRESHOLDS ACHIEVED
- **Tầng 1 (`core`) added:** +408 entries (cumulative: `1,200` / 1,200–2,000 — **REACHED MINIMUM THRESHOLD**).
- **Tầng 2 (`extended_900`) added:** +48 entries (cumulative: `1,224` / 1,000–2,500 — **EXCEEDED MINIMUM THRESHOLD**).
- **High-difficulty ratio (`750`–`900` or `collocation`/`phrasal_verb`/`idiom`/`confusing_pairs`):** `345/456` (`75.7%`).
- **Tầng 0 (`src/data/recognition_lexicon.json`) expanded:** `4,037` → `5,093` (`+1,086` net new unique entries, `30` graduated into `vocab.json`, `24` raw duplicates skipped — **EXCEEDED 4,500 MINIMUM THRESHOLD**).
- **Deduplication:** `0` duplicates against `toeic-001`..`toeic-1968`; `100%` of existing IDs, order, `image_path`, and `localStorage` keys preserved.
- **Topic balance:** 12/12 topics at exactly `202` entries each (`total = 2,424`).

## Phase 6 — `batch_06` (`toeic-2425` → `toeic-2880`, +456 entries) — UPPER-CEILING EXPANSION
- **Tầng 1 (`core`) added:** +228 entries (cumulative: `1,428` / 1,200–2,000).
- **Tầng 2 (`extended_900`) added:** +228 entries (cumulative: `1,452` / 1,000–2,500).
- **High-difficulty ratio (`750`–`900` or `collocation`/`phrasal_verb`/`idiom`/`confusing_pairs`):** `456/456` (`100.0%`).
- **Tầng 0 (`src/data/recognition_lexicon.json`) expanded:** `5,093` → `6,067` (`+977` net new unique entries, `3` graduated into `vocab.json`, `57` raw duplicates skipped).
- **Deduplication:** `0` duplicates against `toeic-001`..`toeic-2424`; `100%` of existing IDs, order, `image_path`, and `localStorage` keys preserved.
- **Topic balance:** 12/12 topics at exactly `240` entries each (`total = 2,880`).
