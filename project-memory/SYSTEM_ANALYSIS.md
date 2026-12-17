# Phân tích hệ thống NétXinh và sơ đồ database

Đối chiếu ngày **06/12/2026**, theo code đang có trên máy, migration V1–V11, entity/service và metadata MySQL chỉ đọc. Không lấy số liệu nghiệm thu của máy khác làm bằng chứng cho máy này.

## 1. Hai file để dán vào dbdiagram

| File | Khi nào dùng |
| --- | --- |
| [database-overview.dbml](database-overview.dbml) | Xem đường nối trước: đủ **31 bảng, 41 FK**, chỉ giữ 69 cột khóa và các unique cần cho quan hệ. |
| [database.dbml](database.dbml) | Kiểm tra thiết kế chi tiết: **31 bảng, 247 cột, 78 index gồm PK, 41 FK**; có enum, nullable, default và ghi chú. |

Mở [dbdiagram.io](https://dbdiagram.io), tạo một diagram trống rồi dán **toàn bộ nội dung một file** vào khung DBML. Không dán cả hai file chung vì trùng tên bảng. Nên bắt đầu bằng bản overview, sau đó mở bản đầy đủ ở diagram khác để so cột. Các nhóm `TableGroup` và màu bảng giúp nhận biết bảy phần nghiệp vụ. Cú pháp quan hệ theo [tài liệu DBML chính thức](https://dbml.dbdiagram.io/docs/#relationships--foreign-key-definitions).

Sao chép bản rút gọn bằng **Git Bash**, chạy từ thư mục gốc repo:

```bash
cat project-memory/database-overview.dbml | clip.exe
```

Hoặc bằng **PowerShell**:

```powershell
Get-Content -Raw -Encoding UTF8 project-memory/database-overview.dbml | Set-Clipboard
```

Đổi tên file thành `database.dbml` nếu muốn sao chép bản đầy đủ. Hai file là tài liệu mô tả schema; không cần chạy SQL hoặc khởi động backend để xem.

## 2. Phạm vi và kiến trúc

Hệ thống dùng chung tài khoản, hồ sơ bé và MySQL cho luyện viết, học đọc, học số và lớp học. Spring Boot là nơi kiểm tra quyền, gọi AI, đối chiếu kết quả và ghi dữ liệu. FastAPI thực hiện nhận dạng; frontend không tự quyết định kết quả được lưu.

```mermaid
flowchart LR
    FAMILY["PARENT và bé"] --> WEB["React / TypeScript"]
    TEACHER["TEACHER"] --> WEB
    ADMIN["ADMIN"] --> WEB
    WEB --> JAVA["Spring Boot: JWT, quyền, nghiệp vụ"]
    JAVA --> DB[("MySQL kids_handwriting")]
    JAVA --> AI["FastAPI"]
    AI --> WRITE["Ba model nhận dạng nét viết"]
    AI --> READ["PhoWhisper: audio thành văn bản"]
    JAVA --> FILES["Ảnh vở trên đĩa local"]
    JAVA --> CATALOG["Catalog JSON / nội dung số trong code"]
```

- **ADMIN:** quản lý tài khoản, thư viện luyện viết, mẫu nét và loại lỗi; xem bài viết và lớp giáo viên phụ trách.
- **TEACHER:** quản lý lớp mình phụ trách, ghi danh, giao bài, nhận ảnh vở, chấm điểm và gửi nhận xét.
- **PARENT:** quản lý các bé thuộc tài khoản, lập kế hoạch, cho con luyện tập, tham gia lớp và theo dõi kết quả.
- **Bé:** một hàng trong `students`, không phải một vai trò đăng nhập riêng. Bảng `users` có đúng ba giá trị role `PARENT`, `TEACHER`, `ADMIN`.

FK chỉ bảo đảm hàng được tham chiếu tồn tại. Ví dụ `classrooms.teacher_id → users.id` không tự chứng minh user đó là TEACHER; Spring Security/service chịu trách nhiệm kiểm tra vai trò và quyền sở hữu.

## 3. Bảy nhóm bảng

| Nhóm | Số bảng | Nội dung |
| --- | ---: | --- |
| Tài khoản và hồ sơ | 2 | `users`, `students` |
| Thư viện và luyện viết | 7 | `lessons`, `writing_items`, `ai_models`, `submissions`, `error_types`, `submission_errors`, `student_progress` |
| Kế hoạch luyện tập | 3 | `student_goals`, `practice_plans`, `practice_plan_items` |
| Nhận xét và thông báo | 2 | `submission_comments`, `notifications` |
| Lớp học và bài tập | 7 | `classrooms`, `classroom_enrollments`, `review_batches`, `student_evaluations`, `homework_submission_pages`, `classroom_invitations`, `classroom_join_requests` |
| Học đọc và trò chơi | 5 | `reading_attempts`, `reading_progress`, `reading_game_sessions`, `reading_game_answers`, `reading_activity_sessions` |
| Học số và học mở rộng | 5 | `learning_preferences`, `learning_sessions`, `learning_answers`, `learning_progress`, `learning_memory_moves` |

Tổng **31 bảng nghiệp vụ**. `flyway_schema_history` là bảng kỹ thuật ghi phiên bản migration nên không đưa vào ERD nghiệp vụ. Không có bảng vật lý tên `teachers`, `parents`, `scores`, `reading_lessons` hoặc `numbers` trong schema hiện tại.

## 4. Đọc các đường nối chính

| Quan hệ | Bội số | Ý nghĩa |
| --- | --- | --- |
| `users → students` | 1–N | Một phụ huynh có nhiều hồ sơ bé; mỗi bé có một chủ hồ sơ. |
| `users → classrooms` | 1–N | Một giáo viên có nhiều lớp; mỗi lớp có một giáo viên phụ trách. |
| `students ↔ classrooms` | N–N qua `classroom_enrollments` | Một bé có thể ghi danh nhiều lớp, một lớp có nhiều bé. |
| `lessons → writing_items` | 1–N | Một bài có nhiều chữ/số/từ/câu; nội dung có thể chưa thuộc bài nào. |
| `students → submissions` | 1–N | Một bé có nhiều lượt nộp bài luyện viết. |
| `writing_items → submissions` | 1–N | Một nội dung có thể được nhiều bé luyện nhiều lần. |
| `ai_models → submissions` | 1–N | Lưu dấu phiên bản model viết đã xử lý bài. |
| `submissions ↔ error_types` | N–N qua `submission_errors` | Một bài có nhiều lỗi; một loại lỗi xuất hiện ở nhiều bài/vị trí. |
| `students ↔ writing_items` | N–N qua `student_progress` | Một hàng tổng hợp cho mỗi cặp bé/nội dung. |
| `practice_plans ↔ writing_items` | N–N qua `practice_plan_items` | Kế hoạch chứa nhiều nội dung, mỗi nội dung có thể nằm trong nhiều kế hoạch. |
| `classrooms → review_batches` | 1–N | Mỗi lớp có nhiều đợt chấm/bài tập. |
| `review_batches ↔ classroom_enrollments` | N–N qua `student_evaluations` | Một đánh giá cho một học sinh được ghi danh trong một đợt. |
| `student_evaluations → homework_submission_pages` | 1–N | Một lần đánh giá/bài nộp có nhiều ảnh trang vở. |
| `students → reading_attempts` | 1–N | Các lượt đọc có transcript và đối chiếu nội dung. |
| `reading_game_sessions → reading_game_answers` | 1–N | Một phiên trò chơi đọc có nhiều câu trả lời. |
| `reading_attempts ↔ reading_game_answers` | 0..1–0..1 | Một lượt đọc dùng tối đa cho một câu trả lời trò chơi; không phải trò nào cũng cần audio. |
| `students → learning_sessions` | 1–N | Các phiên học số/học Tiếng Việt mở rộng của bé. |
| `learning_sessions → learning_answers / learning_memory_moves` | 1–N | Câu trả lời và lượt lật thẻ thuộc một phiên. |

`students → student_goals` và `students → learning_preferences` là **1–0..1**: khóa `student_id` vừa là PK vừa là FK, nên một bé có tối đa một hàng cấu hình, nhưng database không bắt buộc mọi bé phải có hàng đó.

Sơ đồ rút gọn bên dưới chỉ chọn các đường nối trung tâm; hai file DBML chứa đủ toàn bộ 41 FK:

```mermaid
erDiagram
    users ||--o{ students : "PARENT sở hữu"
    users ||--o{ classrooms : "TEACHER phụ trách"
    students o|--o{ classroom_enrollments : "liên kết hồ sơ"
    classrooms ||--o{ classroom_enrollments : "ghi danh"
    classrooms ||--o{ review_batches : "giao bài"
    review_batches ||--o{ student_evaluations : "đánh giá"
    classroom_enrollments ||--o{ student_evaluations : "được chấm"
    student_evaluations ||--o{ homework_submission_pages : "trang ảnh"
    lessons o|--o{ writing_items : "chứa"
    students ||--o{ submissions : "luyện viết"
    writing_items ||--o{ submissions : "nội dung viết"
    students ||--o{ reading_attempts : "luyện đọc"
    students ||--o{ learning_sessions : "học số và mở rộng"
```

Trong DBML, `con.fk > cha.pk` là nhiều–một, `cha.pk - con.fk` là một–một theo khóa unique. Cột không có `[not null]` cho phép không có liên kết, ví dụ `classroom_enrollments.student_id`. Quan hệ nhiều–nhiều được vẽ qua bảng nối thật, không bổ sung đường `<>` để tránh trùng quan hệ.

## 5. Các luồng lưu dữ liệu

**Luyện viết:** PARENT chọn bé và `writing_item` → canvas gửi nét → Spring kiểm tra chủ hồ sơ → FastAPI chọn model theo `item_type` → Spring lưu `submissions`, `submission_errors`, cập nhật `student_progress`; có thể tạo `notifications`. Bản preview nhận dạng không lưu một lượt luyện tập. `ai_models` giữ metadata phiên bản, file trọng số vẫn ở ai-server.

**Học đọc:** bản ghi/upload audio → Spring lấy đáp án từ catalog JSON → PhoWhisper trả transcript → Spring đối chiếu văn bản, lưu `reading_attempts` và `reading_progress`. Các trò chơi dùng `reading_game_sessions`/`reading_game_answers`; trò đọc có thể tham chiếu một attempt thật. Bản ghi audio thô không được lưu như một bảng/file lịch sử trong luồng này. Độ khớp văn bản không phải điểm phát âm âm vị.

**Bài tập lớp:** TEACHER tạo `review_batch` cho lớp → tạo đánh giá cho các `classroom_enrollments` → PARENT nộp ảnh, lưu file và `homework_submission_pages` → giáo viên cập nhật `student_evaluations` → gửi ngay/hẹn giờ qua thông báo. Luồng này độc lập với canvas trong `submissions`. Upload ảnh vở chưa đồng nghĩa các model viết online có thể chấm ảnh.

**Học số/mở rộng:** chọn `learning_preferences` → server sinh phiên và câu hỏi trong `learning_sessions` → lưu từng đáp án vào `learning_answers` → cập nhật `learning_progress`. Trò nhớ âm thanh lưu thêm từng lượt lật thẻ trong `learning_memory_moves`; đáp án, chống trùng và phần thưởng được kiểm tra trên server.

## 6. Những chỗ không nối FK

- `reading_attempts.item_id`, `reading_attempts.lesson_id`, `reading_progress.item_id` là chuỗi ID trong `backend/src/main/resources/reading/catalog.json`. Chúng **không** tham chiếu ID số của `writing_items`/`lessons`.
- `learning_answers.item_key`, `learning_progress.item_key`, `learning_sessions.domain/activity_type` là mã được service/catalog kiểm tra. DB hiện không có bảng nội dung riêng cho các mã đó. `reading/phonics.json` và `NumberLearningCatalog` cũng là nguồn học liệu ngoài các bảng luyện viết.
- `classroom_invitations.parent_email` là địa chỉ người được mời, có thể chưa đăng ký. FK của lời mời là `invited_by → users.id`, tức người gửi, không phải tài khoản nhận.
- `reading_attempts.model_name/model_sha256` lưu thông tin PhoWhisper trực tiếp, không có FK tới `ai_models` của ba task viết tay.
- `notifications` chỉ có FK tới người nhận, bé và bài viết; hiện không có `classroom_id`, `batch_id` hoặc `evaluation_id` làm khóa ngoại.
- JWT/session đang dùng bộ nhớ của backend, không có bảng token/refresh token. Model, MP3 học liệu và ảnh vở là file, không phải những bảng cần vẽ thêm.

## 7. Ràng buộc cần hiểu khi xem sơ đồ

- `(classroom_id, student_id)` unique ngăn ghi danh trùng một bé trong một lớp; `student_id NULL` vẫn có thể có nhiều hàng theo quy tắc unique của MySQL.
- `(batch_id, enrollment_id)` unique ngăn hai bản đánh giá cho cùng ghi danh trong cùng đợt. Việc ghi danh và đợt chấm thuộc cùng lớp được backend kiểm tra; schema không có composite FK kiểm tra chéo điều này.
- Index `(evaluation_id, page_number)` của ảnh vở hiện là index thường, **không** có ràng buộc unique. Bản DBML cũ mô tả khác; không nên nhầm điều kiện xử lý upload tại service với unique của database.
- `(item_type, text_value)` unique trên toàn thư viện viết, không chỉ trong một bài học.
- Những unique gồm `request_id`/`payload_sha256` phục vụ chống xử lý lặp. `payload_sha256` tự nó không phải PK hoặc FK.
- `(student_id, domain, daily_date)` unique cho thử thách hằng ngày; khi `daily_date NULL`, MySQL vẫn cho phép nhiều phiên bình thường.
- Có **11 FK ON DELETE CASCADE**, thuộc các bảng đọc/học mở rộng. **30 FK còn lại NO ACTION**, không cho xóa hàng cha khi còn phụ thuộc. ADMIN xóa bài học kèm lịch sử là logic dọn theo thứ tự trong transaction ở `AdminContentService`, không phải mọi FK đều tự cascade.
- `submissions.total_score` là thang 0–100 và có thể kết hợp độ đúng/hình học tham khảo; `student_evaluations.score` là điểm giáo viên 0–10. Không gộp hai cột thành một loại điểm AI.
- `direction_score`/`stroke_order_score` thiếu cơ sở thì NULL; CAMERA không có thời gian nét. Các checkpoint online hiện không hỗ trợ nhận ảnh giấy. Các cột dự phòng AI trong đánh giá ảnh không chứng minh chức năng đó đã triển khai.

## 8. Những điểm đã sửa so với DBML cũ

| Phần | Bản cũ | Schema thật đã đối chiếu |
| --- | --- | --- |
| Tên project | `kids_writing_ai` | Database `kids_handwriting` |
| Ghi chú liên hệ lớp | Điện thoại 25, ghi chú 500 ký tự | `parent_phone varchar(30)`, `teacher_note varchar(300)` |
| Nội dung bài tập | `description varchar(2000)` | `description text` |
| Thời điểm chấm | Có `graded_at` | Không có cột này trong migration/entity/database hiện tại |
| Lời mời | `invited_email`, `invited_user_id`, `enrollment_id` | `parent_email`, `invited_by`; không có `enrollment_id` ở bảng lời mời |
| Trang ảnh vở | `image_path`; thiếu metadata; unique số trang | `storage_path`, tên file bắt buộc, `content_type`, `file_size`; index số trang không unique |
| Quan hệ cấu hình học | Có thể hiện nhiều–một | `learning_preferences.student_id` là PK/FK, một bé tối đa một hàng |
| Quy tắc xóa/index | Thiếu nhiều thông tin | Đã ghi đủ tên/cột/unique của index và delete/update rule của 41 FK |

Đây là sửa **tài liệu mô tả theo hệ thống đang chạy**, không thay đổi schema, entity hoặc migration.

## 9. Bằng chứng và giới hạn kiểm tra

- MySQL local **8.0.16**, schema `kids_handwriting`, migration **V1–V11 success**. Chỉ truy vấn `INFORMATION_SCHEMA` và lịch sử Flyway; không đọc dữ liệu cá nhân hoặc bài của trẻ.
- `@dbml/core 13.1.0` parse cả hai file thành công. Bản đầy đủ được đối chiếu tự động với metadata: tên bảng, đủ247cột, kiểu/enum, nullable, default, auto-increment, PK,78index và41FK cùng quy tắc delete/update. MySQL export từ parser cũng thành công, chỉ lưu ở build để kiểm tra, không thực thi.
- Bản overview có31bảng/69cộtkhóa/41FK/7nhóm. Bản đầy đủ có31bảng/247cột/41FK/7nhóm. Bỏ display width `int(n)` và dùng `boolean` cho MySQL `tinyint(1)`; không đổi precision/độ dài lưu dữ liệu.
- Kiểu DBML không diễn tả trực tiếp mọi thiết lập MySQL như collation, `ON UPDATE CURRENT_TIMESTAMP` hay chính sách phân quyền; các phần đó được ghi chú. Không xem SQL export là bản thay thế Flyway.
- Không khởi động ứng dụng, migrate/repair database, cài dependency vào frontend/backend runtime hoặc push/commit. Parser và snapshot metadata chỉ nằm trong `backend/build/dbdiagram-review/` bị Git bỏ qua. Chưa kiểm tra kéo thả bố cục trên website dbdiagram; cú pháp được xác minh bằng parser chính thức.
- Workspace đang có file báo cáo riêng và marker conflict có sẵn trong phần lịch sử STATUS.md; giữ nguyên các phần đó. Không merge/pull các commit remote trong lượt phân tích schema này.
