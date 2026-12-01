# PROMPT: HOÀN THIỆN HỆ THỐNG HỌC TIẾNG VIỆT VÀ LUYỆN ĐỌC AI CHO TRẺ 3–7 TUỔI

## 1. Mục tiêu dự án

Phát triển trực tiếp dự án `Website-kids-handwriting-AI` thành nền tảng giáo dục tiếng Việt dành cho trẻ 3–7 tuổi.

Hệ thống kết hợp:
- Học chữ cái.
- Học từ vựng.
- Luyện đọc.
- Nhận diện giọng nói.
- Hình ảnh minh họa.
- Âm thanh phát âm.
- Trò chơi.
- Phần thưởng.
- Quản lý tiến độ.
- Chức năng nhận diện chữ viết tay hiện có.

## 2. Nguyên tắc phát triển

- Giữ nguyên kiến trúc hiện tại nếu không có lý do kỹ thuật bắt buộc.
- Không tạo dự án mới.
- Không xóa chức năng viết chữ.
- Tái sử dụng PhoWhisper đã fine-tune.
- Không huấn luyện lại model nếu không cần thiết.
- Không tạo dữ liệu giả.
- Không làm giao diện trình diễn thay cho nghiệp vụ thực tế.
- Không để lộ thông tin nhạy cảm.
- Kiểm thử trước khi xác nhận hoàn thành.

## 3. Công nghệ

Tận dụng các công nghệ hiện có trong dự án:
- React, TypeScript, Vite.
- Java, Spring Boot.
- MySQL, JPA, Flyway.
- Python, FastAPI.
- TensorFlow/Keras cho nhận diện chữ viết tay.
- PyTorch, Transformers và PhoWhisper cho nhận diện giọng nói.

Không tự ý thay thế công nghệ đang hoạt động.

## 4. Mô hình AI

Model inference:

`ai-server/model/phowhisper-vivos-final-clean/`

Dùng model thật và processor/tokenizer tương ứng.

Không đưa dataset huấn luyện, checkpoint trung gian hoặc file optimizer vào thư mục model inference nếu không cần thiết.

Không commit model nặng vào Git.

## 5. Chức năng

### 5.1. Trang chủ

Có các khu vực:
- Bé học chữ cái.
- Bé luyện phát âm.
- Thế giới động vật.
- Thế giới cây cối.
- Thế giới hoa quả.
- Thế giới đồ vật.
- Trò chơi.
- Thành tích.

### 5.2. Bảng chữ cái

Có đủ 29 chữ cái:
- Chữ hoa.
- Chữ thường.
- Hình minh họa.
- Âm thanh mẫu.
- Ghi âm.
- Kết quả nhận diện.

### 5.3. Luyện đọc AI

Luồng bắt buộc:

Chọn bài học → Nghe mẫu → Ghi âm → Gửi backend → PhoWhisper nhận diện → So sánh với nội dung mẫu → Hiển thị kết quả → Lưu tiến độ.

### 5.4. Thế giới từ vựng

Các nhóm:
- Động vật.
- Cây cối.
- Hoa.
- Hoa quả.
- Đồ vật.
- Thiên nhiên.

Mỗi từ có hình ảnh, tên tiếng Việt, phát âm mẫu và chức năng luyện đọc.

### 5.5. Trò chơi

- Nghe và chọn hình.
- Nhìn hình và đọc tên.
- Tìm chữ cái.
- Ghép chữ thành từ.
- Nghe và đọc theo.
- Khám phá bí mật.

### 5.6. Phần thưởng

- Sao.
- Huy hiệu.
- Điểm kinh nghiệm.
- Cấp độ.
- Bộ sưu tập.
- Thành tích theo ngày.

Phần thưởng phải dựa trên hoạt động học tập thực tế, không chỉ dựa trên kết quả ASR.

### 5.7. Quản lý tiến độ

Lưu:
- Bài học đã hoàn thành.
- Từ đã học.
- Số lần luyện đọc.
- Kết quả nhận diện.
- Trò chơi đã hoàn thành.
- Sao và huy hiệu.

## 6. Tiêu chuẩn UI/UX

Thiết kế thân thiện với trẻ:
- Phong cách hoạt hình 2D/3D.
- Hình ảnh minh họa chất lượng cao.
- Màu sắc tươi sáng, hài hòa.
- Nút lớn.
- Nhân vật hướng dẫn.
- Animation nhẹ.
- Âm thanh tương tác.
- Responsive.
- Nội dung tiếng Việt đúng chính tả.
- Không lạm dụng hiệu ứng.

## 7. Tiêu chuẩn kỹ thuật

Mọi chức năng phải:
- Có xử lý thật.
- Có loading.
- Có trạng thái thành công.
- Có trạng thái lỗi.
- Có kiểm tra dữ liệu đầu vào.
- Có xử lý timeout và lỗi mạng.
- Có kiểm thử.
- Không ảnh hưởng chức năng hiện có.

## 8. Lộ trình

1. Phân tích kiến trúc.
2. Kiểm tra model PhoWhisper.
3. Xây dựng API nhận diện.
4. Tích hợp Spring Boot.
5. Xây dựng giao diện luyện đọc.
6. So sánh kết quả.
7. Lưu tiến độ.
8. Phát triển học chữ và từ vựng.
9. Phát triển trò chơi.
10. Phát triển phần thưởng.
11. Hoàn thiện trang phụ huynh.
12. Kiểm thử toàn hệ thống.

## 9. Yêu cầu báo cáo

Sau từng giai đoạn, phải báo cáo:
- Những gì đã hoàn thành.
- Những file đã sửa.
- Những file đã tạo.
- Kết quả kiểm thử.
- Những gì chưa hoàn thành.
- Công việc tiếp theo.

Không được tự nhận đã hoàn thiện nếu chưa chạy thử.

## 10. Mục tiêu cuối

Hoàn thiện một hệ thống học tiếng Việt có thể sử dụng thực tế trên dự án hiện tại, trong đó trẻ có thể nhìn hình, nghe phát âm, tự đọc bằng micro, nhận kết quả từ PhoWhisper, học từ vựng và tham gia trò chơi giáo dục.

Đồng thời phải bảo toàn toàn bộ chức năng nhận diện chữ viết tay đang hoạt động.