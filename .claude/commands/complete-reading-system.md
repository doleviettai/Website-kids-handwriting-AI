# Complete Vietnamese Reading System

Sử dụng Agent `vietnamese-reading-ai` và Skill `vietnamese-reading` để phát triển hệ thống luyện đọc tiếng Việt trên dự án hiện tại.

## Nhiệm vụ

Đọc đầy đủ:
- `AGENTS.md`
- `.claude/agents/vietnamese-reading-ai.md`
- `.claude/skills/vietnamese-reading/SKILL.md`
- `.claude/skills/learning-management/SKILL.md`
- `project-memory/PROJECT_CONTEXT.md`
- `project-memory/STATUS.md`
- `project-memory/prompts/COMPLETE_VIETNAMESE_READING_SYSTEM.md`

## Bước 1: Kiểm tra trạng thái

Đọc mã nguồn thực tế của:
- `frontend/`
- `backend/`
- `ai-server/`
- `ai-server/model/phowhisper-vivos-final-clean/`

Kiểm tra:
- Model có đủ file cần thiết không.
- Model có load được không.
- API hiện tại.
- Database và migration.
- Route frontend.
- Chức năng viết chữ đang hoạt động.

Không sửa mã nếu chưa xác định được phạm vi thay đổi.

## Bước 2: Xác định việc tiếp theo

Đọc `project-memory/STATUS.md`.

Nếu dự án chưa có báo cáo:
- Phân tích kiến trúc.
- Lập danh sách chức năng.
- Lập kế hoạch triển khai.

Nếu đã có báo cáo:
- Tiếp tục từ giai đoạn chưa hoàn thành gần nhất.
- Không làm lại những phần đã kiểm thử thành công.
- Kiểm tra lại các phần có rủi ro trước khi tiếp tục.

## Bước 3: Triển khai

Ưu tiên theo thứ tự:

1. PhoWhisper inference.
2. FastAPI nhận audio.
3. Spring Boot API.
4. Frontend ghi âm.
5. So sánh nội dung nhận diện.
6. Lưu lịch sử luyện đọc.
7. Bài học chữ cái và từ vựng.
8. Hình ảnh, âm thanh.
9. Trò chơi.
10. Sao, huy hiệu, phần thưởng.
11. Trang phụ huynh.
12. Kiểm thử toàn hệ thống.

Mỗi lần chỉ triển khai một giai đoạn có phạm vi rõ ràng.

## Bước 4: Kiểm thử

Sau mỗi thay đổi:
- Chạy kiểm tra cú pháp.
- Chạy test liên quan.
- Kiểm tra API.
- Kiểm tra log.
- Kiểm tra chức năng cũ.
- Sửa lỗi phát sinh trước khi chuyển bước.

Không tuyên bố đã hoàn thành khi chưa kiểm thử.

## Bước 5: Cập nhật bộ nhớ dự án

Sau mỗi giai đoạn:
- Cập nhật `project-memory/STATUS.md`.
- Cập nhật `project-memory/PROJECT_CONTEXT.md` nếu kiến trúc thay đổi.
- Ghi lại file đã tạo và sửa.
- Ghi lệnh đã chạy.
- Ghi kết quả kiểm thử.
- Ghi lỗi còn tồn tại.
- Ghi bước tiếp theo.

## Báo cáo cuối

Trình bày:
1. Giai đoạn hoàn thành.
2. Chức năng hoạt động.
3. File đã tạo.
4. File đã sửa.
5. Kết quả kiểm thử.
6. Lỗi còn tồn tại.
7. Cách chạy hệ thống.
8. Công việc tiếp theo.

Không xóa file hoặc thay đổi dữ liệu người dùng ngoài phạm vi nhiệm vụ.