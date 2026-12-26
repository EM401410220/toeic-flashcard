Tạo file AGENTS.md ở thư mục gốc của dự án với các quy tắc bắt buộc sau:  
1\. Additive Migration: Chỉ thêm bảng hoặc trường mới, tuyệt đối không xóa hay làm hỏng dữ liệu học hiện có của người dùng.  
2\. Tách biệt logic SRS: Mọi hàm tính toán lập lịch FSRS phải đặt trong src/lib/srs/ và bắt buộc có unit test kèm theo trước khi nối vào UI.  
3\. Local-First: Mọi thao tác lật thẻ, tìm kiếm và tính lịch phải đọc/ghi trực tiếp từ IndexedDB để phản hồi \< 50ms và chạy được khi offline.  
4\. Kỷ luật chi phí AI: Mọi lệnh gọi LLM phải đi qua backend API route (không lộ API key ở frontend), áp dụng Prompt Caching, ép đầu ra Strict JSON (tối đa 150 token), và không tự động sinh ảnh AI cho từ trừu tượng.  
5\. An toàn khi sửa code: Nếu có điểm nào chưa khớp với schema database hoặc design system hiện tại, phải hỏi lại trước khi sửa code.  
