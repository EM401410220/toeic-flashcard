# 06 - PHASE 6: MỞ RỘNG KHO TỪ VỰNG 3 TẦNG (MỤC TIÊU TOEIC 900+)

## 1. Mục tiêu 3 tầng từ vựng & Quy tắc tách file (BẮT BUỘC ĐO LƯỜNG)

Để đạt trình độ **TOEIC 900+** thực chất (không dừng sớm ở mốc 600 từ), kho dữ liệu được quản lý theo **3 tầng tăng dần độ khó** và mở rộng nối tiếp theo từng đợt **400–500 mục/đợt** (`batch_01`, `batch_02`, `batch_03`,...):

| Tầng | Tên gọi & Phạm vi nội dung | Tổng mục tiêu | File lưu trữ |
| :--- | :--- | :--- | :--- |
| **Tầng 0** | **Nền tảng (Tổng vốn từ nhận diện)** — Từ nền tảng đọc hiểu báo/tin tức, nghe đa giọng | **4.500 – 7.000+ mục** | `src/data/recognition_lexicon.json` |
| **Tầng 1** | **Cốt lõi TOEIC** — Hợp đồng, tài chính, HR, logistics, văn phòng, bán hàng (đủ để không "mù" ngữ cảnh) | **1.200 – 2.000 từ** | `src/data/vocab.json` & `vocab.csv` |
| **Tầng 2** | **Chuyên sâu 900+** — Paraphrase Part 7, từ gây nhiễu Part 5/6, collocation, phrasal verb, thành ngữ công sở | **+1.000 – 2.500 mục** | `src/data/vocab.json` & `vocab.csv` |

### Quy tắc tách file để giữ UI & SRS tối giản
- **`src/data/vocab.json` & `src/data/vocab.csv`:** Chứa **Tầng 1 + Tầng 2** (mục tiêu tổng **2.200 – 4.500 mục**). Đây là nguồn dữ liệu chính cho hàng đợi ôn tập SRS (SM-2).
- **`src/data/recognition_lexicon.json`:** Chứa **Tầng 0**, có thể gắn trường tham chiếu `core_ref_id` trỏ về từ gốc ở Tầng 1/2 nếu liên quan. **Tuyệt đối không trộn vào hàng đợi ôn SRS chính** trừ khi người dùng chủ động bật cờ `include_recognition`.

---

## 2. Ràng buộc bảo toàn dữ liệu & Chống dừng sớm (ZERO BREAKING CHANGES)
1. **Giữ nguyên 100% ID cũ:** Tuyệt đối không đổi `id`, không xóa, không đảo thứ tự của **144 từ gốc** (`toeic-001` → `toeic-144`) và toàn bộ các từ đã nạp ở các batch trước.
2. **Bảo toàn `localStorage`:** Tiến độ SRS (SM-2) và câu tự đặt của người dùng phải khớp chính xác 100% sau mỗi đợt cập nhật.
3. **Đánh số ID nối tiếp:** Các mục mới trong mỗi batch luôn đánh số nối tiếp ngay sau ID lớn nhất hiện có (ví dụ: `batch_01` bắt đầu từ `toeic-145`).
4. **Khử trùng lặp cứng:** Chuẩn hóa bằng `word.trim().toLowerCase()` giữa batch mới với toàn bộ kho hiện có và trong nội bộ batch; bắt buộc ghi nhận và báo cáo **số mục bị loại do trùng**.
5. **Quy tắc chống dừng sớm (BẮT BUỘC):** **Cấm kết luận "hoàn tất mục tiêu 900+"** khi tổng kho chưa đạt ngưỡng tối thiểu của Tầng 1 (`>= 1.200`) và Tầng 2 (`>= 1.000`, tức tổng `vocab.json` `>= 2.200` mục).

---

## 3. Phân bổ nội dung & Schema tương thích ngược

### Phân bổ trong mỗi đợt (400–500 mục mới/đợt)
- **12 chủ đề TOEIC cốt lõi:** Phân bổ đều (~35–42 mục/chủ đề/đợt), giữ nguyên tên 12 chủ đề chuẩn từ Phase 2.
- **Ưu tiên độ khó 900+:** Tối thiểu **70% mục trong mỗi batch mới** phải thuộc mốc **`750`–`900`** hoặc thuộc nhóm `collocation` / `phrasal_verb` / `idiom` / `confusing_pairs`.

### Schema mở rộng (Backward-Compatible Optional Fields)
Giữ nguyên toàn bộ trường bắt buộc từ Phase 2, bổ sung các trường **tùy chọn (optional)** sau:

```json
{
  "id": "toeic-145",
  "word": "stipulate",
  "ipa": "/ˈstɪp.jə.leɪt/",
  "pos": "v",
  "meaning_vi": "quy định rõ (trong hợp đồng, điều khoản)",
  "topic": "Contracts & Legal",
  "level": 900,
  "tier": "extended_900",
  "entry_type": "word",
  "collocations": [
    "stipulate in the contract",
    "stipulate that",
    "strictly stipulate"
  ],
  "example_en": "The agreement stipulates that all invoices must be settled within 30 days.",
  "example_vi": "Bản thỏa thuận quy định rõ rằng mọi hóa đơn phải được thanh toán trong vòng 30 ngày.",
  "visual_query": "business contract document pen signing legal clause",
  "image_path": "/assets/images/toeic-145.webp",
  "image_fallback_text": "stipulate",
  "source": "Collected & normalized TOEIC vocabulary",
  "word_forms": ["stipulation (n)", "stipulated (adj)"],
  "synonyms": ["specify", "prescribe", "mandate"],
  "confusing_pairs": ["stimulate (kích thích)"],
  "register_note": "Formal / Legal & Business Contracts"
}
```

- **Kiểu dữ liệu bổ sung (`src/types/vocab.ts`):**
  - `tier?: "recognition" | "core" | "extended_900"` (tương ứng **Tầng 0** / **Tầng 1** / **Tầng 2**)
  - `entry_type?: "word" | "collocation" | "phrasal_verb" | "idiom"`
  - `word_forms?: string[]`
  - `synonyms?: string[]`
  - `confusing_pairs?: string[]`
  - `register_note?: string`
- **Quy định hiển thị trên Frontend (tối giản):** Chỉ hiển thị các trường mở rộng ở **Mặt sau thẻ** (bên dưới câu mẫu đối chiếu), dạng text nhỏ gọn đơn sắc. Nếu mục nào không có trường nào thì **không render** nhãn thừa hay dòng trống.

---

## 4. Pipeline dữ liệu, ảnh & kiểm tra toàn vẹn

### Bước 1: Thu thập & Gộp dữ liệu
- Dùng **Firecrawl MCP** / **Playwright MCP** thu thập từ vựng TOEIC thực tế (ghi rõ nguồn vào `scripts/collect_notes.md`).
- Lưu dữ liệu đợt mới vào `scripts/batches/batch_0X.json` (và cập nhật `src/data/recognition_lexicon.json` nếu đợt đó có bổ sung Tầng 0).
- Chạy `scripts/build_dataset.py` ở chế độ **append + deduplicate**:
  - Giữ nguyên toàn bộ `src/data/vocab.json` cũ.
  - Khử trùng lặp theo `word.trim().toLowerCase()`, gán `id` nối tiếp.
  - Xuất đồng thời `src/data/vocab.json` và `src/data/vocab.csv` (UTF-8 BOM).

### Bước 2: Pipeline ảnh (`--resume`) & Validate
- Chạy `scripts/download_images.py --resume`:
  - Bỏ qua toàn bộ ảnh đã tồn tại hợp lệ.
  - Tải và nén `.webp` (`max-width: 640px`, `< 80KB`) cho các mục mới; tự động tạo `.svg` fallback nếu tải thất bại.
- Chạy `scripts/validate_assets.py`:
  - Xác nhận `0` trùng lặp `word`, `0` trùng lặp `id`, `0` lỗi thiếu/hỏng file ảnh (`size > 0 bytes`).

---

## 5. Kiểm thử tự động bằng Playwright MCP
Chạy Playwright MCP kiểm thử trên **Desktop (`1280x800`)** và **Mobile (`390x844`)**:
1. Giả lập sẵn tiến độ SRS + câu tự đặt trong `localStorage` cho `toeic-001`, tải lại trang và xác nhận dữ liệu cũ giữ nguyên 100%.
2. Kiểm tra lọc theo 12 chủ đề, 4 mốc điểm (`450 / 600 / 750 / 900`) và chế độ `Shuffle` hoạt động mượt mà, `0 console errors`.
3. Kiểm tra thẻ có các trường mở rộng hiển thị gọn ở mặt sau, thẻ không có không bị vỡ layout hoặc dư dòng trống.
4. Kiểm tra ngẫu nhiên nhiều thẻ mới đảm bảo `0` ảnh vỡ (`img.complete && img.naturalWidth > 0`).

---

## 6. Tiêu chí bàn giao cuối mỗi đợt (BẮT BUỘC — CHUẨN KIỂM TOÁN)

Cuối mỗi đợt (`batch_01`, `batch_02`,...), báo cáo bàn giao **bắt buộc** trình bày đầy đủ và ngắn gọn 5 mục sau:

### 6.1. Bảng đối chiếu 3 tầng từ vựng

| Tầng | File dữ liệu | Hiện có sau đợt này | Mục tiêu đợt này | Tổng mục tiêu 900+ | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Tầng 0 (Nền tảng)** | `recognition_lexicon.json` | `...` | `+...` | `4.500 – 7.000+` | `Đang mở rộng / Đạt` |
| **Tầng 1 (Cốt lõi TOEIC)** | `vocab.json` / `.csv` | `...` | `+...` | `1.200 – 2.000` | `Đang mở rộng / Đạt` |
| **Tầng 2 (Chuyên sâu 900+)** | `vocab.json` / `.csv` | `...` | `+...` | `+1.000 – 2.500` | `Đang mở rộng / Đạt` |

### 6.2. Phân bổ dữ liệu & Kiểm soát chống dừng sớm
- Thống kê số lượng mục trên đủ **12 chủ đề TOEIC**.
- Tỷ lệ phân bổ **4 mốc điểm** (`450 / 600 / 750 / 900`) — xác nhận đạt tối thiểu **70% thuộc nhóm 750–900 / mở rộng**.
- Báo cáo chính xác **số mục bị loại do trùng `word`**.
- **Tuyệt đối không kết luận "hoàn tất mục tiêu 900+"** nếu Tầng 1 + Tầng 2 chưa đạt ngưỡng tổng mục tiêu.

### 6.3. Toàn vẹn ảnh & Dữ liệu cũ
- Báo cáo từ `scripts/validate_assets.py`: tổng số ảnh `.webp` thật / số ảnh `.svg` fallback / số lỗi (bắt buộc `0` lỗi).
- Xác nhận giữ nguyên 100% `id` (`toeic-001` → `toeic-144`) và dữ liệu `localStorage` của 144 từ gốc.

### 6.4. Kết quả kiểm thử Playwright MCP
- Xác nhận pass **100%** trên cả **Desktop (`1280x800`)** và **Mobile (`390x844`)**, `0 console errors`, `0` ảnh vỡ.

### 6.5. Prompt chạy ngay đợt tiếp theo (BẮT BUỘC IN RA)
In sẵn **1 khối code copy-paste** đã điền đầy đủ:
- Tên batch kế tiếp (ví dụ: `batch_02`),
- Số lượng mục cần thêm (`450–500` mục),
- ID bắt đầu tiếp theo (ví dụ: `toeic-601`),
- Trạng thái hiện tại của **Tầng 0 / Tầng 1 / Tầng 2** và trọng tâm cần bổ sung ở đợt kế tiếp.