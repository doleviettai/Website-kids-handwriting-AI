# Trạng thái và bàn giao

## Mức khớp từng phần và lỗi gửi animal-dog — 17/12/2026

Yêu cầu mới cho phép thêm mức khớp âm đầu/vần/thanh theo transcript, bốn câu động viên và 1–4 sao trang trí; thay cho giới hạn cũ không đổi thang hiển thị, nhưng vẫn giữ sao thưởng, XP, tiến độ và completion. Đã thêm ReadingMatchEvaluator/readingMatch trong comparison_json, không migration; legacy matched/accuracy vẫn giữ cho tiến độ/trò chơi, lịch sử thiếu readingMatch vẫn đọc được và không chấm lại.

Đã tái hiện lỗi thật trên backend8080 cũ: cùng token PARENT/đúng bé, GET requests403 nhưng POST animal-dog200. Nguyên nhân endpoint tra mã mới chưa được process nạp; không phải bằng chứng tab giáo viên ghi đè token. readingSubmission tương thích lỗi403/404/405 ở tra mã bằng cách xác minh /auth/me PARENT và /students có đúng bé trước khi POST cùng UUID; SecurityConfig/auth/client/Workspace không nới hoặc sửa. Đã gửi lại trên Chrome5173→8080 thành công, fixture UUID được dọn. E2E hai tab login giáo viên thật xác nhận sessionStorage phụ huynh không đổi; teacher vẫn403, hồ sơ khác bị chặn.

Mức khớp từ số phần khớp/tổng phần sau căn chỉnh, không ép các mốc25/50/75; tiếng không âm đầu chỉ có vần/thanh, phần thừa/thiếu bị phạt. Chó/cho và chó/khó66,66%; chó/mèo0; đúng100 mới ghi Đọc đúng. Chọn mức động viên bằng số đếm nguyên, phần trăm cắt xuống2 số lẻ để lỗi không bị làm tròn thành100. Không có lời/lỗi hệ thống không chấm0. Giữ ghi chú đây là cấu trúc lời máy nghe được, không phải điểm phát âm.

27Java/build/lint/bootJar đạt; kết quả E2E cuối và trạng thái runtime ghi trong [KET_QUA_CAI_TIEN_LUYEN_DOC.md](../KET_QUA_CAI_TIEN_LUYEN_DOC.md). Chưa micro/điện thoại thật/đánh giá giọng trẻ. Không commit/push hoặc đổi checkpoint/migration; giữ các thay đổi chưa commit có trước.


## Ổn định riêng luyện đọc — 17/12/2026

- Yêu cầu hiện tại chỉ cho cải tiến luyện đọc; không commit/push, không sửa chức năng khác, không đổi cách chấm/XP/sao/hoàn thành hoặc V8/V9. Các chỉ dẫn đồng bộ Git lịch sử bên dưới không tự cấp quyền commit ở lượt này.
- Baseline: 12/12 Java đạt, build/lint đạt; AI/test speech import lỗi do venv thiếu cv2 rồi onnxruntime (đã có trong requirements). E2E 11/17 đạt: ba lỗi phụ thuộc AI, ba test audio lệch nguồn hiện tại. Cài lại đúng hai dependency thiếu trong venv, không sửa main.py/code chức năng khác hoặc checkpoint.
- Đã sửa: ưu tiên bản thu người thật trong readingAudio; tra GET /reading/students/{id}/requests/{requestId}, chặn trùng đang suy luận trong process; SPEECH_BUSY có mã/Retry-After; retry 2/4/8 giây có hủy; giữ mã/hash trong sessionStorage theo bài/phiên câu, không lưu audio ở đó; lọc lịch sử backend trước phân trang; lỗi micro rõ hơn, có MP4/AAC, thông báo tự dừng 30 giây; nhãn so khớp lời máy nghe thay vì chấm phát âm.
- Công cụ mới: complete_reading_samples.py tạo học liệu TTS thật còn thiếu và reading-review.html/json; evaluate_reading_asr.py đo WER/tỉ lệ câu khớp trên audio/lời chép thật, có hướng dẫn và 5 test thuật toán. Không có dữ liệu giọng trẻ, không báo số accuracy.
- Kiểm tra cuối: **16/16 Java, 23/23 speech, 24/24 E2E đọc (một lượt), 5/5 test thuật toán; build/lint đạt**. Đã xem ảnh kết quả và practice 390px. Test mất phản hồi dùng WAV thật/UUID trình duyệt để khắc phục Playwright route.fetch thiếu binary; chỉ giả nhánh lỗi, không giả transcript thành công. Test tự dừng dùng đồng hồ JS giả sau khi native recorder đã tạo byte.
- DB kiểm thử riêng trên MySQL8.4.4, V1–V12 đã có sẵn trong source; không áp migration lên database ứng dụng, không thêm/sửa migration. Bộ phát audio là phần dùng chung bắt buộc đổi thứ tự; không sửa API client/exception handler chung hoặc code chức năng khác. Giữ file Story chưa commit của người dùng.
- Số mẫu trước/sau, nguồn, danh sách file mới, phần còn thiếu và checklist thiết bị thật ở [KET_QUA_CAI_TIEN_LUYEN_DOC.md](../KET_QUA_CAI_TIEN_LUYEN_DOC.md); [BAO_CAO_LUYEN_DOC.md](../BAO_CAO_LUYEN_DOC.md) cập nhật theo code. Mẫu TTS cần con người nghe duyệt; metadata/hashes không chứng minh phát âm chuẩn.


## Đồng bộ nguyenvanhoang đã test vào master — 17/12/2026

- Người dùng xác nhận đã test xong và yêu cầu đồng bộ nguyenvanhoang vào master. Đã fetch origin; master trước merge là e591b64, phần code Hoàng mới nhất là2efa83c. Yêu cầu hiện tại cho phép hoàn tất commit merge và push master, thay cho quy tắc không tự commit của các lượt chỉ khảo sát trước.
- Giữ hai file ghi chú sửa cv2 đang thay đổi bằng commit tài liệu b20cc52 trên nhánh nguồn; không đưa secret/venv/checkpoint riêng vào commit. Tạo backup/master-before-hoang-sync-20261217 và backup/nguyenvanhoang-before-sync-20261217 trước khi thao tác.
- Merge nguyenvanhoang vào master; hai tài liệu PROJECT_CONTEXT/STATUS xung đột, đã gộp giữ toàn bộ dòng nội dung cả hai phía và kiểm tra không còn marker. Code và audio được giữ theo bản Hoàng người dùng đã test; các báo cáo/DBML đã có trong master được giữ.
- Code có V12 thêm index story trên learning_sessions, không tạo bảng. Trong lượt đồng bộ Git này không khởi động backend hoặc chạy migration trên database người dùng; không tự tải model PhoWhisper hoặc gọi Groq.
- Kiểm tra sau gộp: `gradlew compileTestJava bootJar`, frontend `npm run build` và `npm run lint` đều đạt; không chạy lại toàn bộ unit/E2E vì người dùng đã xác nhận test. Đối chiếu159file nhập từ nhánh Hoàng giữ nguyên nội dung; báo cáoDOCX/MD và haiDBML có sẵn trong master được giữ nguyên. Không còn conflictmarker trong hai tài liệu, diffcheck đạt.
- Hoàn tất merge bằng commit có hai nhánh cha và đồng bộ master bằng push bình thường theo yêu cầu. Commit/PUSH được kiểm tra qua SHA trên GitHub và quan hệ ancestor của nguyenvanhoang; trạng thái thực tế xem `git log`/`git status`. Không force-push/reset/rebase, không push thay nhánh nguồn của Hoàng. Các kết quả readiness/cv2/PhoWhisper ở mục riêng bên dưới vẫn giữ đúng giới hạn đã kiểm tra.

## Đồng bộ master sau push non-fast-forward — 17/12/2026

- Người dùng đã tạo commit local `3061add` gồm báo cáo, phân tích hệ thống và DBML; push bị từ chối vì origin/master có2commit `5261b1e`/`a3b4d94` chưa có trong local. Đã fetch và tạo nhánh dự phòng `backup/master-before-sync-3061add` trước khi merge.
- Gộp origin/master bằng merge không tự commit; chỉ STATUS.md xung đột. Giữ cả phần phân tích ngày06/12 và phần chấm bài AI từ remote; dọn các marker conflict cũ có phía incoming rỗng, không bỏ nội dung lịch sử. Đối chiếu từng dòng không phải marker ở stage2/stage3 xác nhận đều còn.
- Code remote bổ sung chấm ảnh bài tập (ONNX và Groq tùy chế độ), upload/chụp ảnh từ giáo viên, ràng buộc lớp/khối, xuất dataset và làm mới thông báo. Đây là cập nhật được nhập từ remote, chưa phải xác nhận model/camera/API ngoài chạy trên máy này. Những mô tả chấm ảnh còn chờ trong tài liệu cũ là mốc trước cập nhật.
- Kiểm tra hoàn tất: `gradlew compileTestJava bootJar` đạt (chỉ biên dịch code/test và đóng JAR, không chạy test); frontend `npm run build` và `npm run lint` đạt. Đối chiếu hash/nội dung xác nhận hai DOCX, báo cáoMD, SYSTEM_ANALYSIS và haiDBML từ3061add giữ nguyên. Chỉ bỏ dòng trống cuối file Python preprocessing.py do remote mang vào để `git diff --check` sạch, không đổi logic.
- Đã stage toàn bộ kết quả merge và tài liệu cập nhật; không còn unmerged entry hoặc markerconflict trong STATUS.md. Không khởi động server, gửi ảnh đến AI, sửa database hoặc tự commit/push. Người dùng hoàn tất `git commit --no-edit` và `git push origin master`. Master local giữ lịch sử3061add, không force-push/rebase/reset; nhánh backup/master-before-sync-3061add trỏ tới commit trước merge.

## Phân tích hệ thống, xuất DBML cho dbdiagram — 06/12/2026

- Phạm vi: yêu cầu phân tích hệ thống hiện tại và viết code DBML để người dùng tự kiểm tra các đường nối. Đã đọc memory/schema tham chiếu, migration V1–V11, controller/entity/service và metadata database; không triển khai thêm chức năng.
- MySQL local8.0.16/kids_handwriting hiện đủV1–V11success,31bảng nghiệp vụ/247cột/78indexgồmPK/41FK; bảng kỹ thuật flyway_schema_history không nằm trong diagram. Đây là metadata kiểm tra ngày06/12, thay thế trạng thái9migration trong mục bàn giao01/12.
- Viết lại `database.dbml` theo schema thật: cập nhật lời mời parent_email/invited_by, ảnh storage_path/content_type/file_size, index ảnh không unique, ghi chú lớp30/300, description TEXT, bỏ graded_at không có thật. Ghi rõ enum/PK/FK/unique/nullable/default và41quytắcxóa(11CASCADE,30NOACTION). Có7nhómbảng và chú giải tiếng Việt.
- Thêm `database-overview.dbml`:31bảng/69cộtkhóa/41FK/7nhóm để xem quan hệ gọn; không dùng làm migration. Thêm `SYSTEM_ANALYSIS.md`: kiến trúc, vai trò,7nhóm, bội số, Mermaid trung tâm, luồng lưu viết/đọc/bài tập/học số, các mãJSONkhôngFK và hướng dẫn dán vào dbdiagram/copy clipboard.
- Kiểm tra @dbml/core13.1.0: parse cả2filePASS; bản đầy đủ so khớp metadata đủ31bảng/247cột,kiểuenum,PK,78index/unique,nullable,default,auto_increment,41FK/delete/update; MySQL exportPASS nhưng không thực thi. Chỉ cài parser và lưu metadata vào backend/build/dbdiagram-review bị Git bỏ qua; không đổi package runtime.
- Không chạy ứng dụng/testbackend/AI/E2E do chỉ đổi tài liệu; chưa QA bố cục trên website dbdiagram. Không truy vấn dữ liệu cá nhân/ảnh/bài viết, không sửa database/migration, không commit/push/pull/merge. Các file báo cáo untracked và marker conflict có sẵn phía dưới được giữ nguyên, không xử lý ngoài phạm vi.

## Sửa AI server thiếu cv2 sau lấy nhánh nguyenvanhoang — 17/12/2026

- Người dùng chạy Uvicorn gặp ModuleNotFoundError cv2 từ homework_grader.loader. Repo đang ở nguyenvanhoang, working tree sạch khi bắt đầu. requirements.txt đã khai báo đúng; venv Python3.12.10 thiếu opencv-python-headless, onnxruntime và python-multipart.
- Đã dry-run kiểm tra resolver rồi cài vào đúng ai-server/.venv bằng `python -m pip install --upgrade-strategy only-if-needed -r requirements.txt`: bổ sung opencv-python-headless4.14.0.94, onnxruntime1.32.0, python-multipart0.0.34; TensorFlow2.21.0/Keras3.15.1/Numpy2.5.5 giữ nguyên. Không cần python-dotenv hoặc Groq SDK vì code đọc .env/gọi HTTP bằng thư viện chuẩn.
- Kiểm tra: pip check đạt; import cv2/onnxruntime/python_multipart/main đạt. Uvicorn trên cổng thử18000 startup complete; /health HTTP200, ba task viết ready; /api/homework/health HTTP200, tier1Loaded/tier2bLoaded/ready true. Groq chưa cấu hình; chưa gọi dịch vụ ngoài hoặc gửi ảnh để chấm.
- /speech/health trả unavailable/SPEECH_MODEL_MISSING: bộ model/phowhisper-vivos-final-clean không có đủ config/checkpoint/tokenizer tại máy này. Đây là giới hạn riêng của học đọc, không phải startup còn lỗi cv2. Không tự tải model hoặc train/cài cả stack speech ngoài phạm vi.
- Thêm hướng dẫn cập nhật venv sau git pull trong ai-server/README.md. Không sửa logic model, requirements, Java/frontend/database hoặc commit/push. Không chạy lại toàn bộ unit/E2E; đây là kiểm tra dependency/import/HTTP readiness. Server thử được dừng trước bàn giao để người dùng chạy cổng8000.

## Âm thanh và chuỗi đánh vần đủ thanh — 17/12/2026

- Theo yêu cầu bổ sung: BA bờ-a-ba; MẸ mờ-e-me-nặng-mẹ; BÉ bờ-e-be-sắc-bé; CÁ cờ-a-ca-sắc-cá; NHÀ nhờ-a-nha-huyền-nhà. Catalog có tiếng nền/thanh/chuỗi biên soạn; vần tắc có khai báo riêng.
- Giữ Edge TTS/Hoài My và controller chung. Đủ 18 từ/36 mục, 55 đoạn dùng chung, sáu mẫu thanh. Bản phát PCM WAV, cache nguồn/hash/provenance; xử lý im lặng bằng RMS, giữ interval từ cuối. Không dùng timer cắt lời nói.
- Engine giải mã trước, chuyển bằng ended; Chrome đo nghỉ 172–248 ms. Bốn nút/tô sáng trên thẻ cũ, BLEND dùng chung, chống chồng/pending, pause/resume/replay, lỗi tải/fallback rõ. Tương thích catalog cũ; cần restart backend để API dùng đầy đủ catalog mới.
- Kiểm tra: frontend build/lint đạt; 7 Python, 3 Java catalog/bootJar, 11 Chrome E2E đạt (1 đo chuỗi + 9 luồng + 1 hồi quy stalled khi còn bộ đệm). Verify đủ file/hash/chuỗi/sáu thanh, không clipping. ASR fixture vẫn HTTP200/MÈO. Không đổi ASR/checkpoint/migration/DB, không train hoặc sửa dự án ngoài, không commit/push.
- **Giới hạn:** chưa nghe duyệt ngữ âm bằng người chuyên môn/loa/điện thoại thật; chưa Safari/iOS/Android/micro vật lý. Chẩn đoán ASR từ đơn trước/sau MP3 cho mẹ=MỀ, bé=ĐE không dùng để kết luận nguồn đúng/sai hoặc chấm phát âm. Không tuyên bố “mẹ đúng thanh nặng” đã nghiệm thu chỉ từ test kỹ thuật.
- Nguồn/audio trước-sau/file sửa/lệnh tạo và giới hạn: [TTS_ACCEPTANCE.md](TTS_ACCEPTANCE.md). Nghe thử /phonics-audio/preview.html; số liệu ở frontend/public/phonics-audio/quality-report.json. Đã dọn file trung gian do lượt này tạo. Không chạy lại toàn bộ test cũ hoặc đối chiếu DB thật trong lượt chỉ sửa catalog/âm thanh.

- Vite kiểm thử cổng 15173 đã dừng trước bàn giao; không dừng các server người dùng đang chạy.

## Tải ảnh / chụp hình khi AI chấm nhanh cho bé chưa có ảnh — 02/12/2026

- **`backend` (Spring Boot)**:
  - Thêm API giáo viên tải ảnh bài làm cho học sinh `POST /api/teacher/homework/{batchId}/enrollments/{eid}/pages` (`HomeworkController.java`, `HomeworkService.uploadHomeworkPagesByTeacher`), dùng chung logic kiểm tra JPG/PNG tối đa 10 trang / 10 MB mỗi ảnh và ràng buộc quyền `TEACHER` sở hữu lớp/đợt bài tập.
  - Bổ sung test `teacherCanUploadHomeworkPagesForUnsubmittedStudentAndParentCannotCallTeacherEndpoint`, `studentCannotJoinOrRequestClassroomWithMismatchedGradeLevel` và `teacherAndParentGradeChangeAndDeleteConstraintsAreEnforced` trong `HomeworkApiTests.java`.
  - Siết chặt toàn bộ ràng buộc liên kết Giáo viên ↔ Phụ huynh/Học sinh:
    - Kiểm tra khớp khối lớp (`student.gradeLevel == classroom.gradeLevel`) ở cả 5 điểm: phụ huynh xin vào lớp (`requestJoin`), chấp nhận lời mời (`respondInvitation`), nhập mã lớp (`joinClassroom`), giáo viên duyệt yêu cầu (`reviewJoinRequest`), và giáo viên thêm/nhập CSV học sinh trùng tên (`buildEnrollment`).
    - Chặn đổi khối lớp (`409 Conflict`) khi lớp đã có học sinh/yêu cầu chờ duyệt (`TeacherService.updateClassroom`) hoặc khi bé đang tham gia lớp/có yêu cầu chờ duyệt khác khối (`StudentService.update`).
    - Kiểm tra email đích là tài khoản `PARENT` tồn tại khi giáo viên gửi lời mời (`inviteParent`).
    - Khi xóa hồ sơ bé (`StudentService.delete`): kiểm tra thêm `student_evaluations` (chặn xóa nếu đã có đánh giá lớp học) và dọn `classroom_join_requests` trước khi xóa `students` để tránh lỗi khóa ngoại FK.
    - Dọn file ảnh vật lý `uploads/homework/` qua `HomeworkStorageService.deleteQuietly` khi giáo viên gỡ học sinh, xóa đợt chấm hoặc xóa lớp.
    - Tối ưu chấm AI theo đúng thao tác giáo viên (giữ nguyên 100% độ chính xác model): chỉ chạy AI khi giáo viên bấm **Chấm nhanh bằng AI** hoặc **AI chấm nhanh** trong trang chấm bài (không tự động chấm trước khi phụ huynh nộp); `aiGradeAll(..., force=false)` bỏ qua các bài đã có `ai_metrics_json` trừ khi truyền `force=true`.
- **`frontend` (React/Vite)**:
  - Trong `TeacherHomeworkPage.tsx`, khi bấm **AI chấm nhanh** trên thẻ học sinh chưa có ảnh (`row.pages.length === 0`), mở modal `MissingImageAiModal` cung cấp 2 lựa chọn: **Tải hình ảnh lên** (chọn một hoặc nhiều ảnh JPG/PNG) và **Chụp hình** (mở camera trực tiếp qua `getUserMedia`, chụp từng trang ra JPEG và tự tắt stream khi đóng/gửi).
  - Sau khi chọn/chụp ảnh, bấm **Tải ảnh & AI chấm ngay** sẽ tải ảnh lên server rồi gọi `POST /api/teacher/homework/{batchId}/enrollments/{eid}/ai-grade`; nếu ảnh đã lưu nhưng AI lỗi thì hỗ trợ thử chấm AI lại mà không tải trùng ảnh.
  - Bổ sung kiểu dáng cho modal chọn ảnh/camera tại `frontend/src/ConnectedApp.css`.
  - Bỏ nút và modal **Chấm bài tại lớp** (`NewBatchModal`) trùng lặp trong `TeacherClassroomPage.tsx`, gộp tiêu đề/mô tả về **Bài tập về nhà**.
  - Trong `ParentClassroomPage.tsx`: hiển thị thông báo thành công/lỗi ngay bên dưới form **Vào lớp bằng mã** (phân biệt mới vào lớp hay bé đã ở trong lớp rồi); kiểm tra khối lớp của bé khi tìm lớp và nhận lời mời (hiển thị nút vô hiệu hóa **Lớp không phù hợp với bé** nếu khác khối, **Đã xin vào · Chờ cô duyệt** nếu đã gửi yêu cầu, **Bé đang học lớp này** nếu đã tham gia).
  - Trong `StudentsPage.tsx`: hiển thị rõ khối lớp của bé trong lời nhắc modal nhập mã lớp (`JoinClassroomModal`); đồng bộ 2 chiều giữa **Năm sinh** và **Cấp học** (Mẫu giáo ↔ Lớp 5 theo tuổi quy định) trong form thêm/sửa hồ sơ bé (`StudentEditor`).
  - Tăng timeout riêng cho API chấm AI trong `TeacherHomeworkPage.tsx` (`120s` cho 1 bài, tối thiểu `180s` hoặc `30s/bài` cho chấm cả lớp), tách thông báo timeout `ECONNABORTED` trong `api/client.ts` và đơn giản hóa nội dung modal chấm AI sang ngôn ngữ thân thiện với giáo viên (bỏ thuật ngữ ONNX/Groq Vision).
  - Nâng cấp `AiBatchGradeModal` trong `TeacherHomeworkPage.tsx`: mặc định bỏ qua bài giáo viên đã tự chấm hoặc đã chấm trước đó (có tùy chọn chấm lại), chấm từng bài với thanh tiến độ trực tiếp và tự làm mới nền (`detail.refresh()`) sau mỗi bài + khi quay lại tab. Chấm nền `@Async` ở `HomeworkService` chỉ lưu cache ẩn trong `ai_metrics_json` (chưa hiển thị và chưa điền điểm); khi giáo viên bấm **AI chấm nhanh** / **Chấm nhanh bằng AI**, các bài chưa chấm sẽ áp dụng ngay từ cache (gần như tức thì) và trừ ra các bài giáo viên đã tự chấm.
  - Rút gọn `HomeworkAiSummary.tsx`: chỉ hiển thị điểm gợi ý/xếp loại, các ô điểm trình bày & nội dung viết văn/chính tả và chip lỗi ngắn gọn; bỏ khối trích xuất văn bản AI đọc (`transcribed_text`), danh sách lỗi chi tiết và nhận xét trùng lặp.
  - Thêm chức năng thu thập & xuất dataset từ các bài giáo viên chấm có ảnh: `HomeworkDatasetService` tự động lưu ảnh ẩn danh + file nhãn JSON/JSONL vào `uploads/homework-dataset/` khi giáo viên bấm **Lưu điểm**, kèm API `GET /api/admin/homework-dataset/summary` & `/export` (`.zip` gồm `images/`, `labels/`, `labels.jsonl`, `labels.csv`) và mục tải dataset trên `AdminPage.tsx`. Nâng cấp `AiBatchGradeModal` tự bỏ qua bài đã có kết quả AI (kèm tùy chọn tick chấm lại), chấm từng học sinh kèm thanh tiến độ trực tiếp và làm mới thẻ bài nền ngay khi từng em xong.
  - Thêm `refresh()` làm mới nền không nháy loading trong `useResource.ts`; `ParentClassroomPage.tsx` tự động làm mới bài tập/lời mời/lớp khi quay lại tab (`focus`/`visibilitychange`), định kỳ 15s khi tab đang mở và ngay khi bấm thông báo bài tập/lời mời từ `NotificationBell`/`NotificationsPage` (kèm tự chuyển sang đúng hồ sơ bé `studentId` nếu cần). `useNotifications.ts` giảm chu kỳ kiểm tra thông báo từ 60s xuống 15s.
- **Kiểm tra**:
  - Frontend: `npm run build` (`tsc -b && vite build`) và `npm run lint` đạt (0 lỗi).
  - Backend: `.\gradlew.bat test --tests com.example.backend.HomeworkApiTests --tests com.example.backend.TeacherApiTests --tests com.example.backend.AdminUserApiTests` đạt (`BUILD SUCCESSFUL`).
  - Giới hạn: chưa kiểm thử camera vật lý trực tiếp trên trình duyệt hoặc chạy lại toàn bộ bộ test/E2E.

## Tích hợp AI Chấm vở ô ly & Bài tập về nhà (Pha 3) — 02/12/2026

- **`ai-server` (FastAPI)**:
  - Copy chỉ runtime sạch từ `D:\namoadidaphat\Ai_Kid_2` sang `ai-server/app/homework_grader/` và 4 file ONNX+manifest sang `ai-server/model/homework_onnx/` (~18 MB, không sửa repo nguồn, không cài PyTorch).
  - Copy `GROQ_API_KEY` & `GROQ_VISION_MODEL=qwen/qwen3.8-27b` vào `ai-server/.env` (đã nằm trong `.gitignore`, không lộ sang frontend/backend).
  - Singleton `homework_grader` nạp 1 lần lúc FastAPI startup (`lifespan`); thêm `/api/homework/health` và `POST /api/homework/grade` (1–10 ảnh multipart, giới hạn body 55 MB, giữ nguyên toàn bộ endpoint cũ `/health`, `/recognize`, `/analyze`, `/speech/transcribe`).
  - Kiểm chứng thực tế trên ảnh thật từ `Ai_Kid_2`:
    - Lớp 1 (`LOP_1`, `AUTO`): chạy 100% ONNX (~3.5s, `content_grading.enabled = false`, `direction_score = null`, `stroke_order_score = null`).
    - Lớp 3 (`LOP_3`, `AUTO` + `essay_prompt`): chạy song song ONNX + Groq Vision `qwen/qwen3.8-27b` (~2.6s), trả đủ `transcribed_text`, 4 tiêu chí `rubric`, `spelling_errors`, `suggested_score` và lời phê tiếng Việt.
- **`backend` (Spring Boot)**:
  - Thêm `HomeworkAiClient` / `HttpHomeworkAiClient` gọi multipart `POST ${app.ai.base-url}/api/homework/grade`.
  - Thêm 2 API giáo viên: `POST /api/teacher/homework/{batchId}/enrollments/{eid}/ai-grade` và `POST /api/teacher/homework/{batchId}/ai-grade-all`.
  - Tự map khối lớp (`MAU_GIAO..LOP_5`), ghép tiêu đề + đề bài + ghi chú thành `essay_prompt`, gửi `content_mode = AUTO`, lưu điểm/xếp loại/lời phê/JSON chi tiết vào `student_evaluations.ai_metrics_json` (không sửa `V1..V7`, không cần migration mới).
  - Kiểm tra: `.\gradlew.bat test` với JDK 21 trên MySQL thật **BUILD SUCCESSFUL**.
- **`frontend` (React/Vite)**:
  - Tạo `HomeworkAiSummary.tsx` hiển thị điểm gợi ý `/10`, xếp loại, 5 chỉ số Trình bày/Nét chữ/Thẳng hàng/Đều cỡ/Tẩy xóa, chip lỗi, và khối `content_grading` (`transcribed_text`, 4 tiêu chí `Đúng đề / Chính tả / Diễn đạt / Cảm xúc`, danh sách `spelling_errors`).
  - Nối 2 nút **Chấm nhanh bằng AI** (cả lớp & từng học sinh) trong `TeacherHomeworkPage.tsx` và hiển thị phân tích AI đã công bố trong `ParentClassroomPage.tsx`.
  - Kiểm tra: `npm run build` (`tsc -b && vite build`) và `npm run lint` đạt (0 lỗi, 0 cảnh báo).

Cập nhật cuối **01/12/2026**: đã nhập commit d3d2569 trên nhánh sync/nguyenvanhoang-d3d2569; frontend build/lint và15test backend liên quan đạt trên database thử. Database ứng dụng vẫn V1–V9. Các kết quả46test/E2E bên dưới thuộc từng lượt lịch sử được ghi rõ.

## Rẽ nhánh và nhập commit nguyenvanhoang d3d2569 — 01/12/2026

- Yêu cầu rõ của người dùng: tạo nhánh và kéo commit `d3d2569e1d257965cd59b11bc4c5cd99cdeaa6f9`. Đã fetch origin, xác nhận commit thuộc origin/nguyenvanhoang, parent d637891 đã có trong master.
- Tạo `sync/nguyenvanhoang-d3d2569` từ master c43eb2e, merge đúng commit bằng `716a70e`. Chỉ STATUS.md xung đột; giữ nội dung lịch sử local và phần nâng cấp từ Hoàng. Commit merge là thao tác nhập commit theo yêu cầu mới của người dùng; không commit các tài liệu đang sửa sẵn, không push hoặc thay đổi master.
- Ba file đang sửa trước lượt này (backend/README.md, PROJECT_CONTEXT.md, STATUS.md) đã được stash tạm và apply lại sau merge; đối chiếu từng dòng thêm của stash xác nhận còn đầy đủ, đã drop đúng stash do lượt này tạo. Giữ nguyên file local/model/credential.
- Code nguồn bổ sung audio player, lộ trình số, hoạt động Tiếng Việt nâng cao, file giọng đọc và V10–V11. Chưa tự chỉnh sửa chức năng hoặc tạo lại âm thanh trong lượt nhập code.
- Kiểm tra: frontend `npm run build` / `npm run lint` đạt; Java compile/bootJar và **15/15** test NumberLearningApiTests + AdvancedLearningApiTests + DemoSeedMigrationTests đạt trên schema UUID riêng. Migrate V1–V11 trên schema thử thành công; đã dọn root schema và schema con của test, không còn schema thử. Không chạy toàn bộ Java/AI/E2E; không coi số liệu QA nhập từ nhánh nguồn là kết quả kiểm lại local.
- Database ứng dụng không đổi: vẫn9migration success, V7 checksum260872067. V10–V11 mới nằm trong code, sẽ được Flyway áp khi chạy backend với database đó. `git diff --check` đạt; chỉ các tài liệu trước đó và ghi chú bàn giao này còn chưa commit.

## Sửa backend checksum V7 sau merge — 01/12/2026

- Log startup mới khớp database: V7 applied1069116084/resolved260872067. Đã đối chiếu `git diff 64bc5ce HEAD -- V7...sql` và tính checksum từ bytes nguồn theo CRC32 từng dòng; khác biệt chỉ bốn cột VARCHAR trong bảng tạm có thêm collation giống default bảng.
- Local MySQL8.0.16, schema kids_handwriting, V1–V7 success trước sửa. Đã backup trước tại `backend/build/migration-backups/` (Git ignore); cập nhật đúng một hàng V7 với điều kiện version/script/success/checksum cũ, transaction. So sánh V1–V6 trước/sau giống hệt, không chạy lại seed hoặc sửa bảng nghiệp vụ. Không ghi mật khẩu/token/dữ liệu trẻ vào tài liệu.
- Không sửa Java, checkpoint, frontend hoặc nội dung migration. Đã thêm hướng dẫn SQL có điều kiện đúng cặp checksum trong backend/README.md; không bật tự repair hoặc bỏ validation.
- Kiểm tra hoàn tất: `gradlew test bootJar` đạt **46/46**, 0 failure/error/skip. Flyway validate và migrate V8–V9 thành công trên local, đủ9migration success/26bảng nghiệp vụ. JAR mới khởi động cổng thử18080, `GET /api/system/health` HTTP200/status UP; đã dừng server thử, người dùng chạy lại IDE8080. Không sửa cổng hoặc dừng tiến trình IDE của người dùng.
- Đối chiếu số lượng trước/sau: users/students/lessons/writing_items/submissions/classroom_enrollments giữ nguyên; checksum V1–V6 không đổi. Không còn schema test UUID. Backup nằm trong thư mục build bị Git bỏ qua, không commit/push. Chưa chạy lại AI/frontend/E2E vì lượt này chỉ sửa metadata Flyway và tài liệu.

## Xử lý conflict khi merge origin/master — 01/12/2026

- Người dùng đã commit bản sửa backend `64bc5ce`, đăng nhập lại GitHub và tự chạy merge origin/master. Hai file xung đột là PROJECT_CONTEXT.md/STATUS.md; đã hợp nhất cả hai phía, giữ nội dung sửa V7 và toàn bộ bàn giao module đọc, không chọn bỏ một bên.
- Code/backend/AI/frontend mới là phần Git đã tự gộp. Phát hiện test demo local vẫn kỳ vọng7migration nhưng catalog mới có9; thêm target7 cho `DemoSeedMigrationTests` để giữ đúng phạm vi kiểm thử dữ liệu mẫu V7. Không đổi tính năng đọc/viết.
- Các số liệu test/môi trường/server QA ở các mục nhập từ nhánh nguồn là kết quả trước merge, chưa phải xác nhận trên máy hiện tại. V7 tự gộp khác checksum cả hai phiên bản cha; chưa sửa database/history trong lượt giải quyết Git. Cần kiểm tra checksum trước khi chạy backend dùng database đã migrate V7.
- Kiểm tra sau gộp: code/test Java biên dịch được; `gradlew test --tests com.example.backend.DemoSeedMigrationTests` đạt2/2 trên root schema UUID riêng, không dùng database ứng dụng. Root schema đã migrate V1–V9; hai schema trong test kiểm tra V1–V7 trên ai_ci/as_cs. Đã dọn root schema và các schema test. Không chạy lại toàn bộ Java/AI/frontend/E2E, không dùng kết quả nhánh nguồn để khẳng định runtime local đã hoạt động.
- Đối chiếu với stage2/stage3 xác nhận toàn bộ phần lịch sử xung đột của cả hai phía được giữ nguyên; không còn marker và `git diff --check` đạt. Stage hai tài liệu và điều chỉnh target của test; không tự commit/push, hướng dẫn người dùng `git commit --no-edit` rồi `git push -u origin master` theo quy tắc Workspace bên dưới.

## Nâng cấp giọng đọc, Vương quốc số và học nâng cao — 01/12/2026 (đã nghiệm thu phần QA hiện có)

- Đã đọc trạng thái/source, giữ phần đã hoàn thành và không thiết kế lại website. Thứ tự: sửa audio → học số → hoạt động nâng cao; các mốc chặng được ghi tại đây, chưa tuyên bố toàn bộ hoàn thành trước khi đủ kiểm thử.
- **Chặng 1 audio:** kiểm tra đủ8MP3 cũ:0,968–1,053giây, decode hữu hạn, đuôi còn dữ liệu nhưng không có bằng chứng cắt bởiplayer đối với từ ngắn. Player trước phát1x và có timeoutdừng. Đã bỏ timeoutkếtthúc, chỉ statusended khi nhận ended/onend thực; thêm ReadingAudioPlayer với pause/resume/replay/progressthật/seek và rate0,88x mặc định giữpitch. TTS hỗ trợ pitch1,08, ưu tiên voiceViệtFemaleHoàiMy nếu có. Không đổiPhoWhisper hoặc model viết.
- Thêm `requirements-learning-audio.txt` ghim edge-tts7.4.2 dùng tạo học liệu ngoài runtime, cùng dependency tối thiểu đã cài vào venv. Chỉ gửi văn bản học liệu công khai; không gửi bản ghi/hồ sơ/token. `tools/generate_learning_voice.py` chỉ lưu khi providerstream đầy đủ+wordboundary bao phủ toàncâu+decodeallframes; thêm0,25sđầu/0,45scuối, khôngcắtnguồn. Metadata ghi rõ synthesized=true, Femalevi-VN-HoaiMyNeural,pitch+4Hz; khônggọi đây làgiọngngườithậthoặcCC0.
- Đã tạo và Chrome phát đủ8từ/câu ưu tiên mèo,bò,chim,chó,cá,quảtáo,bônghoa,Conmèođangnằmngủ; fileword2,572s,câu2,98s (nguồn1,872/2,28s+các khoảngnghỉ). TestUIthực8nútnghethửxácnhận khôngautoplay,rate0,88,thờigianpháttăng,đếnsựkiệnendedvịtríbằngduration. **1/1testfemalepriorityPASS27s**; bộ9testcontrols/mute/micPASS21,5s trướcđó.
- ASRkiểmchấtlượng nguồn8file: nhậnđúng CHÓ,QUẢTÁO,BÔNGHOA,CONMÈOĐANGNẰMNGỦ; một số từđơn ra MỀ/BỜ/CHIÊM/CÁC. Giữbằngchứng này, không suyra ASRkhác làđánhgiáâmvịchuẩn, khôngbáomọi từđềuđúnggiáodục. Cầnngườilớn/ngườichuyênmôn nghethẩmđịnh; trọngsố khôngđổi.
- Chặng2backendNumbers đã **50/50Javatest+bootJarPASS**, V10 compatible tạo preferences/sessions/answers/progress, số0–100 và9hoạtđộng cóđápánserver. Chặng3backendAdvanced sauđó **56/56Javatest+bootJarPASS**, V11 memoryledger,18vídụphonics,8hoạtđộng gồmtrueflipmemory/dailychallenge. KhôngsửaV1–V9 hoặcresetdata.
- Frontend numbers/advanced đã có; sửa lỗi thông báo lưu bị unmount, alt ảnh lựa chọn lặp và tràn ngang phần vần. Kiểm tra cuối: `npm run build` và `npm run lint` đạt; `node e2e/run-local-suite.cjs e2e/learning.spec.ts` đạt **5/5 E2E** trong 52,6 giây. Năm bài bao phủ cấu hình số theo tuổi và 4 viewport, 9 hoạt động số với đáp án/phần thưởng server, 7 hoạt động phonics/thử thách hằng ngày, 5 vòng memory, responsive/navigation và hồi quy mở khu luyện viết. Harness đã xóa admin UUID tạm và fixture tự dọn gia đình UUID; dữ liệu tài khoản có sẵn không bị đụng đến.

Cập nhật cuối **01/12/2026**: bổ sung âm đọc mẫu local và sửa vòng đời âm thanh/micro; **21/21 E2E đạt**. Module đọc/viết dùng chung hệ thống như trước. Báo cáo file/route/API, kết quả và giới hạn tại [READING_ACCEPTANCE.md](READING_ACCEPTANCE.md).

## Chặng âm đọc mẫu và ổn định âm thanh — 01/12/2026

- Đọc lại AGENTS, Agent/Skill luyện đọc, bộ nhớ và source. Tiếp tục phần còn thiếu, giữ PhoWhisper, backend, schema và các thay đổi sẵn có.
- Thêm `frontend/src/audio/readingAudio.ts`: bộ điều khiển dùng chung, ưu tiên MP3 local theo văn bản NFC khớp chính xác. Nếu chưa có hoặc không phát được thì tìm giọng TTS Việt; thiếu cả hai nguồn sẽ báo rõ. Không lấy âm khác hoặc từ ví dụ thay tên chữ.
- Thêm **8 MP3 giọng người thật CC0** tại `frontend/public/reading-samples/`: ba, bò, chim, chó, cá, giày, hoa, mèo; tổng **68.512 byte**. Nguồn Lingua Libre/Wikimedia, Jessica Nguyen/Pamputt. Manifest và SOURCES ghi URL, tác giả, giấy phép, hash nguồn/file, thời lượng và danh sách thiếu. Bao phủ **8/109 nội dung mẫu và 3 từ ví dụ**; tính cả mẫu/ví dụ có **125 văn bản khác nhau**, hiện mới **8/125**.
- Thêm `ai-server/tools/fetch_reading_samples.py`: chỉ nhận nguồn CC0 có tên khớp, giới hạn 2 MB/30 giây, kiểm hash file có sẵn, không ghi đè bất thường; chuyển mono 24 kHz MP3 bằng PyAV hiện có. `--verify-only` kiểm hash/giải mã không dùng mạng. Nguồn có 37 ứng viên khớp; sau 8 file, HTTP 429 ngăn tải thêm. Script dừng khi bị giới hạn, giữ manifest để tiếp tục sau.
- Sửa `useReadingAudio.ts` sang shared snapshot/useSyncExternalStore và generation/owner chung: dừng hoặc ghi âm hủy cả yêu cầu phát còn chờ ở component khác; volume tác động ngay; mute bao gồm player nghe lại; cập nhật trạng thái khi phát xong/lỗi. Nhạc, mẫu, tiếng con vật và bản ghi không phát chồng. `ReadingPractice.tsx` đăng ký player nghe lại vào controller.
- Sửa `useAudioRecorder.ts`: hủy quyền đang chờ khi tab ẩn; không bắt đầu ghi khi quyền tới muộn; phản hồi lỗi cũ không được dừng stream/timer của yêu cầu mới. Giữ giới hạn, cleanup tracks và object URL.
- Sửa `ReadingGames.tsx`: lỗi mạng/5xx khi mở lại game giữ session ID và có nút thử lại; chỉ xóa pointer khi 404/410. `ReadingPage.css` tăng các vùng chạm chính lên ít nhất 44 px và tăng tương phản chữ/nút, giữ phong cách hiện có.
- Thêm `frontend/e2e/reading-audio.spec.ts` với **8 test mới**. Full `node e2e/run-local-suite.cjs --output test-results/reading-audio-final`: **21/21 PASS**, 2,7 phút, gồm 13 test cũ và 8 test audio. Kiểm tra playback local khi không TTS, volume/mute/native player, hủy pending giữa component, micro tới muộn/tab ẩn/lỗi cũ, resume game, fallback và vùng chạm 390 px. Sau chỉnh câu fallback, chạy riêng test đó **1/1 đạt** (4,2 giây).
- `npm run build` (TypeScript/Vite) và `npm run lint` đạt. Main bundle khoảng 539,97 KB còn cảnh báo kích thước; không phải lỗi build. Verify-only 8 hash/decoder đạt; Chrome tải, giải mã và thời gian phát thực tăng cho cả 8 MP3. Đã mở xem `frontend/test-results/reading-local-sample.png`; các screenshot hồi quy vẫn được lưu.
- Các mô phỏng trong test chỉ tạo tình huống thiếu giọng/quyền/mạng lỗi; audio, MediaRecorder, API, model và dữ liệu lưu trong E2E đều thật. Không thay transcript/điểm bằng dữ liệu giả. Không thêm dependency, đổi API, Java, database hoặc trọng số trong chặng này; không chạy lại Java/AI unit vì không thay các phần đó. E2E vẫn hồi quy model viết thật.
- Giới hạn: **117/125 văn bản chưa có bản thu local**, cần thêm sau khi nguồn hết giới hạn hoặc có bản thu được cấp phép. Nội dung chưa có vẫn phụ thuộc TTS Việt hoặc thông báo fallback. Chưa thử micro vật lý, Safari/Android/iPhone thật, chưa thẩm định toàn bộ giọng vùng miền hoặc độ chính xác trên trẻ.

## Kết quả lượt triển khai trước — 30/11/2026

- Có 109 học liệu/9 nhóm, đủ 29 chữ, bản đồ và các thế giới, nghe mẫu theo giọng Việt trên thiết bị, micro/upload, transcript/đối chiếu/lưu, 7 trò chơi, thành tích, lịch sử và góc ba mẹ. Tài khoản/hồ sơ/backend/database dùng chung với viết.
- **44/44 Java test + bootJar đạt**; chạy lại 9 test ReadingApiTests sau assertion chống client tự gửi số giây cũng đạt. V8/V9 success, 26 bảng nghiệp vụ. Metadata chỉ đọc cuối xác nhận V1–V9 success; dữ liệu viết vẫn 6 bài/58 nội dung; không còn tài khoản UUID E2E.
- **AI: 31 đạt, 1 SKIP trong 32 test**, gồm WAV tiếng Việt thật và hồi quy ba model viết. SKIP chỉ nguồn train ngoài ổ D không truy cập được. Checkpoint/artifact viết và PhoWhisper giữ hash gốc.
- **E2E: lượt toàn bộ 12/12 đạt**, 1,9 phút; sau chặng V9 chạy riêng bài ASR thật và bài thời gian hoạt động đều đạt (2/2, 25,8 giây). Tổng 13 kịch bản duy nhất đã được chạy đạt; không mô tả đây là một lượt chạy toàn bộ 13 test. Đã kiểm 12 màn ở 1440/768/390/360px, bảy trò thật (cả voice), lưu/reload/idempotency, dừng micro khi chuyển trang, lỗi quyền/silence/mạng và sáu kịch bản viết/auth/admin cũ.
- `npm run build` (TypeScript/Vite) và `npm run lint` đạt. Sáu âm con vật ở OGG+MP3 đã tải/giải mã/phát đủ 12 file trên Chrome. Main bundle khoảng540KB còn warning Vite; module đọc lazy load riêng.
- Thời gian học đã thêm **V9** và `useReadingActivity`: chỉ số `studySeconds` đo bằng đồng hồ server, cap khoảng trống30s, chống chồng nhiều tab; tách `recordedSeconds`, không thưởng theo thời gian. Browser ghi nhận pulse15s làm tăng thời gian học, không tăng thời lượng bản ghi/XP/sao. Phiên đã END không mở lại, client tạo UUID mới khi tiếp tục.
- Screenshot hiện có28ảnh `frontend/test-results/reading*.png`, đã mở xem trang chủ/chữ cái/practice/kết quả thật/lịch sử và trang ba mẹ. Test chỉ dùng hồ sơ giả UUID và audio CC0, không ảnh/giọng trẻ thật.
- Giới hạn: chưa micro vật lý/Android/iPhone/Safari thực, chưa benchmark giọng trẻ hay điểm phát âm; Chrome QA không có voice vi nên mẫu TTS kiểm tra fallback, không khẳng định đã phát TTS Việt. Các server QA15173/18080/18000 đang chạy để người dùng xem. Không commit/push và không đổi credential thật.

## Nhật ký tiếp tục MASTER PROMPT sau gián đoạn — 30/11/2026

- Người dùng đã mở phạm vi frontend + Spring Boot + migration tương thích + kiểm thử trình duyệt; giới hạn chỉ Giai đoạn 2 bên dưới là lịch sử, không còn là phạm vi hiện tại.
- Đã kiểm tra Git và file thật: module speech từ giai đoạn trước còn nguyên; chưa có UI đọc/proxy Spring hoàn chỉnh trước lần tiếp tục này. Không làm lại model loader hay train, không khôi phục Skill đã bị xóa, giữ thay đổi config/V7 có sẵn.
- Chặng 1: thêm `frontend/src/hooks/useAudioRecorder.ts` (micro thật, hủy quyền chờ khi unmount, dừng tracks/timer, giới hạn, upload fallback, thu hồi object URL) và `useReadingAudio.ts` (TTS chỉ giọng vi, fallback rõ, tiếng con vật riêng, hiệu ứng WebAudio và tùy chọn mute/volume). ESLint hai hook đạt.
- Điều chỉnh các E2E cũ đọc cấu hình qua `frontend/e2e/local-settings.ts`, hỗ trợ cả local.yaml và local.properties như backend, không in/ghi credentials và không bỏ bớt kịch bản kiểm thử.
- FastAPI đang chạy cổng 18000, Vite cổng 15173 để QA, Spring dự kiến 18080. Backend đọc/catalog/migration V8, giao diện thế giới/practice/games/history đang được triển khai; chưa báo hoàn thành trước khi compile/test/browser.
- Cần hoàn tất: build/lint, Java + AI tests, luồng transcript thật từ audio có nguồn/lời chép, thao tác UI/responsive/screenshot, hồi quy viết; kết quả sẽ cập nhật ngay sau mỗi chặng.

### Chặng backend và QA giao diện đầu tiên

- Backend đọc: gateway DTO được kiểm tra, `ReadingCatalog`, `ReadingController/Service/Persistence/Comparison`, `ReadingGameService`, migration `V8__Vietnamese_reading_and_games.sql` tạo bốn bảng riêng; source học liệu JSON, dùng chung users/students/JWT/MySQL. Không lưu audio thô; nhận dạng ngoài transaction, lưu/tiến độ có khóa hồ sơ và request UUID chống trùng. Trò chơi được server kiểm đáp án, voice game cần attempt thực của đúng bé/nội dung.
- `42/42` test Java + `bootJar` đạt. V8 áp thành công; bản chạy Spring18080 xác nhận Flyway validate8 và Hibernate startup. Điều chỉnh hai assumption test cũ (số migration tăng; email bootstrap không đại diện tài khoản admin đã đổi sau seed), không đổi credentials thật.
- Frontend thêm `ReadingPage.tsx`, `ReadingGames.tsx`, `components/ReadingPractice.tsx`, `ReadingArt.tsx`, `reading-types.ts`, `ReadingPage.css`, hook recorder/audio; App thêm `/hoc-doc/*` bên cạnh route viết và cổng chuyển module giữ cùng phiên/hồ sơ. Có thế giới chữ cái/động vật/cây/hoa quả/đồ vật/câu, practice, 7 trò chơi, thành tích, lịch sử và góc ba mẹ. Học liệu tiếp tục được rà soát trước nghiệm thu cuối.
- Lần đầu `npx playwright test e2e/reading.spec.ts`: **3 PASS + 1 SKIP** (thiếu WAV có lời nói). Test truy cập12trang × bốn viewport1440/768/390/360, thao tác điều hướng/chuyển module/chọn bé/reload, microphone MediaRecorder thật với thiết bị ảo, nhánh từ chối quyền, gửi silence tới API thật trả422 không lưu tiến độ, lỗi mạng, game hoàn thành lưu thưởng thật. Screenshot tại `frontend/test-results/reading-*.png`; đã xem trực quan trang chủ desktop và practice390px. Đây chưa phải kiểm tra micro vật lý hay Safari/Android thực.
- Giữ toàn bộ6test E2E viết cũ, đã thêm4kịch bản đọc. Tiếp theo chạy lại toàn bộ sau các chỉnh sửa học liệu/audio và kiểm thử ASR thật; không suy ra transcript đúng từ việc model tải thành công.

### Chặng nghiệm thu luồng đọc/viết, âm thanh và trò chơi

- Học liệu đã hoàn thiện **109 nội dung / 9 nhóm bài**, đủ29chữ và ví dụ minh họa tách khỏi tên chữ. Cả7trò có thao tác và đối chiếu server; hai trò đọc dùng các bàiASR thực trước khi chuyển câu. Không tạo transcript/sao giả.
- Có6bản thu tiếng con vật với license/source/checksum, mỗi bản OGG và MP3 fallback; âm mẫu từ ngữ dùng TTS chỉ giọng tiếng Việt (thiếu giọng thì báo rõ, không phát tiếng Anh). Hiệu ứng và nhạc nền WebAudio tự tạo, không autoplay, có mute/volume và dừng khi ghi âm.
- Đã có fixture giọng người thật tiếng Việt **mèo**, CC0 LinguaLibre/Wikimedia, WAV16kmono33KB, metadata/lời chép/hash và script tải lại. PhoWhisper local trả **MÈO**, HTTP200, duration1,0533125s, inference2.890,668ms ở lần probe. Đây là smoke test một từ, không phải benchmark giọng trẻ. Fixture được cho phép vào Git bằng exception cụ thể, không đưa model nặng vào Git.
- AI lần cuối `python -X utf8 -B -m unittest discover -s tests -v`: **31PASS + 1SKIP /32**, 41,457s. SKIP duy nhất parity projecttrain ngoài ổD không truy cập được. Test thật tự tìm WAVfixture, kiểmhash và đối chiếu lời chép; ba model viếtthật và speech isolation đều đạt.
- Frontend `npm run build` (bao gồm TypeScript) + `npm run lint` đạt; module đọc lazychunk~87,5KB, bundlechính540,48KB còn warningVite>500KB, không phải lỗi build.
- E2E lần cuối `node e2e/run-local-suite.cjs`: **12/12PASS**, 1,9phút. Gồm6kịchbảncũauth/admin/canvas/3model/xóalịch sử,6kịchbảnđọc:12màn×4viewport; microthiếtbịảo+cleanuptracks+permissiondeny+silence/networkerror; WAVthật→ASR→compare→DB→reload+retryidempotent;7gameroutes; hoànthành5gamekhôngvoice; hoànthành2gamevoice qua10attemptASRthật. Mẫu mèo gửi cho mục tiêu khác được ghi nhận chưa khớp thật, không ép đáp án.
- Đã sửa lỗi trong QA: datafixture cleanup thiếu notifications/comments; passivelifecycle miccleanup chuyển sanglayoutcleanup để giải phóng trướcpaint khi rời trang; harnessretry multipart ghi UUID từ FormData vì Chrome không trả postData file đầy đủ. Không vôhiệu testcũ. FixtureADMINUUID tạm cho E2E được dọn; không đổi password/admin thật. Screenshot `frontend/test-results/reading-*.png` đã được mở xem trực quan.
- Chặng cuối sau đó đã bổ sung `studySeconds` riêng theo heartbeat server V9 và kiểm thử thành công như phần kết quả cuối ở đầu file; không lấy recordedSeconds làm tổng thời gian học.

Mốc lịch sử trước MASTER PROMPT: **30/11/2026 — Giai đoạn 2 PhoWhisper + FastAPI đã triển khai code và tải model thật; khi đó chưa có audio có lời nói.** Giới hạn và trạng thái ở mục này đã được thay thế bởi kết quả nghiệm thu mới ở đầu file.

## PhoWhisper/FastAPI — 30/11/2026

### File và chức năng

- Đã đọc AGENTS, Agent `vietnamese-reading-ai`, Skill `vietnamese-reading`, PROJECT_CONTEXT/STATUS, cấu hình/mã/tests AI và toàn bộ danh mục artifact PhoWhisper. Agent hỗ trợ review chỉ đọc decoder/isolation; đã sửa phát hiện AAC giả MIME MP3 bằng kiểm container thực tế.
- Tạo `ai-server/app/speech/__init__.py`, `loader.py`, `audio.py`, `contracts.py`, `routes.py`; `ai-server/requirements-speech.txt`; `ai-server/tests/test_speech_api.py`.
- Sửa `ai-server/main.py` để đăng ký router speech, load startup độc lập và giới hạn body riêng; giữ hợp đồng `/health`, `/recognize`, `/analyze`. Sửa `.gitignore` AI để loại model speech nặng/audio fixture, cập nhật README AI. Sửa duy nhất test parity cũ để SKIP khi project train ngoài repo không truy cập được (OSError ổ D:), không sửa predictor/logic viết tay.
- Cập nhật STATUS/PROJECT_CONTEXT. Không sửa frontend, Spring Boot hoặc database. Giữ nguyên các thay đổi config/V7 và file bị xóa đã có trước phiên này; không khôi phục Skill learning-management.
- `POST /speech/transcribe` nhận multipart trường `file`, trả transcript/thời gian/model hash hoặc lỗi có mã. `GET /speech/health` độc lập. Load một lần/process; thiếu file/dependency hoặc processor không tương thích không làm hỏng startup handwriting. Inference đồng thời trả SPEECH_BUSY thay vì xếp hàng không giới hạn.
- Audio 10 MiB, 0,25–30 giây, mono/16kHz; MIME + container, decoded sample bound, loại video/rỗng/hỏng/im lặng. WAV/FLAC dùng SoundFile, compressed audio dùng PyAV; không cần ffmpeg trên PATH. Body audio cho phép thêm 64 KiB multipart, handwriting vẫn 3.000.000 byte. File chỉ xử lý/tạm spool trong request, đóng sau request; không lưu audio hay transcript vào DB trong giai đoạn này.

### Môi trường/model và các lỗi đã khắc phục

- Python **3.12.10**. Thêm trực tiếp **torch 2.9.1, transformers 5.22.1, safetensors 0.8.0, soundfile 0.13.1, av 16.0.1, python-multipart 0.0.22** vào ai-server/.venv; ghim ở requirements-speech, cài với constraints requirements.txt và only-if-needed. Giữ FastAPI 0.165.0, Keras 3.15.1, Numpy 2.5.5, SciPy 1.18.1, HTTPX 0.29.0; không nâng cấp hàng loạt stack cũ. `pip check`: No broken requirements found.
- Venv cũ có thư mục TensorFlow thiếu `tensorflow.python` và metadata distribution. Cài lại đúng TensorFlow **2.21.0**; lần đầu thất bại Windows long path. Khắc phục bằng `pip install --no-deps --prefix` với đường dẫn venv mở rộng `\\?\...`, không đổi registry hoặc kiến trúc.
- Model/WhisperProcessor đã tải thật trên CPU từ `model/phowhisper-vivos-final-clean`, local_files_only/use_safetensors; lần probe khoảng **20,809 giây**, health ready, loadAttempts=1. Các test gọi lại load không thay object/không tăng attempts. Không đọc training_args.bin, không train, không tải model/tokenizer trên mạng. Chưa có bằng chứng trainer_state/global step 2079.
- SHA-256 PhoWhisper: `68be1132662ee33a22d8ad80f59daf4825175e088fc698f5ae102cbd8c10ab9a`; ba checkpoint viết tay vẫn khớp hash gốc ở MODEL_REVIEW.
- Hồi quy ban đầu fail do metadata JSON LF trong khi hash provenance gốc dùng CRLF. Nạp main.py gốc từ Git trong RAM cũng tái hiện DEGRADED nên xác nhận lỗi có trước module speech. Chỉ khôi phục xuống dòng CRLF cho **10 JSON** sau khi xác minh giá trị JSON bằng nhau và hash bytes khớp manifest có sẵn: don/{label_maps,train_config}; ghep/{label_map,preprocessing,train_config}; word/{charset,preprocessing,train_config,language_model}; ghep/data/label_map. Không đổi nội dung cấu hình, trọng số, logic hay manifest/provenance. Không bỏ qua kiểm tra hash. Sau khôi phục, ba model thật load/predict đạt.

### Lệnh và kết quả thực tế

Từ `ai-server/`:

```powershell
.\.venv\Scripts\python.exe -X utf8 -B -m unittest discover -s tests -v
.\.venv\Scripts\python.exe -m pip check
```

Lượt cuối: **32 test, 30 PASS, 2 SKIP, 0 failure/error**, 29,021 giây. Trong đó speech **21 PASS + 1 SKIP**, handwriting **9 PASS + 1 SKIP**. Kiểm tra AST cho main/module/tests, `git diff --check`, hash checkpoint và artifact đều đạt. Không chạy test frontend/Java/database vì ngoài phạm vi.

| Test (bỏ tiền tố test_) | Kết quả |
| --- | --- |
| adapter_matches_user_demo_recognizers_for_identical_strokes | SKIP — project train trên D: không truy cập được |
| all_real_checkpoints_load_and_predict | PASS — cả ba model viết thật |
| expected_answer_does_not_change_recognition | PASS |
| levenshtein_boundaries | PASS |
| no_reference_means_no_fake_geometry_scores | PASS |
| preview_has_no_answer_and_never_substitutes_dictionary_text | PASS |
| real_model_geometry_and_missing_word_alignment | PASS |
| unavailable_model_fails_closed | PASS |
| validation_and_camera_do_not_invent_strokes | PASS |
| word_exercise_comparison_preserves_prediction_and_ignores_punctuation_case | PASS |
| aac_disguised_as_mp3_is_rejected | PASS |
| compressed_audio_duration_is_bounded | PASS |
| exact_duration_limit | PASS — WAV 30 giây |
| flac_decodes | PASS |
| invalid_audio_cases | PASS — rỗng/hỏng/im lặng/quá ngắn/quá dài/quá lớn/không hỗ trợ/MIME sai |
| mp4_video_is_rejected | PASS |
| stereo_resamples_to_mono | PASS — 48k stereo về 16k mono |
| valid_wav_is_float32_mono_16000 | PASS — decoder; không phải ASR tiếng Việt |
| webm_opus_decodes | PASS |
| audio_above_old_body_limit_reaches_audio_validation | PASS — WAV lớn hơn 3 MB không bị limit nét chặn |
| busy_and_inference_failure_never_return_success | PASS — test chỉ ép nhánh lỗi |
| disabled_speech_never_loads | PASS |
| empty_model_output_is_an_error | PASS — output rỗng test-only, không giả transcript thành công |
| handwriting_body_limit_is_unchanged | PASS |
| http_audio_errors_are_structured | PASS |
| incompatible_processor_does_not_affect_handwriting | PASS |
| missing_dependency_does_not_trigger_runtime_reload | PASS |
| missing_speech_at_startup_preserves_handwriting_state | PASS — handwriting vẫn suy luận thật khi speech thiếu model |
| missing_wrong_and_multiple_parts | PASS |
| multipart_envelope_is_bounded | PASS |
| real_model_and_processor_load_once | PASS — checkpoint/processor thật |
| real_vietnamese_wav_transcription | SKIP — thiếu audio.wav lời nói tiếng Việt thật |

### Giới hạn và bước tiếp theo trong Giai đoạn 2

- **Chưa chạy inference thành công với lời nói tiếng Việt thật, chưa có transcript/chất lượng ASR để báo cáo.** Cần WAV ghi lời nói tiếng Việt 0,25–30 giây, rõ tiếng, cùng lời chép tham chiếu nếu cần đánh giá chất lượng. Đặt `SPEECH_TEST_AUDIO` hoặc cung cấp audio.wav trong workspace rồi chạy lại test. Test không tự tạo lời nói/transcript; tone/silence chỉ kiểm tra preprocessing/lỗi.
- Test parity với demo ngoài repo SKIP do ổ D: báo WinError 1005; không phải chứng minh parity mới. Các test viết bằng checkpoint đóng gói trong repo đã chạy và đạt.
- `generate(max_time=90)` là giới hạn mềm theo vòng sinh, không phải hard cancellation. Chưa đo latency/độ chính xác trên giọng trẻ hoặc GPU. Không coi score ASR là chấm phát âm.
- Chưa chạy HTTP smoke qua uvicorn/curl độc lập; API đã được gọi qua FastAPI TestClient thật. Không khởi động frontend/backend/DB trong giai đoạn này.
- Giai đoạn 3 (Spring, so sánh, persistence) chưa triển khai. Không tự chuyển sang bước này trước khi hoàn tất/xác nhận giai đoạn hiện tại.

## Bàn giao trước ngày 30/11/2026

Cập nhật: 27/11/2026 — khảo sát và hoàn thiện skill, không triển khai chức năng. Mốc triển khai ứng dụng 26/11/2026: hoàn thành **Pha 1 + Pha 2 mở rộng lớp học, bài tập về nhà (Toán & Tiếng Việt), nộp ảnh vở nhiều trang, chấm điểm thủ công + hẹn giờ gửi điểm, sổ điểm giáo viên, tìm/xin vào lớp & mời phụ huynh, và Admin xem lớp giáo viên dạy** (migration `V6`, mở rộng cấp học Mẫu giáo → Lớp 5). Pha 3 (nút "Chấm nhanh AI" gọi model V5+Kids sau khi train xong trên Colab) đã chừa sẵn trạng thái chờ tích hợp trên UI và DB (`grading_mode`, `ai_metrics_json`).

## Skill quản lý học tập — 27/11/2026

- Hoàn thiện `.claude/skills/learning-management/SKILL.md` từ file trước đó chứa nguyên đề bài, bổ sung YAML name/description và hướng dẫn dùng trong Claude Code. Tạo `references/project-map.md` cùng thư mục để chỉ điểm mở rộng code, API đang có, khoảng trống và khác biệt schema.
- Skill bao quát A: nhận xét Admin, xác nhận/ghi chú riêng/lịch sử hỗ trợ; B: preview/PDF tiếng Việt từ dữ liệu backend, phân biệt recognition/confidence/textAccuracy/geometry/total; C: DRAFT/PUBLISHED, audit, backfill và bảo vệ nháp trên mọi đường lấy nội dung. Có quy trình triển khai, ma trận quyền, kiểm thử và checklist.
- Khảo sát tài liệu bắt buộc, backend/frontend/AI liên quan và test hiện có. Query metadata MySQL trong transaction READ ONLY rồi ROLLBACK xác nhận server **8.4.4**, schema kids_handwriting, **21 bảng nghiệp vụ + flyway_schema_history**, **V1–V7 đều success**; không đọc dữ liệu riêng của trẻ. Không khởi động backend để tránh Flyway tự áp dụng migration.
- Hiện đã có Admin tạo/xem nhận xét, thông báo có trạng thái đã đọc, mục tiêu/kế hoạch, TEACHER/lớp/bài tập và upload ảnh vở. Chưa có sửa nhận xét Admin, hỗ trợ luyện lại/ghi chú riêng/lịch sử hỗ trợ, báo cáo PDF PARENT, trạng thái DRAFT/PUBLISHED hay audit bài học.
- DBML chưa khớp V6/database ở classroom_invitations (parent_email/invited_by), homework_submission_pages (storage_path/content_type/file_size và index thường), student_evaluations (không có graded_at), kích thước parent_phone/teacher_note và review_batches.description (TEXT). Chi tiết ở tài liệu tham chiếu của skill; chưa sửa DBML hoặc migration trong phạm vi này.
- Kiểm tra skill: parse YAML bằng parser yaml sẵn có trong Playwright đạt; name/description, fence Markdown và 24 đường dẫn code/tài liệu cụ thể đạt. `skill-creator/scripts/quick_validate.py` không chạy được do thiếu PyYAML; không cài thư viện. Đây là kiểm tra tài liệu, chưa thử gọi skill trong phiên Claude Code.
- Không sửa code Backend/Frontend/AI, database, dependency; không tạo agent/command. Không chạy test/build/lint/E2E ứng dụng trong lượt chỉ sửa skill/tài liệu. Giữ các kết quả test trước ở những mục lịch sử bên dưới.
- Workspace hiện không có metadata Git ở gốc, không có diff nền. Chỉ ghi skill, một tài liệu tham chiếu và cập nhật hai file bộ nhớ.
- Quyết định để lần triển khai xác định: quyền Admin sửa nhận xét người khác/đọc ghi chú riêng, quy tắc thời gian báo cáo, engine/font PDF, backfill trạng thái/audit bài cũ, điều kiện xuất bản và lịch sử/kế hoạch khi thu hồi bài. Không xem các mục này là tính năng đã làm.

## Sửa migration V7 sau merge — 27/11/2026

- Log và database thật khớp: MySQL 8.0.16, schema default `utf8mb4_0900_ai_ci`, bảng nghiệp vụ `utf8mb4_0900_as_cs`, V1–V6 success=1 và V7 success=0. `tmp_seed_students` kế thừa default khác nên JOIN email/tên bé lỗi 1267 tại INSERT students.
- Sửa duy nhất khai báo bảng tạm trong V7: `ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs`. Không đổi V1–V6, schema/FK hay collation bảng thật. Không bật tự repair/clean/baseline.
- Đã sao lưu local vào `backend/build/migration-backups/` (Git ignore), xóa đúng history V7 failed bằng điều kiện version/script/success=0, rồi Spring/Flyway migrate lại thành công. Checksum V1–V6 giữ nguyên. Database sau migrate có 5 giáo viên, 5 lớp, 67 ghi danh, 5 bài tập và 67 đánh giá demo. Những bản ghi gia đình có trước vẫn giữ; không ghi danh tính vào tài liệu.
- Thêm `DemoSeedMigrationTests`: hai schema UUID dùng default ai_ci/as_cs, migrate thật V1–V7, kiểm tra đúng số lượng/liên kết demo và chạy lại SQL V7 không tạo trùng, tự DROP schema thử trong finally. Hai trường hợp đã đạt; không còn schema thử sau kiểm tra.
- Kiểm tra hoàn tất: `./gradlew.bat test bootJar` đạt **34/34 test Java**, 0 lỗi/bỏ qua; JAR mới khởi động trên cổng kiểm tra 18080, `GET /api/system/health` trả HTTP200, status UP và đủ V1–V7. Đã dừng server kiểm tra; không khởi động/chiếm cổng IDE8080. Người dùng chạy lại backend trong IDE hoặc bootRun để tiếp tục dùng.
- Chưa chạy lại frontend/AI vì bản sửa chỉ nằm trong migration backend. Hướng dẫn recovery cho máy khác và lưu ý checksum máy đã chạy V7 cũ thành công tại backend/README.md. Không commit hoặc đưa file backup vào Git.

## Lớp học, Bài tập về nhà, Sổ điểm & Luồng Phụ huynh–Giáo viên (Pha 1 + Pha 2) — 26/11/2026

- **Database (V6 & V7)**:
  - `V6__Homework_grades_and_classroom_workflow.sql`: mở rộng cấp học `MAU_GIAO..LOP_5`, loại thông báo, ghi chú phụ huynh trong lớp, bài tập về nhà Toán/Tiếng Việt, điểm số & hẹn giờ gửi, và 3 bảng mới (`classroom_invitations`, `classroom_join_requests`, `homework_submission_pages`).
  - `V7__Seed_demo_teachers_classrooms_and_parents.sql`: dữ liệu khởi tạo mẫu tự chạy khi clone về chạy backend lần đầu (5 giáo viên `gv01..gv05@netxinh.local`, 5 lớp Tiếng Việt gồm 3 Mầm non + 2 Lớp 1, 50 phụ huynh `ph01..ph50@netxinh.local`, 67 học sinh phân bổ 1/2/3 con mỗi phụ huynh đã liên kết đầy đủ vào 5 lớp, 5 bài tập về nhà Tiếng Việt và điểm mẫu).
  - Ràng buộc khi giáo viên thêm 1 học sinh hoặc nhập CSV: bắt buộc nhập `parentEmail` thuộc tài khoản `PARENT` hợp lệ để tự động liên kết/tạo hồ sơ bé cho phụ huynh đó.
  - Kiểm tra: `.\gradlew.bat test` với JDK 21 trên MySQL thật **BUILD SUCCESSFUL** (Flyway `V1 → V7` đạt).
  - Mở rộng `grade_level` ở `students`, `lessons`, `classrooms` sang 6 cấp: `MAU_GIAO`, `LOP_1`, `LOP_2`, `LOP_3`, `LOP_4`, `LOP_5`.
  - Mở rộng `notifications.type` thêm `HOMEWORK_ASSIGNED`, `HOMEWORK_SUBMITTED`, `CLASSROOM_INVITE`, `JOIN_REQUEST`.
  - Mở rộng `classroom_enrollments` thêm `parent_name_note`, `parent_phone`, `teacher_note` (ghi chú riêng trong lớp, không sửa dữ liệu gốc `users`/`students`).
  - Mở rộng `review_batches` thêm `subject` (`TIENG_VIET` / `TOAN`), `description`, `due_at`, `required_pages`, `is_homework`.
  - Mở rộng `student_evaluations` thêm `score` (`DECIMAL(4,2)`), `grading_mode` (`MANUAL` / `AI_ASSISTED`), `submitted_at`, `scheduled_send_at`, `graded_at`.
  - Tạo 3 bảng mới: `classroom_invitations`, `classroom_join_requests`, `homework_submission_pages`. Cập nhật `database.dbml`.
- **Backend**:
  - Bật `@EnableScheduling` (`BackendApplication.java`), cấu hình multipart `10MB`/`50MB` (`application.yaml`), bổ sung quyền `/api/parent/**` cho `PARENT` (`SecurityConfig.java`).
  - `ClassroomWorkflowService` & `HomeworkController`:
    - Giáo viên sửa thông tin học sinh/phụ huynh trong lớp (`PUT /api/teacher/classrooms/{id}/enrollments/{enrollmentId}`), mời phụ huynh qua email (`POST/GET/DELETE /api/teacher/classrooms/{id}/invitations`), duyệt/từ chối yêu cầu xin vào lớp (`GET/POST /api/teacher/classrooms/{id}/join-requests`).
    - Phụ huynh tìm kiếm lớp công khai theo tên/cấp học (`GET /api/parent/classrooms/search`), gửi yêu cầu xin vào lớp (`POST /api/parent/classrooms/{id}/join-requests`), xem và chấp nhận/từ chối lời mời (`GET/POST /api/parent/invitations`), xem danh sách bài tập (`GET /api/parent/homework`), nộp nhiều ảnh vở JPG/PNG (`POST /api/parent/homework/{batchId}/submit`, tối đa 10 trang/bài, lưu đĩa cục bộ `uploads/homework/` và phục vụ qua `GET /api/homework/pages/{pageId}/image` có kiểm tra JWT + quyền sở hữu).
  - `HomeworkService` & `HomeworkPublishScheduler`:
    - Giáo viên giao bài tập (`POST /api/teacher/classrooms/{id}/homework`, tự tạo đánh giá trống cho cả lớp và gửi thông báo `HOMEWORK_ASSIGNED` cho phụ huynh đã liên kết), xem bài nộp & ảnh vở, chấm điểm 0–10 + xếp loại + nhận xét với lựa chọn gửi ngay hoặc hẹn giờ (`scheduledSendAt`), và xem bảng sổ điểm theo môn (`GET /api/teacher/classrooms/{id}/gradebook?subject=`).
    - `HomeworkPublishScheduler`: tác vụ nền chạy mỗi 60 giây tự động công bố các bài chấm đã đến `scheduled_send_at` và gửi thông báo `TEACHER_REPORT` cho phụ huynh.
  - `AdminOverviewController`: thêm `GET /api/admin/teachers/{id}/classrooms` để ADMIN xem hồ sơ giáo viên và danh sách lớp phụ trách.
  - `TeacherService`: cập nhật xóa lớp và xóa đợt chấm để dọn sạch `homework_submission_pages`, `classroom_invitations`, `classroom_join_requests` theo đúng thứ tự khóa ngoại trong transaction.
  - Kiểm tra: `$env:JAVA_HOME='C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot'; .\gradlew.bat test bootJar` với MySQL thật **đạt toàn bộ test Java** (gồm `HomeworkApiTests` mới + các bộ test cũ, Flyway `V1 → V6` và Hibernate `validate` thành công).
- **Frontend**:
  - Cập nhật `Grade` (`MAU_GIAO..LOP_5`) và `Subject` (`TIENG_VIET`, `TOAN`) trên các màn hình hồ sơ bé, bài học admin, lớp học giáo viên.
  - `AuthImage.tsx`: tải ảnh trang bài tập bảo vệ bằng Bearer JWT.
  - Giáo viên: nâng cấp `TeacherClassroomPage.tsx` (3 tab Học sinh / Bài tập / Mời & Duyệt, modal sửa ghi chú học sinh-phụ huynh, giao bài tập về nhà), thêm `TeacherHomeworkPage.tsx` (`/giao-vien/bai-tap/:batchId`, xem ảnh vở từng trang, chấm điểm + hẹn giờ gửi + nút Chấm nhanh AI chờ Pha 3), thêm `TeacherGradebookPage.tsx` (`/giao-vien/lop/:classroomId/bang-diem`, ma trận điểm lọc theo môn Toán/Tiếng Việt).
  - Phụ huynh: thêm `ParentClassroomPage.tsx` (`/lop-hoc`, tìm lớp & xin vào lớp, chấp nhận lời mời, xem bài tập về nhà, chụp/chọn nhiều trang ảnh nộp bài, xem điểm & nhận xét cô giáo); cập nhật chuông và trang thông báo cho 4 loại thông báo mới.
  - Admin (`/quan-tri`): thêm nút & modal **Xem lớp dạy** cho từng tài khoản `TEACHER`.
  - Kiểm tra: `npm run build` (`tsc -b && vite build`) và `npm run lint` đạt (0 lỗi, 0 cảnh báo). Chưa chạy E2E Playwright cho luồng bài tập/lớp học mới.

## Quản lý người dùng cho ADMIN (`PARENT` & `TEACHER`) — 26/11/2026

- **Backend**:
  - `AdminUserService` & `AdminOverviewController`:
    - `GET /api/admin/users?page=0&role=&q=`: phân trang, lọc theo vai trò (`PARENT` / `TEACHER` / `ADMIN`) và tìm kiếm theo tên/email (`UserRepository.searchUsers`).
    - `POST /api/admin/users`: tạo tài khoản `PARENT` hoặc `TEACHER` (chặn tạo `ADMIN` 400, chặn trùng email 409). Giữ nguyên `POST /api/admin/teachers` để tương thích ngược.
    - `PUT /api/admin/users/{id}`: sửa tên hiển thị, email, vai trò (`PARENT` ↔ `TEACHER`) và tùy chọn đổi mật khẩu; chặn sửa `ADMIN` (403), chặn nâng lên `ADMIN` (400), chặn đổi `PARENT → TEACHER` nếu đang có hồ sơ bé (409) và chặn đổi `TEACHER → PARENT` nếu đang phụ trách lớp học (409).
    - `DELETE /api/admin/users/{id}`: chặn tự xóa hoặc xóa `ADMIN` (403); xóa vĩnh viễn theo thứ tự khóa ngoại trong 1 `@Transactional` (xóa lớp học/đợt chấm/đánh giá của giáo viên; xóa thông báo/nhận xét/lỗi/tiến độ/bài viết/kế hoạch/mục tiêu/hồ sơ bé của phụ huynh, đồng thời đặt `classroom_enrollments.student_id = NULL` để giữ danh sách lớp của giáo viên).
  - Kiểm tra: `.\gradlew.bat test bootJar` với JDK 21 trên MySQL thật **đạt 31/31 test Java** (gồm `AdminUserApiTests` mới + 29 test cũ).
- **Frontend (`/quan-tri`)**:
  - Nâng cấp bảng **Quản lý tài khoản** trong `AdminPage.tsx`: tab lọc vai trò (`Tất cả` / `Phụ huynh` / `Giáo viên` / `Quản trị viên`), ô tìm kiếm tên/email, nút **Thêm tài khoản**, nút **Sửa** / **Xóa** trên từng dòng `PARENT`/`TEACHER` (dòng `ADMIN` hiển thị nhãn `Được bảo vệ`), modal tạo/sửa chung và hộp xác nhận xóa vĩnh viễn.
  - Kiểm tra: `npm run build` (`tsc -b && vite build`) và `npm run lint` đạt (0 lỗi, 0 cảnh báo). Chưa chạy E2E Playwright cho màn hình này.

## Vai trò Giáo viên chủ nhiệm (`TEACHER`) — 26/11/2026

- **Database (V5)**: tạo `V5__Teacher_classrooms_and_reports.sql` bổ sung `TEACHER` vào `users.role`, `TEACHER_REPORT` vào `notifications.type`, và 4 bảng `classrooms`, `classroom_enrollments`, `review_batches`, `student_evaluations` (có sẵn `image_url`, `ai_metrics_json` cho model V5+Kids sau này). Cập nhật `database.dbml`.
- **Backend**:
  - `POST /api/admin/teachers`: ADMIN tạo tài khoản `TEACHER`; `/dang-ky` vẫn chỉ tạo `PARENT`.
  - `TeacherController` / `TeacherService` (`/api/teacher/**`, chỉ `TEACHER` sở hữu lớp): CRUD lớp kèm mã mời 8 ký tự, thêm/nhập hàng loạt học sinh (tối đa 100 em), tạo/xóa đợt chấm, bảng đánh giá cả lớp (`HOAN_THANH_TOT` / `HOAN_THANH` / `CAN_CO_GANG`, cờ `needsAttention`, nhận xét), xuất CSV UTF-8 BOM mở thẳng trong Excel (`/export.csv`), gửi báo cáo tạo thông báo `TEACHER_REPORT` cho phụ huynh đã liên kết.
  - `StudentController`: `POST /api/students/{id}/join-classroom`, `GET /api/students/{id}/classrooms`, `GET /api/students/{id}/teacher-reports` (chỉ PARENT sở hữu hồ sơ).
  - Kiểm tra: `.\gradlew.bat test bootJar` **đạt 29/29 test Java** (gồm `TeacherApiTests` + 28 test cũ) trên MySQL thật.
- **Frontend**:
  - Các trang giáo viên `/giao-vien`, `/giao-vien/lop/:classroomId`, `/giao-vien/dot-cham/:batchId` (bảng chấm kiểu Excel, lọc cần chú ý/chưa chấm, xuất `.csv`, in phiếu `@media print`, gửi báo cáo).
  - Admin (`/quan-tri`): nút & modal tạo tài khoản giáo viên.
  - Phụ huynh: nhập mã lớp cô giáo ở `/ho-so`, xem báo cáo cô ở `/phu-huynh` và mở thẳng từ thông báo `TEACHER_REPORT`.

## Mục tiêu hằng ngày, Kế hoạch luyện tập & Thông báo đã đọc — 25/11/2026

- **Database (V4)**: thêm migration `V4__Goals_plans_notifications.sql` với 5 bảng `student_goals`, `practice_plans`, `practice_plan_items`, `submission_comments`, `notifications`; đã cập nhật `project-memory/database.dbml`. Không sửa V1/V2/V3 hay 9 bảng gốc.
- **Backend**:
  - `PlanningController` / `PlanningService`: CRUD mục tiêu hằng ngày (`/api/students/{id}/goal`, 1–30 bài/ngày), CRUD kế hoạch luyện tập (`/api/students/{id}/plans`, khoảng ngày ≤ 31 ngày, mỗi nội dung 1–10 lượt/ngày), và `/api/students/{id}/today` (đếm bài theo ngày `Asia/Ho_Chi_Minh`, gộp lượt nếu nhiều kế hoạch trùng nội dung).
  - `NotificationController` / `NotificationService` / `CommentService`: lưu thông báo trong DB (`NEEDS_REVIEW` khi có `LOW_CONFIDENCE`/`WRONG_TEXT` cho PARENT chủ bài và từng ADMIN trong cùng transaction lưu bài; `NEW_COMMENT` khi ADMIN gửi nhận xét ở `/api/admin/submissions/{id}/comments`). Có API đếm chưa đọc, danh sách phân trang/lọc chưa đọc, đánh dấu đã đọc từng mục hoặc tất cả.
  - Cascade xóa: `AdminContentService.deleteLesson` xóa kèm `notifications`, `submission_comments`, `practice_plan_items`; `deleteItem` xóa kèm `practice_plan_items`; `StudentService.delete` (hồ sơ chưa có lịch sử) xóa kèm mục tiêu, kế hoạch và thông báo theo bé.
  - Test Java mới: `PlanningApiTests`, `NotificationApiTests`.
- **Frontend**:
  - Trang `/ke-hoach` (`PlanPage`): đặt/tắt mục tiêu hằng ngày, CRUD kế hoạch luyện tập chọn từ thư viện.
  - Dashboard (`DashboardPage`) & Luyện viết (`PracticePage`): `DailyGoal` (thanh tiến độ + lời chúc Pip khi đạt mục tiêu), `TodayPlanSection` (“Bài hôm nay” mở thẳng canvas luyện viết kèm nút “Bài tiếp theo hôm nay”).
  - Chuông header (`NotificationBell` popover + badge số chưa đọc, polling 60s + focus + đổi trang) và trang `/thong-bao` (`NotificationsPage`).
  - Trang chi tiết bài viết (`SubmissionDetailPage`): danh sách nhận xét và form gửi nhận xét cho ADMIN.
- **Kiểm tra đã chạy**:
  - Backend: `.\gradlew.bat test bootJar` với JDK 21 và MySQL thật `kids_handwriting` — **28/28 test Java đạt** (gồm 22 test cũ + `PlanningApiTests` + `NotificationApiTests`), Flyway `V1 → V4` và Hibernate `validate` thành công. Hỗ trợ thêm cấu hình local dạng `backend/config/local.yaml` (được Git bỏ qua, có `local.yaml.example`).
  - Frontend: `npm run build` (`tsc -b && vite build`) và `npm run lint` đạt (0 lỗi, 0 cảnh báo).
  - Chưa chạy E2E Playwright full-stack trên máy này.

## Xóa bài học kèm lịch sử — 25/11/2026

- Người dùng cho phép rõ xóa luôn bài 1 “Những nét bút đầu tiên” cùng lịch sử, và đổi chính sách chung khi admin xóa bài. Yêu cầu mới thay thế điều kiện bài phải trống cũ.
- `AdminContentService.deleteLesson`: khóa lesson và writing_items trong transaction, xóa lỗi bài viết → tiến độ → bài viết → nội dung → bài học theo lesson_id. Clear JPA context sau native deletes để tránh cache entity đã xóa. Không sửa schema/migration hoặc tắt FK.
- UI xác nhận xóa vĩnh viễn, số nội dung hiện trong bài, bài viết/kết quả/lỗi/tiến độ của các bé liên quan và không thể hoàn tác. Sau xóa tải lại thư viện, thông báo đã xóa toàn bộ dữ liệu liên quan. PARENT tiếp tục bị chặn quyền xóa bài học.
- Đã **xóa thật bài id=1** qua API ADMIN mới trên backend kiểm tra: 1 lesson, 1 writing_item (`l`), 4 submissions, 7 submission_errors, 2 student_progress. Đối chiếu ID trước/sau: các bản ghi không thuộc bài này và hồ sơ/tài khoản/danh mục model/lỗi giữ nguyên. Chi tiết bài1 trả404, không còn bản ghi liên quan. Không ghi nhận danh tính hoặc bài viết của trẻ vào tài liệu.
- Thao tác xóa thật dùng script tạm trong backend/build/tmp (Git ignore) để gọi API/admin và đối chiếu dữ liệu, đã dọn script sau khi xong. Không tự xóa bài khác.
- Kiểm tra: frontend build/lint đạt; **22 test Java** đạt, bao gồm populated lesson deletion, quyền, giữ bài khác và rollback database khôi phục đầy đủ; **4 E2E liên quan** đạt (admin CRUD/cancel, family desktop/mobile, xóa populated lesson+history bằng UI). Đã xem ảnh hộp xác nhận. Các test danh mục cập nhật theo count database, không ép giữ nguyên seed6bài/58nội dung. Test JSON mẫu dùng fixture rollback, không khôi phục seed admin đã xóa.
- Hiện còn 5 bài/56 nội dung trong local DB sau thao tác; số0 đã không còn trước phiên này, được giữ nguyên thay đổi sẵn có của người dùng. Đã chạy lại toàn bộ22testJava và2E2Egiađình sau khi xóa thật, tất cả đạt. Dữ liệu test được dọn/rollback, kiểm tra không có FK mồ côi ở bài viết/lỗi/tiến độ, không còn userE2E.
- Cấu hình backend IDE8080 vẫn cần Stop/Run để nạp chính sách xóa mới cho lần dùng sau. Frontend tải lại Ctrl+F5. Backend18080/Vite15173 dùng để kiểm tra đã được dừng trước bàn giao để tránh chiếm cổng.
- Xóa riêng item có lịch sử và xóa/đổi mã error_type đã dùng vẫn bị chặn. Chính sách xóa cascaded chỉ áp dụng qua hành động xóa cả bài học của ADMIN.

## Sửa canvas và parity demo — phiên mới nhất

- Đã đọc serve.py, serve_ghep.py, status_seq.py và tìm đúng serve_seq.py nhận dạng word. Không sửa project train ngoài repo. Giữ nguyên các thư mục model đầy đủ vừa được người dùng copy thêm vào ai-server.
- Adapter Python dùng trực tiếp Recognizer gốc của ba demo, local run don/ghep/word; cùng labels/preprocessing/custom layers, hash verification. Word sử dụng decoder/language_model như demo nhưng suggestedText tách khỏi visual text.
- Khắc phục tỷ lệ: SINGLE_CHAR canvas vuông420×420; COMPOUND/PARAGRAPH ngang900×360. Không dùng một canvas900×420 cho tất cả task hoặc đổi tỷ lệ khác trên mobile. Giữ điểm float/coalesced events, không bỏ nét dấu ngắn. Gợi ý chữ mặc định tắt trong practice.
- Tách URL và UI ba chế độ `/luyen-tap/chu-don`, `/chu-ghep`, `/doan-van`; menu Góc luyện viết, nhận dạng thử trước khi lưu, word document có từ/confidence đã nhận dạng, sửa từ cuối, Space để chốt. Không tự nhận cả đoạn nhiều dòng bằng model từ.
- API preview /recognize và /api/recognition/preview có ownership, không ghi bài/progress. Response gồm text/confidence/candidates/chars/suggestedText và ảnh model ghép thấy; stale requests bị hủy khi viết tiếp. Kết quả lưu chính thức vẫn do server re-infer, không lấy nhãn client.
- So sánh từ/câu bỏ qua hoa/thường và dấu câu giống demo word, lưu raw prediction. Kết quả cũ trong DB không bị tính lại. Chữ đơn/ghép so NFC chính xác. Chế độ xem nét đã lưu dùng tỷ lệ theo task; không thêm cột schema.
- Kiểm tra Python parity với file demo thực bên dự án train: cùng nét ở 2 kích thước, cả ba task khớp text/confidence. Có test preview không dùng đáp án, không thay visual text bằng từ điển, và chính sách đối chiếu word. Java thêm test preview ownership/không tạo attempt (21 test tổng); sửa assertion review để không giả định DB chưa có bài thật. Không xóa/reset bài người dùng để chạy test.
- Kiểm tra cuối đạt: build/lint frontend; **10 test Python**, **21 test Java**, **5 E2E**. Test mới kiểm tra mode/aspect desktop/mobile, giữ nét ngắn, preview không tăng attempt, response cũ không xuất hiện khi viết tiếp, Space chốt từ, sửa/chốt/lưu cả bài. Test parity với 3 file demo gốc khớp text/confidence ở 2 kích thước mỗi task.
- Đã xem ảnh QA single/compound/passage; báo cáo ở frontend/test-results bị Git bỏ qua. Test xóa đúng dữ liệu giả UUID, MySQL không còn user E2E; bài thật sẵn có được giữ nguyên. Không đổi schema/migration trong lượt này.
- Server kiểm tra cổng18000/18080/15173 được dừng trước bàn giao; cần restart FastAPI/Java/Vite cũ để nạp code. Không thay checkpoint, không train lại model. Giữ cấu hình và file model/data người dùng vừa copy thêm.

## Kiểm tra lại các run theo xác nhận của người dùng

Người dùng xác nhận ba run: baseline_stable, ghep_handwriting_v4 và seq/word_stable dưới D:/Coding/Python/HandWriting/models. Đã đối chiếu lại: checkpoint, artifact và snapshot source của web khớp hash với ba run này; 7 test AI chạy lại đều đạt. Báo cáo chi tiết [MODEL_REVIEW.md](MODEL_REVIEW.md).

Phát hiện khi đọc log: baseline hoàn thành early stop; v4 còn state running ở epoch84/100 nhưng các PID ghi log không còn; word có checkpoint dùng được sau13epoch nhưng lần chạy pipeline lại thất bại do run đã tồn tại/thiếu --resume. Metrics word hiện có đều thuộc hash checkpoint khác, chưa đại diện bản word_best.keras hiện dùng. Chưa resume/retrain hoặc sửa dự án train bên ngoài; không thay cấu hình runtime vì bản tích hợp đã khớp run được chỉ định.

## Đã triển khai trong lượt nối AI

- Xác minh SHA-256 ba checkpoint với source người dùng chỉ định `D:/Coding/Python/HandWriting`: don khớp baseline_stable; ghep khớp ghep_handwriting_v4; word khớp seq/word_stable.
- Copy snapshot inference, custom Keras layers, labels/preprocessing đúng run, SVM của chữ đơn và metadata vào ai-server. Không sửa dự án train bên ngoài hoặc các file .keras người dùng đưa. Provenance ở vendor/provenance.json; khi artifact/checkpoint đổi phải cập nhật đúng bộ, không dùng nhãn cũ âm thầm.
- Cài dependencies trong ai-server/.venv: TensorFlow 2.21, Keras 3.15.1, FastAPI/Uvicorn, Numpy/Pillow/sklearn/joblib và các thư viện cần cho inference. Requirements và README AI đã có.
- FastAPI `/health` và `/analyze`, load ba model thật, fail-closed, giới hạn body/nét/điểm/tọa độ/thời gian. Đáp án chỉ dùng đối chiếu sau prediction, không ép output theo expected text.
- Model word train ở mức từ: UI viết/chốt từng từ, wordEnds nhóm nét; CTC nhận dạng từng group, căn chỉnh để báo từ thiếu/thừa/sai và lưu segments. Chưa OCR cả trang/đoạn nhiều dòng hoặc camera.
- Java AiClient/HttpAiClient gọi FastAPI; POST /api/submissions xác minh owner trước và lúc lưu, result/task/path/version hợp lệ, không ghi bài/attempt khi AI lỗi. Không giữ transaction DB trong lúc chờ HTTP.
- Ghi submissions/submission_errors/student_progress cùng transaction; khóa hồ sơ bé chống mất lượt; strokes lưu tọa độ chuẩn 900×420. Lưu model ID/version và đầy đủ kết quả/nét để mở lại. Item/template vừa đổi trong lúc inference sẽ yêu cầu tải lại bài.
- V3 **chỉ migration dữ liệu**, không thay schema cột: điền model_path v1 còn NULL và thêm WRONG_TEXT/LOW_CONFIDENCE/MISSING_STROKES/EXTRA_STROKES/WRONG_DIRECTION. V1/V2 giữ nguyên, hiện có 11 loại lỗi.
- Canvas thật `/luyen-viet/:lessonId?item=...`, chi tiết `/bai-viet/:submissionId`; nhận dạng, độ tin cậy, độ đúng, tiêu chí nullable, sao, lỗi/từ và nét đã lưu. Mất dịch vụ không báo bài đã lưu; giữ nét để thử lại.
- Parent: chuông/Góc ba mẹ, nhóm lỗi theo con, lịch sử và link kết quả. Admin: `/quan-tri/bai-viet`, lọc bài lỗi/tất cả, phân trang, xem chi tiết và trạng thái ba model.
- Thông báo là trong web, làm mới khi vào trang/bấm nút; không có push/email/đã đọc. PARENT chỉ xem con mình; ADMIN được xem bài để hỗ trợ, không mở truy cập chéo giữa phụ huynh.

## Đánh giá: cơ sở và giới hạn

- Model hiện là nhận dạng chữ, không phải model chấm độ đẹp đã hiệu chuẩn.
- Có mẫu admin (chữ đơn/ghép): shape là IoU raster sau chuẩn hóa, similarity theo khung. Hướng so chuỗi resample (kể cả nét tròn), thứ tự chỉ khi gán được nét; thiếu cơ sở để NULL. Kết quả được gắn nhãn geometry tham khảo.
- Không mẫu: các tiêu chí NULL và tổng là độ đúng nội dung. Không lấy confidence làm điểm đẹp hoặc tạo điểm ngẫu nhiên.
- Tổng khi có mẫu là trung bình trọng số tiêu chí có thật (0.3/0.3/0.2/0.2, chuẩn hóa khi thiếu) × textAccuracy, sao 90/70/50. Không mẫu =100×textAccuracy. Nhận dạng-only không đánh dấu thành thạo; điều kiện thuộc cần geometry, attempts>=3, điểm hiện tại>=80, text đúng và confidence>=0.65.
- Feedback lấy danh mục DB; LOW_CONFIDENCE nhắc người lớn kiểm tra thay vì kết luận trẻ sai. Bộ dữ liệu mẫu nét seed chưa được thẩm định; cần admin chuẩn hóa mẫu và đánh giá trên nhóm tuổi thực tế.
- CAMERA chưa hỗ trợ: ba pipeline online cần thứ tự/hướng/geometry. Không tạo nét từ ảnh giả; không gán điểm hướng/thứ tự CAMERA.
- Chưa có idempotency: nếu frontend timeout lúc server vừa lưu, xem lịch sử trước khi gửi lại để tránh lặp bài.

## Kiểm tra đã chạy

- Frontend build và lint đạt. E2E Google Chrome **4 test đạt cùng lượt**: CRUD admin/canvas, lỗi mạng mobile, luồng gia đình và pipeline nhận dạng thật qua ba dịch vụ.
- E2E AI viết bằng canvas, gửi chữ đơn thật, rồi gửi chữ ghép và câu qua API thật; kiểm tra dữ liệu MySQL/tiến độ, mở lại kết quả, nhóm lỗi parent và admin review/readiness. Không mock model trong E2E.
- FastAPI **7 test đạt với checkpoint thật**: ba model load/predict; expected answer không đổi prediction; validation/CAMERA; không mẫu để NULL; geometry/alignment/reverse direction; model unavailable fail-closed.
- Java `test bootJar`: **20 test đạt** (16 trước + 4 submission API). Kiểm tra quyền, dữ liệu hợp lệ, lưu lỗi/progress, result malformed, AI unavailable không lưu và nhận dạng-only không tự đánh dấu thuộc. Test double chỉ trong Java boundary tests, ứng dụng luôn HTTP thật.
- Đã xem ảnh QA desktop admin và kết quả 375px trong frontend/test-results (Git ignore). Đây là kiểm tra kỹ thuật, chưa phải benchmark accuracy/giáo dục trên tập dữ liệu trẻ độc lập.
- Java test rollback. E2E dọn đúng tài khoản/hồ sơ/bài/lỗi/progress thử có UUID của test; không xóa dữ liệu người dùng.
- Sau chỉnh cuối hash/version/geometry: đã chạy lại Python 7 test đạt; Java 20 test/bootJar đạt; frontend build/lint đạt; restart các server kiểm tra bằng bản cuối và chạy lại cả 4 E2E, tất cả đạt. Kiểm tra MySQL: V1/V2/V3 success, 11 loại lỗi, không còn tài khoản hoặc bài viết E2E.

## Chạy để xem

Từ gốc repo, ba terminal riêng:

```powershell
cd ai-server
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

```powershell
cd backend
./gradlew.bat bootRun
```

```powershell
cd frontend
npm run dev
```

Dependencies trên máy này đã cài. Máy khác xem ai-server/requirements.txt và README. AI `/health` phải UP ba model, Swagger Python ở `/docs`. Backend AI_BASE_URL mặc định http://127.0.0.1:8000. Restart backend nếu đang dùng bản cũ trong IDE, không chạy hai tiến trình cùng cổng. JWT allowlist trong RAM, restart cần login lại.

Phiên kiểm tra dùng FastAPI 18000, backend 18080, Vite 15173; đã dừng trước bàn giao. Không mặc định server người dùng còn chạy. Mở web thường http://localhost:5173, chọn bé → bài/nội dung → Bé bắt đầu luyện viết. README gốc repo có lệnh chạy cả ba dịch vụ.

## Các chức năng nền đã có

Auth JWT/BCrypt; CRUD nhiều hồ sơ con; bài học từ MySQL; parent ownership. ADMIN CRUD bài/nội dung/loại lỗi và canvas mẫu. Xóa cả bài học xóa luôn lịch sử theo chính sách25/11. Xóa riêng nội dung có lịch sử/đổi text hoặc loại, lỗi đã dùng vẫn được bảo vệ. Không reset DB hoặc sửa migration cũ.

MySQL kids_handwriting local3306, config backend/config/local.properties bị Git bỏ qua. Admin local email admin@netxinh.local; password trong file local (không ghi trong bộ nhớ). JWT key riêng; source config public không chứa secrets.

## Còn lại

Quản lý phiên bản model, Java Swagger, upload ảnh/model camera riêng, OCR trang nhiều dòng, email/push/đã đọc, idempotency, refresh token/Redis/đa instance và kiểm định độ chính xác/điểm giáo dục. Không khẳng định đã hoàn thành những phần này.

## Workspace

Không tự commit, không sửa project train bên ngoài; giữ nguyên .keras. Python vendor snapshot còn module train phụ để bảo toàn import, FastAPI chỉ gọi inference. Khi thay checkpoint cần đúng labels/preprocessing/source và cập nhật provenance/version. Không đưa password/token/ảnh trẻ vào prompt/ngữ cảnh. Mô tả đầy đủ trong PROJECT_CONTEXT và README ba project.
