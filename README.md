# NétXinh — Nền tảng AI hỗ trợ học chữ, luyện viết, học đọc & chấm vở cho trẻ

Ứng dụng web dành cho trẻ từ **Mẫu giáo đến Lớp 5**, kết nối 3 vai trò **Phụ huynh (`PARENT`)**, **Giáo viên (`TEACHER`)** và **Quản trị viên (`ADMIN`)**.

- **Công nghệ**: React 19 + TypeScript + Vite 8 (`frontend/`), Spring Boot 4 / Java 21 + Flyway + MySQL 8 (`backend/`), FastAPI + Python 3.12 + TensorFlow/Keras + ONNX Runtime + PhoWhisper (`ai-server/`).

---

## Chức năng chính

### 1. Phụ huynh & Bé (`PARENT`)
- **Quản lý hồ sơ nhiều bé**: Tạo/sửa hồ sơ (biệt danh, năm sinh, khối lớp từ Mẫu giáo đến Lớp 5); dữ liệu tách biệt theo từng tài khoản phụ huynh.
- **Góc luyện viết (`/luyen-tap/*`)**: Luyện viết nét trực tiếp trên canvas cho **Chữ đơn**, **Chữ ghép** và **Từ/Đoạn văn**; nhận dạng thử bằng model thật, đối chiếu nội dung, hình học tham khảo và lưu tiến độ/lỗi.
- **Thế giới học đọc (`/hoc-doc`)**: 29 chữ cái và các chủ đề từ vựng, nghe giọng đọc mẫu, ghi âm nhận dạng tiếng Việt (PhoWhisper local), 7 trò chơi tương tác và thống kê thời gian học.
- **Vương quốc số & Xưởng khám phá**: Học số 0–100, ghép vần/phonics và thử thách hằng ngày.
- **Lớp học & Bài tập về nhà (`/lop-hoc`)**: Tìm lớp đúng khối, xin vào lớp hoặc nhập mã lớp, chấp nhận lời mời, chụp/tải nhiều trang ảnh vở nộp bài tập Toán/Tiếng Việt và xem điểm, nhận xét, phân tích AI khi giáo viên công bố.
- **Kế hoạch luyện tập, Thành tích & Thông báo**: Đặt mục tiêu hằng ngày, theo dõi hành trình và nhận thông báo trong web.

### 2. Giáo viên (`TEACHER`)
- **Quản lý lớp học (`/giao-vien`)**: Tạo lớp (Mẫu giáo–Lớp 5), cấp mã mời lớp, mời phụ huynh qua email, duyệt yêu cầu xin vào lớp (ràng buộc đúng khối lớp), thêm học sinh hoặc nhập CSV.
- **Giao & chấm bài tập về nhà (`/giao-vien/bai-tap/:batchId`)**:
  - Giao bài tập Toán/Tiếng Việt theo số trang ảnh yêu cầu và hạn nộp.
  - **AI chấm bài tập vở ô ly**: Tự động chấm nền ngay khi phụ huynh nộp ảnh; hỗ trợ **AI chấm nhanh** từng bé (cho phép cô tải ảnh lên hoặc chụp hình bằng camera nếu bé chưa nộp) hoặc **Chấm nhanh cả lớp** (tự bỏ qua bài đã chấm, cập nhật tiến độ từng em).
  - Xem tóm tắt điểm trình bày, nét chữ, nội dung viết văn/chính tả; chỉnh sửa điểm/xếp loại (TT27)/nhận xét và **gửi ngay** hoặc **hẹn giờ gửi** cho phụ huynh.
- **Bảng điểm lớp**: Tổng hợp điểm theo môn học và từng đợt bài tập.

### 3. Quản trị viên (`ADMIN`)
- Quản lý tài khoản (Phụ huynh, Giáo viên, Admin), xem danh sách lớp giáo viên phụ trách.
- CRUD thư viện bài học, nội dung luyện viết, vẽ mẫu nét (`template_json`), quản lý loại lỗi/phản hồi tiếng Việt và rà soát bài viết cần kiểm tra.

---

## Yêu cầu môi trường

- **MySQL 8** (tạo sẵn schema `kids_handwriting`).
- **Java 21** (JDK 21).
- **Python 3.12** (đã có `.venv` trong `ai-server/`).
- **Node.js 20+** & npm.

---

## Cấu hình lần đầu (trên máy mới)

1. **Backend**: Sao chép `backend/config/local.yaml.example` thành `backend/config/local.yaml` và điền thông tin kết nối MySQL + JWT secret Base64 (>= 32 byte).
2. **AI Server**:
   - Cài thư viện trong `ai-server/.venv` theo `ai-server/requirements.txt` (và `requirements-speech.txt` nếu dùng học đọc).
   - Tạo file `ai-server/.env` (Git ignore) nếu cần cấu hình biến môi trường chấm nội dung Vision.
3. **Frontend**: Chạy `npm install` trong thư mục `frontend/`.

*(Không lưu mật khẩu, JWT secret hoặc API key vào README hay Git.)*

---

## Cách chạy hệ thống

Mở **3 terminal riêng** tại thư mục gốc repo:

### 1. Chạy AI Server (cổng `8000`)
```powershell
cd ai-server
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

### 2. Chạy Backend Spring Boot (cổng `8080`)
```powershell
cd backend
.\gradlew.bat bootRun
```
*(Nếu máy cài nhiều bản JDK, đặt `$env:JAVA_HOME` trỏ về JDK 21 trước khi chạy.)*

### 3. Chạy Frontend Vite (cổng `5173`)
```powershell
cd frontend
npm run dev
```

### Đường dẫn kiểm tra nhanh
- **Website**: `http://localhost:5173`
- **Backend health**: `http://localhost:8080/api/system/health`
- **AI health (viết tay)**: `http://127.0.0.1:8000/health`
- **AI health (chấm bài tập vở)**: `http://127.0.0.1:8000/api/homework/health`
- **AI API Docs (Swagger)**: `http://127.0.0.1:8000/docs`

---

## Kiểm tra & Build nhanh

```powershell
# Frontend build & lint
cd frontend
npm run build
npm run lint

# Backend unit/integration tests
cd backend
.\gradlew.bat test
```

---

## Tài liệu chi tiết

- [AI Service](ai-server/README.md): Cấu trúc model, preprocessing, endpoint và kiểm thử AI.
- [Backend](backend/README.md): Flyway/MySQL, xác thực JWT, API và hướng dẫn xử lý migration.
- [Frontend](frontend/README.md): Cấu trúc màn hình, canvas luyện viết và E2E.
- [Bộ nhớ dự án](project-memory/README.md): Ngữ cảnh, lịch sử cập nhật và trạng thái hiện tại.
