# NétXinh backend

Spring Boot 4.2.0, Java 21, Gradle Wrapper, MySQL `kids_handwriting`, Flyway V1–V11. Backend quản lý tài khoản/hồ sơ, lớp/bài tập, luyện viết, luyện đọc, học số và hoạt động tiếng Việt mở rộng; gọi FastAPI cho nhận dạng chữ viết tay hoặc PhoWhisper. Kết quả đọc/số/hoạt động lưu riêng, không cộng vào điểm hình học hay tiến độ viết tay.

## Chạy

```powershell
cd backend
./gradlew.bat bootRun
```

Nếu backend đang chạy từ trước khi sửa code, Stop/Run lại trong IDE. Chỉ chạy một tiến trình trên cổng 8080. Kiểm tra `http://localhost:8080/api/system/health`.

`config/local.properties` đã cấu hình trên máy hiện tại và được Git bỏ qua. App tìm file này khi chạy ở `backend/` hoặc gốc repo. Máy khác sao chép `config/local.properties.example` thành `config/local.properties`, điền credentials và JWT secret. Không commit file thật.

JWT secret là ít nhất 32 byte ngẫu nhiên, mã hóa Base64. Máy hiện tại đã được tạo riêng trong cấu hình local. Có thể tạo khóa mới bằng PowerShell:

```powershell
$jwtBytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Fill($jwtBytes)
[Convert]::ToBase64String($jwtBytes)
```

Nếu PowerShell/.NET chưa hỗ trợ Fill, dùng Node `node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64'))"` và lưu riêng vào `app.jwt.secret`. Đây là thao tác tạo khóa trên máy, không ghi khóa vào tài liệu.

Các biến môi trường datasource: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`; cổng API `SERVER_PORT`. Nếu không dùng local config, cần `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` cho schema mới. Giá trị admin trong local properties được import có thể ưu tiên hơn placeholder YAML; chỉ dùng một cách cấu hình admin.

## Database

Schema tham chiếu ở [database.dbml](../project-memory/database.dbml). V1 tạo 9 bảng nghiệp vụ; V2 Java migration chạy SQL seed và tạo admin BCrypt cost 12 từ cấu hình. Có 6 bài, 58 nội dung, 6 loại lỗi, 3 đăng ký model v1 và 1 admin. Không sửa migration đã chạy; thay đổi dữ liệu/schema sau này dùng migration mới.

Tất cả bảng dùng `utf8mb4_0900_as_cs`, giữ khác biệt `a/ă/â`, `o/ô/ơ` và chữ hoa/thường. NFC trước khi lưu. Model seed có `model_path=NULL`, chỉ là metadata. Hibernate chỉ validate schema; Flyway không tự baseline hoặc clean database.

### Lỗi V7 sau khi đồng bộ nhánh dinhphuong — 27/11/2026

Nếu gặp `Illegal mix of collations` tại `V7__Seed_demo_teachers_classrooms_and_parents.sql`, nguyên nhân là bảng tạm `tmp_seed_students` trước đây kế thừa collation của database. Database mặc định `utf8mb4_0900_ai_ci` trong khi các bảng nghiệp vụ dùng `utf8mb4_0900_as_cs`, làm các phép JOIN email/tên bé thất bại. V7 đã đặt rõ `CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs` cho bảng tạm; không đổi collation hay dữ liệu của bảng nghiệp vụ.

Trên máy hiện tại đã sao lưu database vào `build/migration-backups/` (Git bỏ qua), gỡ đúng bản ghi V7 thất bại và chạy lại V7 thành công. Chỉ cần khởi động lại backend bằng code mới.

Máy khác đang có **V7 thất bại**: dừng backend, sao lưu database, lấy code đã sửa rồi chạy SQL sau trong đúng schema phát triển. Các câu INSERT của V7 có kiểm tra tồn tại/khóa unique để có thể chạy lại; kiểm tra dữ liệu còn sót nếu lần lỗi trên máy đó khác log collation đã mô tả.

```sql
USE kids_handwriting;
SELECT version, script, success FROM flyway_schema_history ORDER BY installed_rank;
DELETE FROM flyway_schema_history
WHERE version = '7' AND success = 0
  AND script = 'V7__Seed_demo_teachers_classrooms_and_parents.sql';
```

Sau đó chạy `./gradlew.bat bootRun`. Không xóa bảng/schema, không tắt Flyway/validation, không sửa lịch sử V1–V6. Nếu V7 **đã thành công** ở máy khác, câu DELETE trên không thay đổi lịch sử; cần đối chiếu checksum và dùng Flyway repair có kiểm soát nếu chỉ V7 khác vì bản sửa này, không tự cập nhật checksum hàng loạt.

`DemoSeedMigrationTests` chạy toàn bộ V1–V7 trên hai schema UUID độc lập có default collation `utf8mb4_0900_ai_ci` / `utf8mb4_0900_as_cs`, kiểm tra 5 giáo viên, 50 phụ huynh, 67 bé/ghi danh/đánh giá, 5 lớp/bài tập và chạy lại SQL V7 không sinh trùng. Test cần quyền CREATE/DROP DATABASE cho schema thử; tự dọn trong `finally`, không clean database ứng dụng.

### Checksum V7 khác sau merge origin/master — 01/12/2026

Log `Applied to database: 1069116084` / `Resolved locally: 260872067` là trường hợp bản sửa V7 ngày27/11 đã chạy thành công, sau đó merge thêm khai báo collation cấp cột từ nhánh đọc. Đối chiếu commit `64bc5ce` với bản sau merge xác nhận chỉ bốn cột của `tmp_seed_students` có thêm `CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs`; bảng tạm vốn đã dùng cùng collation. Không có thay đổi INSERT dữ liệu hay schema bảng thật trong V7.

Máy hiện tại đã sao lưu database vào `backend/build/migration-backups/` (Git ignore), cập nhật đúng một checksum V7 từ1069116084 sang260872067 và xác nhận checksum/trạng thái V1–V6 giữ nguyên. Không chạy lại seed V7. Khởi động bình thường để Flyway validate và áp dụng V8–V9.

Máy khác gặp **đúng cặp checksum và đúng file V7 này**: dừng backend, sao lưu, đối chiếu diff trước khi dùng SQL sau trên đúng schema. Nếu checksum khác, cần kiểm tra riêng; không sửa đại trà hoặc tắt validation.

```sql
USE kids_handwriting;
SELECT version, script, checksum, success
FROM flyway_schema_history ORDER BY installed_rank;

START TRANSACTION;
UPDATE flyway_schema_history
SET checksum = 260872067
WHERE version = '7' AND success = 1 AND checksum = 1069116084
  AND script = 'V7__Seed_demo_teachers_classrooms_and_parents.sql';
SELECT ROW_COUNT() AS updated_v7_rows;
COMMIT;
```

Kết quả mong đợi là một bản ghi; nếu0thì bản đã được sửa hoặc môi trường khác, không bỏ điều kiện để cập nhật ép. Đây là thao tác sửa metadata đã đối chiếu, không xóa dòng V7 thành công, không clean/baseline và không cài tự repair khi startup. Mọi thay đổi nghiệp vụ sau này thêm migration mới.

Tài khoản admin local: email `admin@netxinh.local`, mật khẩu xem `app.bootstrap.admin.password` trong file local. Đổi fallback trong YAML không đổi mật khẩu đã seed vào MySQL. Tài khoản đăng ký qua web luôn là PARENT, không nhận role từ request.

## API hiện có

| Method/URL | Quyền và chức năng |
| --- | --- |
| `GET /api/system/health` | Công khai: kết nối DB/migration/số lượng seed |
| `POST /api/auth/register` | Công khai: email/password/fullName; tạo PARENT, trả JWT |
| `POST /api/auth/login` | Công khai: email/password, trả JWT |
| `GET /api/auth/me` | JWT: thông tin tài khoản, không có password hash |
| `POST /api/auth/logout` | JWT: thu hồi token hiện tại |
| `GET /api/students` | PARENT: chỉ các bé thuộc tài khoản |
| `POST /api/students` | PARENT: nickname/birthYear/gradeLevel |
| `PUT /api/students/{id}` | PARENT: sửa hồ sơ thuộc tài khoản |
| `DELETE /api/students/{id}` | PARENT: xóa hồ sơ chưa có bài/tiến độ; trả 409 nếu có lịch sử |
| `GET /api/students/{id}/overview` | PARENT sở hữu bé: số liệu/lộ trình/7 ngày |
| `GET /api/students/{id}/submissions?page=0` | PARENT sở hữu bé: lịch sử phân trang, 10 bản ghi/trang |
| `GET /api/lessons`, `GET /api/lessons/{id}` | JWT: nội dung từ MySQL và template nếu có |
| `GET /api/admin/overview` | ADMIN: thống kê tổng quan |
| `GET /api/admin/users?page=0` | ADMIN: danh sách tài khoản, 20 bản ghi/trang |
| `GET/POST /api/admin/lessons` | ADMIN: danh sách và tạo bài học |
| `PUT/DELETE /api/admin/lessons/{id}` | ADMIN: sửa; xóa vĩnh viễn bài, nội dung và toàn bộ lịch sử/lỗi/tiến độ liên quan |
| `GET/POST /api/admin/items` | ADMIN: danh sách/tạo chữ, số, chữ ghép, từ, câu |
| `PUT/DELETE /api/admin/items/{id}` | ADMIN: sửa nội dung/mẫu nét hoặc xóa nội dung chưa có lịch sử |
| `GET/POST /api/admin/error-types` | ADMIN: danh sách/tạo loại lỗi và mẫu phản hồi tiếng Việt |
| `PUT/DELETE /api/admin/error-types/{id}` | ADMIN: chỉnh sửa/xóa loại lỗi |

Frontend gọi qua Vite proxy `/api`, không cần CORS khi dùng proxy này. API lỗi trả JSON với `message` tiếng Việt, validation Jakarta và kiểm tra sở hữu ở service. Backend không trả entity trực tiếp.

## Phiên JWT

HS256, thời hạn 1 giờ, secret cấu hình riêng. Backend giữ allowlist phiên trong bộ nhớ để logout vô hiệu hóa token ngay. Restart backend sẽ kết thúc tất cả phiên; người dùng đăng nhập lại. Chưa có refresh token/Redis hoặc đa instance. Vite/production proxy phải giữ header Authorization. Không log token hoặc mật khẩu.

## Kiểm tra

```powershell
./gradlew.bat test bootJar
java -jar build/libs/backend-0.0.1-SNAPSHOT.jar
```

16 test tích hợp MySQL thật: 7 test persistence, 4 test auth/gia đình và 5 test quản trị nội dung. Kiểm tra CRUD, NFC, mẫu JSON, ràng buộc xóa, quyền ADMIN, chặn truy cập hồ sơ gia đình khác và gán owner theo tài khoản đăng nhập. Dữ liệu test được rollback, không reset database; AUTO_INCREMENT có thể có khoảng trống. Các test seed vẫn đối chiếu số lượng seed gốc, nên chạy trên database local dành cho phát triển trước khi thêm nội dung thật.

## Quản trị nội dung và mẫu nét

Giữ nguyên schema; không cần migration mới. Request bài học: `title`, `gradeLevel`, `sortOrder`. Request nội dung: `lessonId` (nullable), `itemType`, `textValue`, `difficulty` (1–3), `sortOrder`, `template` (nullable, lưu vào `template_json`).

`template` gồm `{width,height,strokes:[[{x,y,t?}]]}`. Canvas mới lưu 900 × 420; API nhận khung 1–4096, tối đa 100 nét/20.000 điểm, tất cả tọa độ hữu hạn và trong khung. Mẫu không có nét phải gửi `null`. Chữ đơn đúng một ký tự chữ sau NFC; số một ký tự 0–9; chữ ghép 2–3 ký tự chữ; từ/câu tối đa 255 ký tự. Index unique giữ nội dung mỗi loại duy nhất trong toàn thư viện, không chỉ trong một bài.

**Chính sách xóa bài học cập nhật 25/11/2026 theo yêu cầu người dùng:** ADMIN được xóa bài học dù có nội dung/lịch sử. Trong một transaction, khóa bài và các nội dung rồi xóa submission_errors → student_progress → submissions → writing_items → lessons theo phạm vi lesson_id. Bài viết/kết quả/điểm và thông báo lỗi của bài đó bị xóa vĩnh viễn; các hồ sơ bé/tài khoản/danh mục lỗi/model và dữ liệu bài khác được giữ. UI xác nhận rõ không thể hoàn tác. Không đổi schema/FK hoặc sửa migration, không tắt kiểm tra khóa ngoại.

Việc **xóa riêng một nội dung** vẫn bị chặn khi nội dung đã có bài viết/tiến độ; đổi chữ/loại đã dùng vẫn bị chặn. Loại lỗi đã dùng không được xóa/đổi mã, nhưng sửa tên/phản hồi được. Những trường hợp này trả 409. Nếu cần xóa toàn bộ lịch sử của một bài, dùng thao tác xóa bài học.

PARENT tạo/sửa hồ sơ qua `/api/students` như trước: owner lấy từ JWT, không tin `parentId` trong body. Không có API PARENT chuyển hoặc quản lý hồ sơ tài khoản khác. Hồ sơ đã có lịch sử/tiến độ không bị xóa tự động.

## Phần còn lại

Quản lý phiên bản model, lưu ảnh/camera và Swagger cho API Java chưa triển khai. Phần nộp nét/nhận dạng/kết quả đã được nối như bên dưới; không có MockAiClient.

## Nộp bài và FastAPI — cập nhật 24/11/2026

Khởi động [FastAPI](../ai-server/README.md) trên `127.0.0.1:8000` trước, sau đó chạy backend. `app.ai.base-url`/`AI_BASE_URL` đổi địa chỉ dịch vụ nếu dùng cổng khác. Không gọi trực tiếp model từ frontend. V3 chỉ thêm metadata path và 5 mã lỗi mới, không đổi bảng/cột, không sửa V1/V2. Tổng cộng hiện 11 mã lỗi. V3 điền path vào metadata v1 đang NULL; task phải có đúng một active model và path/version trùng dịch vụ.

| API | Chức năng |
| --- | --- |
| `GET /api/ai/status` | JWT: kiểm tra FastAPI và ba model, camera/word mode |
| `POST /api/recognition/preview` | PARENT: nhận dạng thử một chữ/từ đang viết, cùng request bài nộp nhưng wordEnds rỗng; không lưu bài/tiến độ |
| `POST /api/submissions` | PARENT: `studentId,itemId,width,height,strokes,wordEnds`; nhận dạng thật rồi lưu bài/lỗi/tiến độ |
| `GET /api/submissions/{id}` | PARENT sở hữu bé hoặc ADMIN: kết quả, nét, lỗi, model version và segments |
| `GET /api/students/{id}/attention` | PARENT sở hữu: nhóm lỗi và số bài có lỗi để ba mẹ xem lại |
| `GET /api/admin/reviews?page=0&onlyErrors=true` | ADMIN: bài viết cần xem lại, 20 bản ghi/trang |

Không ghi bài/attempt khi FastAPI lỗi, kết quả không hợp lệ hoặc mã phản hồi chưa có trong danh mục. Ownership được kiểm tra trước khi gọi AI và khi lưu; ghi bài/lỗi/tiến độ trong cùng transaction, khóa hồ sơ bé để tránh mất lượt khi ghi đồng thời. Không giữ transaction DB trong lúc chờ HTTP AI. Timeout inference 90 giây, frontend chờ tối đa 110 giây; nếu frontend mất kết nối sau khi server đã lưu, cần xem lịch sử trước khi gửi lại để tránh lặp lượt (chưa có idempotency key).

Tọa độ lưu chuẩn 900 × 420 để xem lại. Model CTC train theo từ: `wordEnds` chỉ ranh giới nhóm nét, expected text không dùng để ép nhận dạng. Segments lưu alignment từng từ và mốc nét để xem lại, không bịa bbox. Camera không được gửi vào pipeline hiện tại.

Điểm hình dạng/tương đồng/hướng/thứ tự có thể NULL khi không đủ mẫu/đối chiếu. Điểm tổng khi có mẫu: trung bình trọng số của tiêu chí có thật (0.3/0.3/0.2/0.2, chuẩn hóa lại nếu thiếu tiêu chí), nhân độ khớp nội dung. Không mẫu: `100*textAccuracy`, được gắn nhãn độ đúng nội dung. Với PARAGRAPH, đối chiếu nội dung bỏ qua hoa/thường và dấu câu như demo gốc; is_correct dựa trên textAccuracy=1, predictedText giữ nguyên. Với chữ đơn/ghép vẫn đối chiếu chính xác NFC. Không coi confidence là điểm đẹp chữ. Sao theo 90/70/50; nhận dạng thuần túy không đánh dấu thành thạo. Đánh dấu thuộc cần mẫu, lượt>=3, điểm hiện tại>=80, text khớp và confidence>=0.65.

Phản hồi ghép từ `error_types` trong database; câu khích lệ khi không lỗi nằm ở `app.scoring.positive-feedback`. Hệ số nằm trong `ScoringProperties`/application.yaml. `LOW_CONFIDENCE` là yêu cầu người lớn kiểm tra, không kết luận bé viết sai. Thông báo là trang/chuông trong web, có nút làm mới; chưa có email, push, trạng thái đã đọc hoặc thông báo thời gian thực.

Kiểm tra Java ngày 01/12/2026: `./gradlew.bat test bootJar` đạt **57/57 test**, gồm 44 test trước và 7 test học số + 6 test hoạt động tiếng Việt/thẻ nhớ mới. Có kiểm tra từ chối ADD/ORDER cho nhóm tuổi nhỏ và thử thách mỗi ngày đúng nhóm tuổi. Các test dùng MySQL thật và rollback dữ liệu thử; boundary tests AI dùng test double được khai báo rõ, không dùng dữ liệu giả trong ứng dụng. Một số test viết còn dùng nội dung seed tham khảo, nên dùng DB phát triển. Không reset DB để chạy test.

## Luyện đọc, PhoWhisper và trò chơi (V8)

FastAPI tải model local; Java chuyển tiếp audio qua multipart, kiểm tra response DTO rồi so sánh nội dung **phía server**. Chỉ đánh giá độ khớp văn bản nhận diện, không chấm âm vị/thanh điệu hoặc tự tạo confidence. Giữ dấu tiếng Việt, chuẩn hóa NFC/hoa thường/dấu câu/khoảng trắng, căn chỉnh từ khớp, thay thế, thiếu và thừa. Với chữ cái có tên chữ và các dạng đọc chấp nhận rõ trong học liệu; `ă` và `â` không bị đổi thành `á` hay `ớ`.

Học liệu có phiên bản trong `src/main/resources/reading/catalog.json`: 9 bài, 109 nội dung, gồm đủ 29 chữ cái và từ/câu/động vật/cây/hoa/quả/đồ vật/thiên nhiên. Chữ cái có `exampleText` là ví dụ minh họa riêng, còn `sampleText` là nội dung nghe/đọc và `acceptedTexts` là những dạng đọc được chấp nhận; ví dụ không tự trở thành đáp án. Đây là nội dung đọc riêng, không khôi phục hoặc sửa bài viết admin đã xóa. ID học liệu phải giữ ổn định vì lịch sử V8 tham chiếu ID này và lưu snapshot nội dung mẫu.

| API | Chức năng |
| --- | --- |
| `GET /api/speech/health` | PARENT: trạng thái speech được lọc thông tin nội bộ |
| `POST /api/speech/transcribe` | PARENT: multipart `file`, chỉ nhận transcript, không lưu lượt |
| `GET /api/reading/lessons`, `/lessons/{id}`, `/items/{id}` | JWT: đọc học liệu từ catalog server |
| `POST /api/reading/attempts` | PARENT: multipart `file`, `studentId`, `itemId`, `requestId` UUID; nhận dạng, đối chiếu và lưu |
| `GET /api/reading/attempts/{id}` | PARENT sở hữu: chi tiết lượt đọc |
| `GET /api/reading/students/{id}/history?page=0&onlyUnmatched=true` | PARENT sở hữu: lọc toàn bộ lịch sử chưa khớp trước phân trang, 20 lượt/trang; bỏ onlyUnmatched để xem tất cả |
| `GET /api/reading/students/{id}/requests/{requestId}` | PARENT sở hữu: SAVED/PENDING/NOT_FOUND và bản đã lưu nếu có |
| `GET /api/reading/students/{id}/summary` | PARENT sở hữu: tiến độ, thời lượng bản ghi, 7 ngày, streak, phần thưởng và bộ sưu tập |
| `POST /api/reading/students/{id}/activity` | PARENT sở hữu: JSON `sessionId` UUID và `event` START/PULSE/END, ghi thời gian bằng đồng hồ server |
| `POST /api/reading/games` | PARENT: JSON `studentId`, `type`, `difficulty` 1–3; tạo 5 câu hỏi server-owned |
| `GET /api/reading/games/{id}` | PARENT sở hữu: tiếp tục phiên trò chơi |
| `POST /api/reading/games/{id}/answers` | PARENT sở hữu: JSON `requestId`, `questionIndex` và đáp án phù hợp; server kiểm tra |

Giới hạn audio 10 MiB, tối đa 30 giây; Java kiểm tra MIME allowlist, FastAPI đối chiếu container/codec và giải mã. HTTP connect timeout 5 giây, request speech 100 giây. Không chuyển nguyên error body nội bộ sang trình duyệt. Lỗi AI/transcript rỗng/kết quả không hợp lệ không ghi lượt hoặc tiến độ. Bản ghi âm thô được xử lý tạm thời, không lưu trong DB hay đĩa backend.

V8 tạo `reading_attempts`, `reading_progress`, `reading_game_sessions`, `reading_game_answers`; dùng chung hồ sơ `students`. Không thêm AUDIO vào source của bài viết và không thay model task viết tay. Gọi inference ngoài transaction; lưu attempt/progress trong transaction, khóa hồ sơ bé. Unique `(student_id,request_id)` và hash payload cho phép retry cùng bản ghi trả lại đúng attempt, tái sử dụng mã cho payload khác trả 409. Lượt game cũng có request UUID/hash và unique câu hỏi; bản ghi đọc làm bằng chứng game chỉ được dùng một lần. PARENT không xóa hồ sơ đã có đọc/game; ADMIN xóa tài khoản thì FK V8 dọn dữ liệu tương ứng.

7 trò chơi: `LISTEN_CHOOSE`, `PICTURE_READ`, `FIND_LETTER`, `SPELL_WORD`, `LISTEN_REPEAT`, `SECRET`, `MATCH_PAIRS`. SECRET dùng 6 động vật có tiếng kêu; hai trò đọc cần attempt mới của đúng bé/nội dung sau lúc tạo phiên, server xác minh kết quả. Không nhận cờ đúng/sai hoặc điểm thưởng từ client. Phiên hoàn thành mới nhận sao (1/2/3 khi đúng ít nhất 1/3/5 câu), XP = 5 + 5 × số câu đúng; lượt luyện đọc góp 2 XP cho mỗi nội dung/ngày có bản ghi thực. Không thưởng sao chỉ vì ASR nhận ra từ. Thời lượng báo cáo là tổng thời lượng **bản ghi**, không phải tổng thời gian học; bài hoàn thành khi mọi nội dung trong bài có lượt luyện thực, không đồng nghĩa phát âm chuẩn.

V9 bổ sung `reading_activity_sessions` và `summary.studySeconds`: ước lượng tổng thời gian học đang hoạt động, tách khỏi `recordedSeconds`. START chỉ mở phiên, không cộng thời gian; mỗi PULSE/END dùng chênh lệch đồng hồ server, tối đa 30 giây; START/END gửi lại không cộng trùng. Khóa hồ sơ và mốc `credited_until_at` tránh cộng chồng khoảng thời gian khi nhiều tab cùng mở. Frontend chỉ gửi heartbeat 15 giây khi trang hiện và có tương tác gần đây; tab ẩn/đóng gửi END. Server không nhận số giây tùy ý từ client, không cộng XP/sao theo thời gian và không thể xác nhận mức độ tập trung của trẻ từ heartbeat. Chỉ mở trang mà chưa đọc/chơi không khiến hồ sơ bị khóa xóa; FK dọn phiên tương ứng khi hồ sơ được xóa.

## Học số và hoạt động tiếng Việt mở rộng (V10/V11)

V10 tạo `learning_preferences`, `learning_sessions`, `learning_answers`, `learning_progress`; V11 tạo `learning_memory_moves` để lưu chính xác từng lượt lật thẻ và chống gửi lặp. Dùng chung `users/students`, giữ toàn bộ migration V1–V9 và chức năng viết/đọc. Tổng 31 bảng nghiệp vụ, không tính `flyway_schema_history`.

| API | Quyền/chức năng |
| --- | --- |
| `GET /api/learning/numbers?ageBand=3-4` | PARENT: số 0–10/20/100 theo nhóm tuổi 3–4/5–6/6–7 |
| `GET /api/learning/vietnamese` | PARENT: 8 hoạt động và 18 ví dụ âm đầu/vần/đánh vần đã biên soạn |
| `GET/PUT /api/learning/students/{id}/preferences` | PARENT sở hữu: nhóm tuổi, độ khó 1–3, thời lượng gợi ý 5–30 phút/ngày |
| `POST /api/learning/sessions` | PARENT: `studentId,domain,activityType,ageBand,difficulty,requestId` UUID |
| `GET /api/learning/sessions/{id}` | PARENT sở hữu: tiếp tục phiên 5 câu hỏi |
| `POST /api/learning/sessions/{id}/answers` | PARENT sở hữu: `requestId,questionIndex` và `selectedId`/`answer`/`orderedIds`/`pairs` phù hợp |
| `POST /api/learning/sessions/{id}/reveal` | PARENT sở hữu: `requestId,questionIndex,cardId`; server quản lý lật/ghép thẻ |
| `GET /api/learning/students/{id}/summary` | PARENT sở hữu: tiến độ số/tiếng Việt, phần thưởng tổng hợp đọc+hoạt động, thời gian thật, thời lượng gợi ý còn lại |
| `GET /api/learning/students/{id}/history?page=0` | PARENT sở hữu: 20 phiên/trang |
| `POST /api/learning/students/{id}/activity` | Alias heartbeat dùng cùng bộ đếm V9; không tạo thời gian hoặc thưởng từ số giây client gửi |

Số có tên đọc tiếng Việt chính xác 0–100 (`mười lăm`, `hai mươi mốt`, `hai mươi tư`, `một trăm`). Nhóm tuổi giới hạn nội dung, độ khó có thể giảm phạm vi; không tự suy đoán tuổi từ hồ sơ. Liên kết luyện viết số chỉ trả `writingItemId/writingLessonId` nếu có nội dung DIGIT thật từ 0–9 trong DB; số 10 trở lên không được đưa vào model chữ đơn để giả chấm đúng. Nội dung số mà admin đã xóa không được tự seed lại. Tracing không được ghi đúng/sai hoặc thưởng nếu chưa qua model thật.

Domain `NUMBERS` hỗ trợ COUNT, MATCH, COMPARE, ORDER_ASC, ORDER_DESC, LISTEN, MISSING_NUMBER, ADD, SUB và DAILY_CHALLENGE. Nhóm 3–4 chỉ COUNT/LISTEN; nhóm 5–6 thêm MATCH/COMPARE/MISSING_NUMBER; nhóm 6–7 mới mở sắp xếp và cộng/trừ. Catalog trả đúng hoạt động được phép, API từ chối tạo hoạt động ngoài nhóm tuổi. DAILY_CHALLENGE luôn có, nhưng năm câu được chọn theo nhóm tuổi; phiên đã lưu giữ nguyên kế hoạch, không tính lại kết quả cũ. Hình đếm luân phiên quả táo, mèo, hoa và cặp sách, không thay số lượng hay đáp án. Phép cộng/trừ chỉ trong 0–10, không kết quả âm. Server tạo kế hoạch, giữ đáp án, kiểm tra lựa chọn/cặp/sắp xếp, lưu đáp án và tiến độ trong transaction có khóa hồ sơ. Tạo phiên và trả lời đều có UUID/hash chống lặp, cùng UUID cho payload khác trả 409. DAILY_CHALLENGE cố định một phiên cho mỗi bé/domain/ngày server; mở lại không tạo thêm sao.

Domain `VIETNAMESE` hỗ trợ INITIAL_SOUND, RHYME, BLEND, IMAGE_WORD, AUDIO_MEMORY, MISSING_LETTER, MISSING_NUMBER và DAILY_CHALLENGE. `reading/phonics.json` lưu âm đầu/vần/các bước đánh vần, bao gồm tên dấu thanh khi cần; nhận xét chỉ nói về đáp án hoạt động, không tạo điểm âm vị/phát âm bằng PhoWhisper. Thẻ AUDIO_MEMORY ẩn nội dung trước khi lật, giữ cặp đã khớp; hai thẻ chưa khớp được đóng khi lật thẻ tiếp theo. Server chỉ tự hoàn thành câu khi đã ghép đủ; câu có lần nhầm không được tính đúng tuyệt đối. Client không thể gọi `/answers` để tự báo hoàn thành memory. Trò hoàn thành 5 câu mới nhận XP/sao theo cùng quy tắc 5 + 5 × số câu đúng; không thưởng theo thời gian.

`summary.dailyActiveMinutes` lấy từ các phiên heartbeat server của ngày; `recommendedRemainingMinutes` là gợi ý nghỉ/học tiếp theo tùy chọn phụ huynh, không khẳng định đo sự tập trung hay chặn cứng. `practicedItems` là số nội dung/khái niệm đã luyện, không phải tuyên bố trẻ đã thành thạo từng số. Phụ huynh không xóa hồ sơ có phiên học mới; xóa tài khoản ADMIN dọn dữ liệu V10/V11 theo FK cascade.


### Luyện đọc: trạng thái mã lượt và AI bận — 17/12/2026

GET /api/reading/students/{id}/requests/{requestId} kiểm tra đúng hồ sơ, trả SAVED kèm attempt, PENDING nếu process đang xử lý mã đó, hoặc NOT_FOUND. Request trùng đang chạy không gọi speech lần nữa; cùng mã khác payload trả 409. PENDING trong RAM có phạm vi process, không phải queue nhiều instance. Dữ liệu đã lưu vẫn được chống trùng bằng khóa database và transaction.

HTTP 503 do SPEECH_BUSY được controller đọc/speech trả code=SPEECH_BUSY và Retry-After: 2; không đưa error body nội bộ ra web. Frontend tự retry có giãn cách/có hủy và tra kết quả trước khi gửi lại; lỗi khác không bị gán bừa là busy. Lịch sử onlyUnmatched=true lọc trong SQL trước COUNT/LIMIT/OFFSET. Không đổi migration, công thức so sánh, sao/XP hoặc quy tắc hoàn thành.

### Mức khớp âm đầu/vần/thanh của transcript — 17/12/2026

ReadingMatchEvaluator căn chỉnh các tiếng rồi tính phần trăm từ tổng phần khớp/tổng phần; tiếng không có âm đầu không tạo thêm phần âm đầu. Thiếu/thừa tiếng mất điểm toàn bộ phần tương ứng. Chọn đáp án tốt nhất từ acceptedTexts, giữ dấu nguyên âm và tách riêng thanh; phần trăm cắt xuống2 số lẻ, chỉ đủ mọi phần mới correct=true/100.

readingMatch có version được lưu trong comparison_json hiện có; không migration. matched/accuracy legacy tiếp tục dùng cho tiến độ/trò chơi; phần trăm mới và sao trang trí không thay XP/sao thưởng/hoàn thành. JSON cũ đọc được với readingMatch=null, không chấm lại bài cũ. Model vẫn chỉ nhận file audio.

ReadingMatchTests kiểm chó/chó, cho, khó, mèo, thiếu/thừa tiếng, chữ cái, không âm đầu, im lặng/không lời, các mốc49/50/74/75/99/100 và ngăn làm tròn thành100. Kết quả mới:27Java/30E2E/build/lint/bootJar đạt, xem [báo cáo](../KET_QUA_CAI_TIEN_LUYEN_DOC.md).
