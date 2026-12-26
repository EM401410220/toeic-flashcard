# **Bộ Prompt Nâng Cấp & Bổ Sung Tính Năng cho Web App Vocab Flashcard**

Để AI lập trình hiệu quả, không làm vỡ cấu trúc code cũ và không bỏ sót logic, bạn **không nên dán toàn bộ danh sách tính năng trong một lần**. Hãy chạy lần lượt **Prompt 0** để AI hiểu dự án hiện tại, sau đó dán từng **Prompt mô-đun (từ 1 đến 6\)** theo thứ tự ưu tiên bạn muốn xây dựng.

*(Mẹo: Thay thế các đoạn nằm trong dấu ngoặc vuông \[...\] bằng thông tin thực tế của trang web bạn).*

## **Prompt 0: Khởi tạo Ngữ cảnh & Lập Kế hoạch (Chạy đầu tiên)**

Đóng vai một Principal Full-Stack Engineer và Product Architect chuyên về EdTech. Tôi đang có một trang web học từ vựng flashcard sử dụng tech stack: \[VD: React/Next.js \+ Tailwind CSS \+ Supabase/Firebase/Node.js\].

Tôi muốn nâng cấp trang web này theo kiến trúc sản phẩm mới gồm các trụ cột: lõi lập lịch trí nhớ FSRS, quản trị tải ôn & giải cứu backlog, thẻ nguyên tử \+ luyện tập sản sinh chủ động, giao diện 2 tầng (Progressive Disclosure), động lực nhân văn (Consistency Score), chế độ ngoại tuyến (Local-First) và tích hợp AI tối ưu chi phí.

**Trước khi viết bất kỳ dòng code nào**, hãy:

1. Rà soát cấu trúc thư mục, schema database hiện tại và các component ôn thẻ chính của dự án.  
2. Đề xuất chiến lược mở rộng database theo nguyên tắc **additive migration** (chỉ thêm trường/bảng mới, không phá vỡ dữ liệu học hiện có của người dùng).  
3. Tóm tắt các file cần chỉnh sửa hoặc tạo mới để sẵn sàng triển khai từng mô-đun kế tiếp.

## **Prompt 1: Nâng cấp Lõi Lập lịch FSRS-6 & Quản trị Tải ôn (Ưu tiên \#1)**

Hãy triển khai nâng cấp hệ thống lập lịch ôn tập (SRS) cho trang web từ thuật toán hiện tại sang **FSRS** (có thể dùng thư viện chuẩn ts-fsrs cho JavaScript/TypeScript) kèm các cơ chế chống quá tải sau:

**1\. Lõi FSRS & Chống bấm nhầm nút Hard:**

* Tích hợp thuật toán FSRS với mô hình 3 trạng thái: Difficulty (![][image1]), Stability (![][image2]), và Retrievability (![][image3]). Lưu lịch sử ôn tập dưới dạng bảng/mảng chỉ nối thêm (**append-only review log**) gồm: card\_id, rating, review\_time, response\_latency\_ms, elapsed\_days, scheduled\_days.  
* Hỗ trợ 2 chế độ chấm điểm (người dùng tự chuyển trong Cài đặt):  
  * **Mặc định (2 nút):** Chưa nhớ (Again) và Đã nhớ (Good) để giảm tải quyết định cho người mới.  
  * **Nâng cao (4 nút):** Quên (Again) / Khó (Hard) / Tốt (Good) / Dễ (Easy). Dưới nút Khó bắt buộc hiển thị nhãn giải thích nhỏ: *"Nhớ đúng nhưng rất chật vật"* để tránh người dùng quên từ nhưng vẫn bấm Hard.

**2\. Quản trị Tải ôn & Cân bằng Lịch:**

* Thêm **Smart Fuzz** (phân bổ nhẹ ngày ôn trong biên độ an toàn sang các ngày ít thẻ đến hạn) và cài đặt **Easy Days** (cho phép chọn ngày trong tuần muốn giảm 50% lượng ôn, ví dụ Thứ 7/Chủ Nhật).  
* Thêm **Desired Retention** (thanh trượt từ 70% đến 95%, mặc định 90%; hiển thị cảnh báo đỏ nếu người dùng kéo trên 92% vì tải ôn sẽ tăng đột biến).  
* Xây dựng **Bộ Dự báo Tải ôn (Time-Budget Simulator)**: khi người dùng chọn số từ mới mỗi ngày, hiển thị ước tính số lượt ôn trung bình/ngày và số phút học/ngày sau 3 tháng.

**3\. Giao thức Giải cứu Backlog 1 chạm (Smart Backlog Triage):**

* Khi số thẻ quá hạn vượt ngưỡng (ví dụ \> 50 thẻ), tự động hiện một banner thân thiện đề xuất bật **"Chế độ Giải cứu Backlog"**.  
* Khi bật: tạm khóa nạp từ mới về 0, chia nhỏ lượng thẻ quá hạn theo hạn mức vừa sức mỗi ngày (VD: 60–80 thẻ/ngày), và sắp xếp hàng đợi theo thứ tự **Descending Retrievability** (ưu tiên ôn các thẻ còn xác suất nhớ cao \~80–90% trước để khóa thành công và đẩy ra xa, tránh sa lầy vào thẻ đã quên sạch).

**4\. Lập lịch Ôn thi theo Ngày hẹn (Exam Scheduler):**

* Cho phép gắn target\_exam\_date vào từng bộ thẻ (Deck) để hệ thống tự động điều chỉnh nhịp ôn tập trung trước ngày thi và hạ về chế độ duy trì sau khi thi xong.

Hãy đề xuất thay đổi schema, cài đặt logic tách biệt vào module src/lib/srs/ và viết unit test cơ bản cho các hàm lập lịch trước khi nối vào UI.

## **Prompt 2: Kiến trúc Thẻ Nguyên tử, Lộ trình Chủ động & Phòng khám Leech**

Hãy nâng cấp mô hình dữ liệu thẻ và màn hình luyện tập (Study Session) theo khoa học ngôn ngữ để khắc phục tình trạng học từ rời thụ động:

**1\. Tách biệt Hồ sơ Từ điển & Thẻ Ôn Nguyên tử:**

* **Lexical Entry (Hồ sơ từ):** lưu đầy đủ nghĩa cốt lõi, phiên âm IPA, loại từ, họ từ (word family), collocations phổ biến, nhãn ngữ vực/tần suất (CEFR/NGSL/AWL/Formal/Informal) và **mảng nhiều câu ví dụ** (tối thiểu 2–4 ngữ cảnh khác nhau).  
* **Atomic Review Card (Thẻ ôn):** mỗi thẻ chỉ kiểm tra **đúng 1 mục tiêu nhận thức** ở mặt trước để người học phản xạ nhanh; mặt sau mới có nút mở rộng (accordion/drawer) để xem chi tiết Hồ sơ Từ điển khi cần.

**2\. Lộ trình Thăng hạng 4 Bậc (Thụ động \-\> Chủ động):**

* Cho phép gán mục tiêu cho từng Deck: Nhận diện (Receptive) hoặc Sản sinh (Productive).  
* Với Deck Sản sinh, tự động nâng dần độ khó hiển thị của thẻ dựa trên độ ổn định (![][image2]) của FSRS:  
  * **Bậc 1:** Tiếp nhận có ngữ cảnh (hiện câu ví dụ \+ âm thanh \-\> nhớ nghĩa).  
  * **Bậc 2:** Điền khuyết **Cloze** (ẩn từ mục tiêu trong câu, hiện gợi ý nghĩa/chữ cái đầu).  
  * **Bậc 3:** Gõ chính tả / Sản sinh chủ động (chấp nhận sai sót nhỏ 1 ký tự theo khoảng cách Levenshtein nhưng vẫn highlight cảnh báo lỗi chính tả).  
  * **Bậc 4:** Đặt câu ngắn thực tế (chỉ kích hoạt ở các mốc quan trọng, không bắt buộc mọi lượt).

**3\. Xoay vòng Ngữ cảnh Động & Chống Nhiễu Ngữ nghĩa:**

* **Dynamic Context Rotation:** Khi ôn cùng một từ qua các lần khác nhau, tự động xoay vòng hiển thị các câu ví dụ khác nhau trong mảng ngữ cảnh (ưu tiên câu giàu manh mối ở lượt đầu, chuyển sang câu ít manh mối hơn khi thẻ đã ổn định) để chống việc học thuộc vẹt mặt câu.  
* **Smart Sibling Dispersion:** Tự động giãn cách các thẻ anh em sinh ra từ cùng 1 từ vựng sang những ngày khác nhau.  
* **Chống Nhiễu Từ mới:** Khi nạp thẻ mới trong ngày, tránh xếp các từ đồng nghĩa/trái nghĩa hoặc cùng tag trường nghĩa xuất hiện sát nhau; chỉ mở **Chế độ Phân biệt Xen kẽ (Contrast Drill)** khi các từ đó đã đạt ![][image4] ngày hoặc hay bị gõ nhầm lẫn nhau.

**4\. Theo dõi Độ trễ Phản xạ, Fluency Sprint & Phòng khám Leech:**

* Âm thầm đo thời gian từ lúc hiện mặt trước đến lúc người dùng lật thẻ (response\_latency\_ms, tự loại trừ nhiễu nếu \> 30 giây do người dùng rời màn hình).  
* Tạo chế độ **Fluency Sprint (90 giây)**: tự động lọc 100% các thẻ đã thuộc chắc (![][image5] ngày) nhưng tốc độ phản xạ còn chậm (\> 3,5 giây) để luyện phản xạ nhanh không có từ mới.  
* **Automated Leech Clinic:** Khi một thẻ bị bấm Again vượt ngưỡng (VD: \>= 5 lần), gắn cờ leech và đưa vào mục "Phòng khám thẻ khó" với 4 công cụ xử lý 1 chạm: (a) xem danh sách từ trong kho có mặt chữ/nghĩa gần giống dễ gây nhầm, (b) tách nhỏ thẻ, (c) đổi sang thẻ Cloze có ngữ cảnh rõ hơn, (d) thêm ghi chú mẹo nhớ cá nhân.

## **Prompt 3: Giao diện Hai Tầng (Progressive Disclosure), Card Table & Động lực Nhân văn**

Hãy tái cấu trúc UI/UX của trang web để vừa cực kỳ tối giản cho người mới, vừa đủ mạnh cho người dùng chuyên sâu, đồng thời thay thế cơ chế streak gây áp lực bằng hệ thống động lực bền vững:

**1\. Giao diện Tiết lộ Từng bước 2 Tầng (Progressive Disclosure):**

* **Tầng 1 (Mặc định \- Sạch sẽ, không rối mắt):** Màn hình chính chỉ tập trung vào 3 khối:  
  1. Nút CTA chính **"Bắt đầu phiên hôm nay"** hiển thị rõ số thẻ cần ôn và ước lượng số phút.  
  2. Thanh **"Thu nạp nhanh"** (nhập từ mới, dán đoạn văn bản hoặc mở nhanh kho từ lõi).  
  3. Bảng chỉ số năng lực thực chất (Điểm Nhất quán, số từ đang nắm vững, độ phủ vốn từ).  
* **Tầng 2 (Không gian Chuyên sâu \- Mở bằng 1 nút toggle có ghi nhớ trạng thái):**  
  * **Card Table (Quản lý thẻ dạng bảng giống RemNote/Notion):** Hỗ trợ lọc theo trạng thái (New, Learning, Review, Leech, Chậm phản xạ), lọc theo tag/độ ổn định ![][image2], tìm kiếm tức thì và chỉnh sửa/đổi tag/tạm ẩn hàng loạt (bulk actions).  
  * Bảng cấu hình FSRS nâng cao & phím tắt bàn phím toàn diện (Space lật thẻ, 1–4 chấm điểm, R phát lại âm thanh, E sửa nhanh thẻ).

**2\. Hệ thống Động lực Nhân văn (Thay thế Streak mất trắng về 0):**

* Thay chuỗi streak cứng nhắc bằng **Điểm Nhất quán (Consistency Score — 0% đến 100%)** tính theo cửa sổ trượt 30 ngày gần nhất, cho phép 1–2 ngày nghỉ linh hoạt mỗi tuần mà không xóa trắng thành tích.  
* Triển khai **Sàn Tối thiểu Ngày Bận rộn (No-Zero-Days Micro-Floor):** cho phép người dùng hoàn thành mục tiêu tối thiểu của ngày chỉ với 5–10 thẻ (hoặc 3 phút) khi bận, đồng thời áp dụng cơ chế nhắc nhẹ **"Quy tắc không bỏ quá 2 ngày liên tiếp"**.  
* Không dùng bảng xếp hạng so sánh hơn thua hay thông báo gây cảm giác tội lỗi; tập trung hiển thị biểu đồ tiến bộ cá nhân (số từ đã chuyển sang phản xạ dưới 2 giây, tiến độ hoàn thành bộ từ chuẩn như Oxford 3000 / IELTS / HSK).  
* Tùy chọn nhắc nhở ôn tập ngắn 5 phút trước giờ ngủ để tối ưu củng cố trí nhớ.

## **Prompt 4: Kiến trúc Local-First (Ngoại tuyến), Audio-First & Chủ quyền Dữ liệu**

Hãy nâng cấp hạ tầng dữ liệu phía client và trải nghiệm âm thanh cho trang web theo hướng hoạt động mượt mà ngay cả khi mất mạng:

**1\. Kiến trúc Local-First & PWA:**

* Lưu trữ toàn bộ dữ liệu bộ thẻ, hồ sơ từ và lịch sử ôn tập ngay trên trình duyệt bằng **IndexedDB** (dùng Dexie.js hoặc SQLite-WASM) làm nguồn dữ liệu chính để mọi thao tác lật thẻ, tìm kiếm và tính lịch FSRS phản hồi tức thì (\< 50ms) và hoạt động 100% khi offline.  
* Cấu hình PWA (Service Worker) để cài đặt như app trên điện thoại/desktop.  
* Thiết kế lớp đồng bộ nền (background sync) đẩy review\_logs (append-only) và cập nhật thẻ lên server khi có mạng lại; các tính năng cần cloud (như AI Roleplay) tự động hiện trạng thái "Cần kết nối mạng" một cách êm ái thay vì văng lỗi.

**2\. Trải nghiệm Audio-First & Chế độ Rảnh tay (Hands-Free):**

* Thêm chế độ ôn **Audio-First**: mặt trước tự động phát âm thanh câu/từ trước, ẩn chữ viết và chỉ hiện chữ khi người dùng bấm gợi ý hoặc lật thẻ. Hỗ trợ nút chỉnh tốc độ phát 0.75x / 1.0x / 1.25x.  
* Xây dựng **Audio Cache Layer**: ưu tiên phát file audio đã lưu cục bộ (Cache API / IndexedDB), dự phòng bằng Web Speech API trên trình duyệt khi offline, và chỉ gọi Cloud TTS một lần theo mã băm (hash) của câu rồi lưu cache dùng lại cho tất cả người dùng.  
* Thêm **Chế độ Rảnh tay (Commute Mode)**: tự động phát câu hỏi \-\> đếm ngược khoảng dừng tùy chỉnh (VD: 4 giây) để người học nói to đáp án \-\> tự động phát đáp án \-\> chuyển thẻ tiếp theo (có hỗ trợ nút điều khiển media trên màn hình khóa/tai nghe qua Media Session API).

**3\. Chủ quyền Dữ liệu (Import / Export Toàn vẹn):**

* Xây dựng công cụ **Export** toàn bộ kho thẻ kèm đầy đủ lịch sử FSRS ra JSON, CSV và Markdown.  
* Xây dựng công cụ **Import** hỗ trợ CSV/JSON và lộ trình phân tích tệp .apkg của Anki (giải nén file ZIP \+ đọc SQLite trong trình duyệt bằng sql.js để nhập thẻ, thẻ Cloze, âm thanh và bảo toàn lịch sử ôn tập nếu có).

## **Prompt 5: Thu nạp Ngữ cảnh 1 Chạm & Tích hợp AI Tiết kiệm Chi phí**

Hãy bổ sung luồng thu nạp từ vựng từ văn bản thực tế và 2 tính năng AI tạo đầu ra có kiểm soát chi phí API nghiêm ngặt:

**1\. Trình Đọc & Thu nạp Ngữ cảnh Tích hợp (Lite Reading & 1T / i+1 Highlighter):**

* Tạo trang **"Đọc & Đào câu"** cho phép người dùng dán bài báo, phụ đề (.srt/.vtt) hoặc văn bản bất kỳ.  
* Tự động đối chiếu từng từ trong bài với kho từ đã biết trong IndexedDB của người dùng (đưa về dạng nguyên thể/lemma):  
  * Tính và hiển thị **% Độ phủ từ vựng** của bài viết (báo hiệu vùng tối ưu 95–98%).  
  * Tự động đánh dấu (highlight) các câu **chỉ chứa đúng 1 từ mới (1T / i+1)** để người dùng ưu tiên lưu.  
  * Bấm vào bất kỳ từ lạ nào sẽ mở popup nghĩa theo ngữ cảnh và nút **\[+ Lưu thẻ 1 chạm\]** tự động mang theo câu gốc vào kho thẻ.

**2\. Hai Tính năng AI Đầu ra Có kỷ luật Chi phí:**

* **Nhiệm vụ Đặt câu 30 giây:** Kích hoạt khi từ sản sinh vượt mốc ôn đầu tiên hoặc trong Phòng khám Leech. Người dùng gõ 1 câu dùng từ mục tiêu \-\> gọi LLM chi phí thấp (như Gemini Flash-Lite / Haiku) kiểm tra tính tự nhiên của collocation, ngữ pháp và sắc thái.  
* **Hội thoại Nhập vai 5 lượt (Structured Roleplay):** Cuối phiên ôn, tự động rút **3–5 từ sản sinh vừa ôn xong** để tạo một tình huống giao tiếp cụ thể (VD: thảo luận công việc, đặt phòng, tranh luận chủ đề IELTS). Hiển thị thanh checklist 3–5 từ mục tiêu; khi người dùng sử dụng đúng từ nào trong đoạn chat, hệ thống tự gạch dấu hoàn thành và góp ý sửa ngắn gọn.

**3\. Ràng buộc Kỹ thuật Tối ưu Chi phí AI (Bắt buộc):**

* Mọi lệnh gọi LLM phải đi qua backend API route (không lộ API key ở frontend), áp dụng **Prompt Caching** cho phần system prompt sư phạm cố định.  
* Ép đầu ra của LLM theo định dạng **Strict JSON** ngắn gọn (tối đa 120–150 token/phản hồi gồm: is\_natural, corrected\_sentence, brief\_explanation\_vi, collocation\_tip) để giảm tối đa chi phí output token và giữ tốc độ phản hồi nhanh.  
* Áp dụng bộ nhớ đệm dùng chung (**Shared Context Pool**) trên database cho câu ví dụ theo cấp độ CEFR để không gọi LLM sinh lại câu ví dụ cho những từ phổ thông đã tồn tại.  
* Tuyệt đối **không tự động sinh ảnh AI cho từ trừu tượng**; chỉ cho phép gắn ảnh minh họa (hoặc chọn ảnh thực tế) cho danh từ/hành động cụ thể dưới dạng tùy chọn.

## **Prompt 6 (Tùy chọn): Mô-đun Thích ứng theo Đặc thù Ngôn ngữ**

Hãy thiết kế kiến trúc **Language Plugin** để các công cụ chuyên biệt chỉ tự động kích hoạt khi Deck thuộc ngôn ngữ tương ứng (giữ giao diện sạch sẽ cho các ngôn ngữ khác):

* **Nếu Deck là Tiếng Anh (IELTS/TOEIC/Giao tiếp):** Tự động gắn nhãn tần suất (NGSL / Oxford 3000 / AWL), hỗ trợ dạng thẻ **Nâng cấp Paraphrase** (từ phổ thông \-\> từ học thuật chuẩn sắc thái) và thẻ biến thể Họ từ (Word Family).  
* **Nếu Deck là Tiếng Trung (HSK 3.0):** Hỗ trợ công tắc Giản thể/Phồn thể, bật/tắt Pinyin, **tô màu 4 thanh điệu** kèm hiển thị quy tắc biến điệu (tone sandhi), tích hợp khung tập viết thứ tự nét bằng thư viện mở hanzi-writer và mục phân rã bộ phận chữ (ý phù / thanh phù) trong Hồ sơ Từ.  
* **Nếu Deck là Tiếng Nhật (JLPT):** Tích hợp **Ẩn Furigana Tăng tiến** (tự động ẩn phiên âm trên các chữ Kanji có độ ổn định ![][image2] cao trong FSRS) và hiển thị biểu đồ cao độ (**Pitch Accent**) kèm trợ từ が.  
* **Nếu Deck là Tiếng Đức / Pháp / Tây Ban Nha:** Tự động **tô màu Giống danh từ** nhất quán (VD: der xanh dương, die đỏ, das xanh lá) kèm dạng số nhiều, và tự gom động từ đã lưu vào bài luyện chia động từ nhanh.

## **Kinh nghiệm thực chiến khi dùng bộ prompt này**

1. **Chia nhỏ từng PR / lần chạy:** Đừng gộp Prompt 1 và Prompt 2 cùng lúc. Hãy làm xong Prompt 1, kiểm tra kỹ logic tính ngày ôn trên trình duyệt, commit code sạch sẽ rồi mới sang Prompt 2\.  
2. **Yêu cầu AI hỏi lại nếu thiếu thông tin:** Cuối mỗi prompt bạn có thể thêm câu: *"Nếu có điểm nào chưa khớp với schema database hoặc design system hiện tại của tôi, hãy hỏi trước khi sửa code."*  
3. **Kiểm tra dữ liệu mẫu trước khi nối AI thật:** Với Prompt 5, hãy bảo AI tạo sẵn chế độ mock response trước để bạn test mượt giao diện Hội thoại 5 lượt và Chấm câu 30 giây rồi mới gắn API key thật vào backend.

[image1]: <data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABIAAAAWCAYAAADNX8xBAAABPUlEQVR4Xu2SvUoDURSEYyEIKghh2WLZf3Abu30FQRsLwcJHSJHWQiztlCBRsLWxE+wsLATtFMFGEPQVbAI+gH6z3CybE38rmwwMuzkzd845N9tqTfAnRFG0HMdxj+clvOP9OkmSPs89xy2Y2nNjyPM8JGAN8xF8J2RTv4ekdgsHcKcsy2l7fgwYdxVk677vz1I/hm806Vh9BBgSjA/w0WpCURTzaOcK01VYvQY5qzLBC6sJnufNoZ251b+eCnFbJq1nNSEIgjbalfN0rV6h2Y2xN6wuZFm2qLXdRCtWr9Bci/cFq4MpGhy4aU7xzFhDhZ/WStMUKb53zdatXuE3a6F1nX7y3TT13657sLqA9kTIjT5cq9XAtK9u5PWHNXUNw3CJ+iF8ZTW/eWYEzviskM9I2IsumJDCnp3gn/ABbTxhnqE5vLsAAAAASUVORK5CYII=>

[image2]: <data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAA4AAAAWCAYAAADwza0nAAABOUlEQVR4Xt2Sv0rDUBTGb2iHgohjQPM/YGaHunRRFwUVHBwcOgm+QZ/AbsVFXKSbLyAuBTcRHAQnh+qim+DQsQ+gv3O5KempCq794CPp9yc5PTfGzAfSNPWzLFuqSJ7jzwiCYCWKoss4jp/gED7wuwX3sOs6b0FoDT7DUyd53G86bTQVLhGG4TLmnStNjYTWgR9VzaIoikWMaxlPHqD9JEm28fpat4vAeIRjQkdGvZElrZJZr2oWhBvwiuKXlFnELdcUq6azM6C4Q/jTlUu+oh+Yv45BweOtJxTf3APOdMBCRtWagMKxFPHPtWchW9OawG1T3tjVnj2K34qMe0hpBLe0J+Pswhe9brQLivd5nodVfQIZg0Cb6zscwJ78J7Qbzi/S+RI1vpSm3Pi+v0BhQ8aD++YfRzCP+AYgVEZ2/CyJpgAAAABJRU5ErkJggg==>

[image3]: <data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAVCAYAAABPPm7SAAABOUlEQVR4XmNgGAUoQElJSU1eXr5LTk5uJxCfBNFAfi9IDIqjZWRkhND1YQCgRheg4uNALIksDuQrAvFZIP6MLI4BFBQUKoGKZgGZLMji6urqvEDxdUD8H1kcBUhJSXEBXbACqCgHXQ5osAJQ/BxeA2CKgJQFuhzQ4FCQ84H4AbocHECd/19aWlpGUVFRHKjJGsgPBOK7QPYMYCBKo+uBA1FRUR6gwtUgA+QRIQ+KhRNAg8OBShjR9aAAaDReBuI7yOIqKip8QLHnQEM8kMUxAFBRD8h2oFP7kcWBGjlA4kB6IrI4CgBKCgAVbYUaEIImBwpYkHg+sjgKAKoxADkdiG/KysrqoMnZgwyQR0Qti7i4ODeyGpDzs6CK9qCHNLoBQFoTGC6iyGoIAlAAA73gC8JAAxTR5UcyAACTj00+MMS6iQAAAABJRU5ErkJggg==>

[image4]: <data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADQAAAAVCAYAAAAJiM14AAACWElEQVR4Xu2WzUsVYRSHZ5gCqWyhXS/cr5n7kTfQRXJxcyWCFnbDAgUTd4LQSsFFSxctxEWQFLUNQhAJwiLKhQtxFS3CpGVRmwj6A/wD7DnMWC/HMd+5JbiYB37MzDnnPfOe92vGcVJSTgxerVbLVKvVnkajcVoMcs3lcmd04IknCIIO9MX3/U/oQ6lU+p7P57u5f4BGdPxxwvuavH9c263IZDLnSLCK1rRPCkMv6/V6p/YdIy7vfIL24kShz1lF53Wj3xA0hnbjRoQZW8a3oO0mxWIxx0wWtL1djAG+S59uoaFyuZwVcb9RqVRKuo2JS9BDqZzOX9dOfM+wt7TdhIL6af8KveHR0/6kSMdlIGW5m3YZOPpz07QdQDa7TGFU0CPtl2KIuaDtMbh0pE6ed+SbkP2oA2yRGSDPtJlDDiae73PrGqHxkKCXBB/312ikXfRUx9oie472M2iJQn3tTwKFXJKBYoYGte9QovV5TxW1J+tZxybBD/fne7RK/j7tt+CUH56yK23NerQhr6G3UVEDOqYNPEb3iuSUqzzrgMOgiMu0+8pgzGlfLATPapsQFfZCEmpfQjzy3ECb5Hrt2OwBA9qto29WAytTiCa1XZA/BZJs/fW8P4JsNnuWHNvocaFQuKj9NtD2s8yQ1cASFBC86MSMGlN8G98PbbeBznfRdh7tyL32J8EPl711QVcJ/sl11PlTlMtzKwh/gWaMcCuib9o21zsyQ9qflCQFefIFlhs542k04IcnUnP/p9QWXjZFuxXyNbTvX+H0HY6KObCKUlJS/h+/AFVuiqdrjMl+AAAAAElFTkSuQmCC>

[image5]: <data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAD4AAAAWCAYAAACYPi8fAAACyElEQVR4Xu2Wy2sTURTGJ0RBfCAqIZjX5IEGBEEJihuxulChLhRcuHAlCEWK/g8GpGQj0o1IEFxYEEEFHyulCIpKEalSu6kbKbjIRugfEH8fmbHTQ14z1ix0PvhI5pxzz+veuWccJ0aM/xvFYnFTqVRKl8vl7Z4oUa1Wt+k3aPdPIZfLZQuFwnfXdefgAnzD8xl+p1FvsPajgDYgn89XtCFWZ5AgzxK/SavoCxYdhPPpdHqLJ5Kj47BF0Ik1xiMADd8BbxP7Mzn8gD9hPZBfEMr1Lnyn02qVPUFHMyyahdetDtkywY9Y+d9EKpXaStz7FH6Vx6SaQA4PkLVho1arbZQd8n08v/QaswLfD1243l8WPIJzaoDVI7/jDDjmJFDD7hlsErhq9WGBn0mvyCUKPiBZIE/J613WLIUqXIZaAFcIcqGL/rCV9UCSxh3Fzws1wvmDy5A8xtzOLs76m+GdgocqHP0tuyZ04bo04D2vkyp+wo1ySaxC79uMGkASJ52IfjKZzGb/SAvZbHYXPl95eU4GbYXQhQsUe9rtdFhOfS4iP2tthwUTYg8+mvBtsICowM8J2IIf3c7GWH34woNgfHBSC5c9R22rjwIlg88b+Psk31Y/CKxreGN23Op8hC5cR93KBJxcWq/CBU7ATmJN4XPR6gZAr84Ca49ZRRBRCj9lZYLk61W4dht+0G73mMM9oQ8omrbffyan3d7luQahCteI6FU4zs/jqGXlYUASLn5u4udclPdcE4W1j4My5QWvBWVCqMIxHIdfgyNLO4JsGuevK5VKPmg/BBLaDdY/1WhzIt7oiqv4OnFd2O2DSq/DMpz3Tkf/UYphnQAX+f0Gn8OGFiN7okvO2vfB7xkOZ5xBgQfAXf2A6cYv5LZXdtpdt/MNYm3amvvWrw8le0h/tMt0cUzHyCs4VOIEugKbGmFWFyNGjBijxC8pGNAXMLIq5wAAAABJRU5ErkJggg==>