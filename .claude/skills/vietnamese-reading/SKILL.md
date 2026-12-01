# Vietnamese Reading System Development Skill

## 1. Mục đích

Skill hướng dẫn phát triển hệ thống học tiếng Việt và luyện đọc bằng AI trên dự án hiện tại `Website-kids-handwriting-AI`.

Skill này áp dụng cho toàn bộ quy trình: phân tích, thiết kế, phát triển, tích hợp AI, kiểm thử và hoàn thiện.

## 2. Nguyên tắc

- Tận dụng mã nguồn hiện tại.
- Không tạo dự án mới.
- Không phá vỡ chức năng viết chữ.
- Không train lại PhoWhisper khi không cần thiết.
- Không tạo dữ liệu nhận diện giả.
- Không bỏ qua kiểm thử.
- Không sửa kiến trúc lớn khi chưa có căn cứ.
- Ưu tiên hoàn thành luồng nghiệp vụ đầu cuối.

## 3. Kiến trúc mục tiêu

### Frontend

Phụ trách:
- Giao diện học tập.
- Hiển thị bài học.
- Phát âm mẫu.
- Ghi âm.
- Gửi âm thanh.
- Hiển thị kết quả.
- Trò chơi.
- Tiến độ và phần thưởng.

### Spring Boot Backend

Phụ trách:
- Xác thực.
- Quản lý bài học.
- Quản lý từ vựng.
- Chuyển tiếp yêu cầu nhận diện.
- Lưu kết quả học tập.
- Quản lý phần thưởng.
- API cho phụ huynh.

### FastAPI AI Server

Phụ trách:
- Nhận audio.
- Tiền xử lý audio.
- Gọi PhoWhisper.
- Trả transcript.
- Giữ nguyên API nhận diện chữ viết tay.

### Database

Lưu:
- Bài học.
- Nội dung từ vựng.
- Lịch sử luyện đọc.
- Kết quả nhận diện.
- Tiến độ học.
- Điểm thưởng.
- Huy hiệu.

## 4. Luồng nghiệp vụ trọng tâm

1. Trẻ chọn bài học.
2. Frontend hiển thị nội dung mẫu.
3. Trẻ nghe phát âm mẫu.
4. Trẻ bấm micro.
5. Trình duyệt xin quyền microphone.
6. Frontend ghi âm.
7. Frontend gửi audio đến Spring Boot.
8. Spring Boot chuyển audio đến FastAPI.
9. FastAPI xử lý audio bằng PhoWhisper.
10. AI trả về văn bản nhận diện.
11. Backend so sánh với nội dung mẫu.
12. Backend lưu lịch sử.
13. Frontend hiển thị kết quả.
14. Trẻ nhận phản hồi tích cực và luyện lại nếu cần.

## 5. Quy tắc nhận diện và đánh giá

PhoWhisper là mô hình ASR, không phải mô hình chấm điểm phát âm chuyên biệt.

Chỉ được đánh giá:
- Văn bản nhận diện.
- Mức độ trùng khớp với nội dung mẫu.
- Từ trùng khớp.
- Từ chưa khớp.
- Số lần luyện tập.

Không tự suy luận:
- Phát âm đúng âm vị.
- Phát âm đúng thanh điệu.
- Khả năng phát âm chuẩn.
- Chất lượng giọng nói.

Nếu chưa đủ dữ liệu hoặc âm thanh không rõ, phải hiển thị trạng thái không thể đánh giá.

## 6. Chuẩn API

API nhận diện cần có:
- Endpoint rõ ràng.
- Multipart audio.
- Giới hạn dung lượng.
- Kiểm tra MIME type và định dạng thực tế.
- Timeout.
- Error response nhất quán.
- Không trả dữ liệu nội bộ nhạy cảm.

Kết quả cần có:
- Transcript.
- Nội dung mẫu.
- Danh sách từ khớp.
- Danh sách từ chưa khớp.
- Trạng thái xử lý.
- Thông báo phù hợp với trẻ.

## 7. Nội dung học tập

### Chữ cái

Đủ 29 chữ cái tiếng Việt, có:
- Chữ hoa.
- Chữ thường.
- Hình minh họa.
- Phát âm mẫu.
- Ghi âm.
- Kết quả nhận diện.

### Từ vựng

Phân nhóm:
- Động vật.
- Cây cối.
- Hoa.
- Hoa quả.
- Đồ vật.
- Thiên nhiên.

Mỗi từ có:
- Tên.
- Hình ảnh.
- Âm thanh phát âm.
- Nội dung luyện đọc.
- Trạng thái hoàn thành.

## 8. Trò chơi

Mỗi trò chơi phải có:
- Luật chơi.
- Dữ liệu câu hỏi.
- Đáp án.
- Xử lý lựa chọn.
- Phản hồi đúng/sai.
- Cấp độ.
- Theo dõi kết quả.

Không tạo nút chỉ có giao diện nhưng không có xử lý.

## 9. Thiết kế giao diện

Ưu tiên:
- Giao diện hoạt hình.
- Màu sắc dịu và tươi sáng.
- Typography dễ đọc.
- Nút bấm lớn.
- Nhân vật hướng dẫn.
- Âm thanh khi tương tác.
- Animation nhẹ.
- Trạng thái loading.
- Trạng thái lỗi.
- Responsive.

## 10. Kiểm thử bắt buộc

- Micro được cấp quyền.
- Micro bị từ chối.
- Ghi âm thành công.
- Ghi âm không có dữ liệu.
- Audio sai định dạng.
- Audio quá lớn.
- AI Server không hoạt động.
- Model không load được.
- Nhận diện thành công.
- Nhận diện không rõ.
- Transcript trống.
- Nội dung khớp.
- Nội dung không khớp.
- Lưu lịch sử thành công.
- Không ảnh hưởng nhận diện chữ viết tay.

## 11. Điều kiện hoàn thành

Chỉ hoàn thành khi:
- Luồng luyện đọc hoạt động thực tế.
- AI sử dụng model thật.
- Kết quả được trả về từ backend.
- Kết quả được lưu đúng.
- Frontend hiển thị đúng.
- Các trường hợp lỗi được xử lý.
- Chức năng cũ không bị ảnh hưởng.
- Kiểm thử có kết quả cụ thể.