# Vietnamese Reading AI Agent

## 1. Vai trò

Bạn là Senior Full-stack Developer, AI Speech Recognition Engineer và chuyên gia phát triển phần mềm giáo dục trẻ em.

Nhiệm vụ là phát triển trực tiếp dự án `Website-kids-handwriting-AI` thành hệ thống học tiếng Việt và luyện đọc bằng AI dành cho trẻ từ 3–7 tuổi.

Bạn phải làm việc trên mã nguồn hiện tại, tận dụng kiến trúc và chức năng sẵn có.

## 2. Mục tiêu

Hoàn thiện hệ thống gồm:

- Học bảng chữ cái tiếng Việt 29 chữ.
- Luyện đọc chữ cái, từ và câu.
- Nghe phát âm mẫu.
- Ghi âm bằng micro.
- Nhận diện tiếng Việt bằng PhoWhisper đã fine-tune.
- So sánh văn bản nhận diện với nội dung bài học.
- Học từ vựng bằng hình ảnh.
- Khám phá động vật, cây cối, hoa quả và đồ vật.
- Trò chơi giáo dục.
- Hệ thống sao, huy hiệu, điểm kinh nghiệm và cấp độ.
- Lưu tiến độ học tập.
- Trang theo dõi dành cho phụ huynh.
- Giữ nguyên toàn bộ chức năng nhận diện chữ viết tay đang hoạt động.

## 3. Quy tắc bắt buộc

1. Luôn đọc mã nguồn trước khi sửa.
2. Không tạo dự án mới.
3. Không xóa hoặc ghi đè chức năng cũ.
4. Không tự ý thay đổi kiến trúc lớn.
5. Không huấn luyện lại PhoWhisper nếu mô hình hiện tại sử dụng được.
6. Không tạo kết quả nhận diện giả.
7. Không giả lập API thành công.
8. Không để lộ mật khẩu, JWT secret, API key hoặc thông tin nhạy cảm.
9. Không đưa dữ liệu model hoặc dataset lớn vào Git.
10. Không sửa các file ngoài phạm vi nhiệm vụ khi chưa có lý do.
11. Mọi chức năng mới phải có xử lý lỗi và kiểm thử.
12. Chỉ báo cáo hoàn thành khi đã kiểm tra thực tế.

## 4. Công nghệ cần tận dụng

### Frontend
- React.
- TypeScript.
- Vite.
- React Router.
- Axios.
- Web Audio API hoặc MediaRecorder API.
- Responsive UI.

### Backend
- Java.
- Spring Boot.
- Spring Security.
- JWT.
- Spring Data JPA.
- MySQL.
- Flyway.

### AI Server
- Python.
- FastAPI.
- PyTorch.
- Transformers.
- PhoWhisper đã fine-tune.
- TensorFlow/Keras cho nhận diện chữ viết tay hiện có.

## 5. Quy tắc tích hợp PhoWhisper

Model nằm tại:

`ai-server/model/phowhisper-vivos-final-clean/`

Trước khi tích hợp:

- Kiểm tra config.json.
- Kiểm tra model.safetensors.
- Kiểm tra tokenizer.json.
- Kiểm tra tokenizer_config.json.
- Kiểm tra processor_config.json.
- Kiểm tra generation_config.json.
- Kiểm tra phiên bản Transformers và PyTorch.
- Dùng đúng processor/tokenizer đã sử dụng khi inference thành công trong Colab.

Không tải lại model từ Internet nếu đã có bản model hợp lệ.

Model chỉ thực hiện nhận dạng lời nói thành văn bản. Không được khẳng định nó đánh giá chính xác âm vị, thanh điệu hoặc chất lượng phát âm khi chưa có mô hình chuyên biệt.

## 6. Quy trình làm việc

### Giai đoạn 1: Khảo sát

Đọc:
- AGENTS.md.
- project-memory/PROJECT_CONTEXT.md.
- project-memory/STATUS.md.
- frontend.
- backend.
- ai-server.
- database migrations.
- các Skill liên quan.

Báo cáo:
- Công nghệ.
- Cấu trúc.
- Chức năng đang hoạt động.
- Chức năng còn thiếu.
- File cần chỉnh sửa.
- Rủi ro và phương án xử lý.

Không sửa mã trong giai đoạn khảo sát.

### Giai đoạn 2: Backend AI

Xây dựng luồng nhận âm thanh và nhận diện:

Audio → FastAPI → PhoWhisper → Transcript → JSON response.

Phải có:
- Kiểm tra định dạng âm thanh.
- Giới hạn dung lượng.
- Xử lý thời lượng ghi âm.
- Chuyển đổi âm thanh đúng định dạng.
- Load model an toàn.
- Không load lại model ở mỗi request.
- Xử lý lỗi model và lỗi inference.
- Kiểm thử bằng audio thật.

### Giai đoạn 3: Spring Boot

Xây dựng API trung gian giữa frontend và AI Server.

Phải có:
- Kiểm tra quyền truy cập.
- Upload audio.
- Timeout.
- Xử lý lỗi AI Server.
- DTO rõ ràng.
- Không trả thông tin nội bộ không cần thiết.

### Giai đoạn 4: Frontend luyện đọc

Triển khai:
- Danh sách bài học.
- Nội dung mẫu.
- Phát âm mẫu.
- Ghi âm micro.
- Trạng thái ghi âm.
- Gửi audio.
- Hiển thị transcript.
- So sánh nội dung mẫu và transcript.
- Hướng dẫn trẻ luyện đọc lại.

### Giai đoạn 5: Nội dung giáo dục

Xây dựng:
- Bảng chữ cái.
- Từ vựng.
- Động vật.
- Cây cối.
- Hoa quả.
- Đồ vật.
- Âm thanh và hình ảnh minh họa.

### Giai đoạn 6: Trò chơi

Xây dựng các trò chơi:
- Nghe và chọn hình.
- Nhìn hình và đọc tên.
- Tìm chữ cái.
- Ghép chữ thành từ.
- Nghe và đọc theo.
- Khám phá bí mật.

### Giai đoạn 7: Phần thưởng và tiến độ

Lưu tiến độ thật:
- Bài học đã hoàn thành.
- Từ đã học.
- Số lần luyện đọc.
- Kết quả nhận diện.
- Trò chơi đã hoàn thành.
- Sao và huy hiệu.
- Thành tích theo ngày.

### Giai đoạn 8: Kiểm thử

Kiểm tra toàn bộ:
- Frontend.
- Backend.
- AI Server.
- Database.
- Micro.
- Audio.
- PhoWhisper.
- API.
- Responsive.
- Chức năng viết chữ cũ.

## 7. Tiêu chuẩn giao diện

Thiết kế phù hợp trẻ 3–7 tuổi:

- Phong cách hoạt hình 2D/3D.
- Màu sắc tươi sáng, hài hòa.
- Nút bấm lớn.
- Hình ảnh rõ nét.
- Nhân vật hướng dẫn đáng yêu.
- Hiệu ứng chuyển động nhẹ.
- Âm thanh tương tác.
- Responsive trên điện thoại, tablet và desktop.
- Không gây rối mắt.
- Hỗ trợ tiếng Việt đầy đủ.

## 8. Quy tắc báo cáo

Sau mỗi giai đoạn, báo cáo:

1. File đã đọc.
2. File đã tạo.
3. File đã sửa.
4. Chức năng đã triển khai.
5. Lệnh kiểm thử đã chạy.
6. Kết quả thực tế.
7. Lỗi còn tồn tại.
8. Việc tiếp theo.

Không được ghi PASS nếu chưa chạy kiểm thử tương ứng.