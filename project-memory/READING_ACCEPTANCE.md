# Nghiệm thu module học đọc — 30/11/2026

## Mức khớp luyện đọc — 17/12/2026

Bản hiện tại đã bổ sung mức khớp cấu trúc từng tiếng trong transcript, tính ở backend; có bốn mức động viên, 1–4 sao trang trí và nút nghe/đọc lại. Bộ mới đạt **27 test Java và 30 E2E**, cùng build/lint/bootJar; đã gửi bài thật ở web5173/backend8080 và xác nhận “cho” → bài “chó” hiện66,66%, lưu2/3 phần khớp và không tăng sao thưởng. Nguồn: [kết quả mới](../KET_QUA_CAI_TIEN_LUYEN_DOC.md), [ReadingMatchTests](../backend/src/test/java/com/example/backend/ReadingMatchTests.java), [reading-permissions.spec.ts](../frontend/e2e/reading-permissions.spec.ts).

Lỗi gửi trước đây được tái hiện do backend8080 cũ chưa nạp API tra mã; SecurityConfig không nới. Frontend xác minh PARENT/hồ sơ khi tương thích endpoint cũ; hai tab PARENT/TEACHER đã kiểm tra không ghi đè sessionStorage. Backend8080 đã được nạp JAR cuối, không có migration mới; cần đăng nhập lại sau restart. Model chỉ nhận audio, không nhận đáp án.

Các kết quả24E2E/16Java và mô tả chỉ đối chiếu nguyên tiếng bên dưới là lịch sử. Trường legacy vẫn giữ cho tiến độ/trò chơi, mức mới ở readingMatch không đổi XP/sao/hoàn thành. Chưa kiểm micro vật lý/điện thoại hoặc độ chính xác giọng trẻ.


## Cập nhật ổn định luyện đọc — 17/12/2026

Đã chạy lại dịch vụ trên cổng QA riêng với schema MySQL thử riêng; không sửa database ứng dụng, V8/V9, cách chấm, thưởng hoặc định nghĩa hoàn thành. Kết quả cuối: **16 test Java, 23 test speech, 24 E2E đọc và 5 test thuật toán WER đạt; frontend build/lint đạt**. Các kết quả ngày 30/11–01/12 bên dưới là lịch sử.

Bản thu người thật ưu tiên khi trùng văn bản. Giao diện tra trạng thái mã lượt, retry SPEECH_BUSY 3 lần sau 2/4/8 giây, có hủy chờ; mã/hash được giữ trong sessionStorage theo bé/nội dung và phiên/câu trò đọc. Hủy không hứa dừng suy luận trên server. Lịch sử hỗ trợ onlyUnmatched=true, lọc SQL trước phân trang; không còn chỉ lọc trang hiện tại.

Đã bổ sung công cụ tạo đúng các mẫu đọc còn thiếu qua Edge TTS, có danh sách file mới/trang nghe duyệt; số liệu sau cùng và văn bản chưa tạo được xem [KET_QUA_CAI_TIEN_LUYEN_DOC.md](../KET_QUA_CAI_TIEN_LUYEN_DOC.md). Nguồn được ghi là giọng tổng hợp, không gán CC0 hoặc coi metadata là duyệt ngữ âm. Công cụ WER đọc dữ liệu thật, chưa công bố độ chính xác giọng trẻ.

Giới hạn còn lại: micro vật lý, Android/iPhone/Safari thật, nghe duyệt chuyên môn và đánh giá tập giọng trẻ. Chi tiết thay đổi, lỗi test cũ đã loại trừ và checklist tại [kết quả cải tiến](../KET_QUA_CAI_TIEN_LUYEN_DOC.md), báo cáo mô tả tại [BAO_CAO_LUYEN_DOC.md](../BAO_CAO_LUYEN_DOC.md).


## Cập nhật chặng âm đọc mẫu — 01/12/2026

Đã thêm 8 MP3 giọng người thật CC0, ưu tiên phát local trước khi dùng TTS: ba, bò, chim, chó, cá, giày, hoa, mèo. Nguồn và checksum tại `frontend/public/reading-samples/manifest.json`/`SOURCES.md`; script tải/kiểm tra tại `ai-server/tools/fetch_reading_samples.py`. Không cần voice Việt của hệ điều hành để phát tám bản này. Chưa có đầy đủ: còn 117/125 văn bản mẫu/ví dụ; Wikimedia trả HTTP 429 nên script đã dừng, không thay từ hay dấu để giả đủ học liệu.

Controller audio dùng chung đã xử lý việc phát muộn sau khi ghi âm, âm lượng/mute không cập nhật, bản ghi phát chồng mẫu/tiếng con vật, trạng thái không kết thúc. Quyền micro tới muộn khi ẩn tab và lỗi từ request cũ đều được hủy đúng. Resume trò chơi giữ phiên khi lỗi tạm; vùng chạm chính ít nhất 44 px và chữ/nút tăng tương phản.

**Build/lint đạt; toàn bộ 21/21 E2E đạt (2,7 phút)**, gồm 13 kịch bản cũ và 8 mới trong `reading-audio.spec.ts`. Verify-only kiểm hash/decoder cả 8 file đạt. Chrome đã phát đủ 8 MP3 với thời gian phát thực tăng; mẫu “mèo” được phát mà không có TTS Việt. Đã mở xem `frontend/test-results/reading-local-sample.png`. Sau chỉnh câu fallback, kiểm tra riêng trường hợp đó 1/1 đạt. Không sửa backend, database, dependency hay model trong chặng này; các kết quả Java/AI unit bên dưới thuộc lần trước, E2E vẫn gọi mô hình và dữ liệu thật.

Giới hạn micro vật lý/Safari/Android/iPhone và đánh giá giọng trẻ vẫn giữ nguyên. Những mục mô tả TTS là nguồn duy nhất trong báo cáo ngày 30/11 bên dưới là lịch sử và được thay thế bởi ưu tiên bản thu local ở chặng này.

## Báo cáo trước chặng âm đọc mẫu

Triển khai tiếp trên source hiện tại theo MASTER PROMPT, giữ nguyên tài khoản, hồ sơ và module viết. Không tạo website/database độc lập, không train hoặc thay trọng số model. Các phần khảo sát, FastAPI/PhoWhisper đã có được giữ lại; công việc tiếp tục từ gateway Spring và giao diện đọc còn thiếu.

## Những phần đã triển khai

- `/hoc-doc`: bản đồ học tập cùng Pip, số liệu từ backend và cổng chuyển đọc/viết giữ phiên và hồ sơ.
- `/hoc-doc/the-gioi/{alphabet,animals,plants,fruits,objects,sentences}`: thư viện có tìm/lọc, tổng 109 nội dung từ 9 nhóm bài. Đủ 29 chữ hoa/thường; tên chữ và từ ví dụ được phân biệt, ví dụ không tự trở thành đáp án ASR.
- `/hoc-doc/luyen-doc/:itemId`: nghe mẫu, xin quyền micro, ghi/dừng/nghe lại/chọn file, gửi multipart, transcript và từng từ khớp/thay thế/thiếu/thừa. Giải phóng micro khi đổi bài/bé/rời trang/ẩn tab; không tự ghi hoặc tải lên.
- `/hoc-doc/tro-choi`: bảy trò nghe/chọn hình, nhìn hình đọc tên, tìm chữ đầu, ghép chữ, nghe đọc theo, tìm con vật bằng tiếng kêu và ghép hình/từ. Có ba mức độ, phiên tiếp tục sau tải lại, thao tác chạm/kéo thả và kiểm tra đáp án trên server. Hai trò giọng nói cần bài ASR thật đã lưu của đúng bé/nội dung, không nhận cờ đúng từ client.
- `/hoc-doc/thanh-tich`: sao, XP, cấp, huy hiệu và bộ sưu tập từ hoạt động thực. Sao chỉ từ trò đã hoàn thành; không cấp điểm phát âm. Retry không cộng thưởng hai lần.
- `/hoc-doc/hanh-trinh`, `/hoc-doc/ba-me`: lịch sử phân trang, transcript, biểu đồ ngày, tiến độ, chuỗi ngày học, số liệu viết dùng chung hồ sơ. Phân biệt thời gian học đang hoạt động và tổng thời lượng bản ghi.
- Audio Manager: chỉ giọng TTS tiếng Việt; nếu không có thì báo rõ. Sáu tiếng con vật thật có OGG/MP3 local, nguồn/tác giả/giấy phép/checksum tại `frontend/public/reading-audio/SOURCES.md` và `sources.json`. Nhạc và hiệu ứng Web Audio tự tạo, chỉ phát theo thao tác, có mute/âm lượng và dừng trước ghi âm.

## API và database

Luồng chính: React → Axios/JWT → Spring Boot → FastAPI `/speech/transcribe` → PhoWhisper local → server đối chiếu → MySQL → UI.

- `GET /api/reading/lessons`, `/lessons/{id}`, `/items/{id}`: học liệu source có ID ổn định, không dùng tiến độ demo.
- `POST /api/reading/attempts`: multipart `file`, `studentId`, `itemId`, `requestId`; đáp án lấy từ catalog trên server. Kiểm ownership trước nhận dạng và lúc lưu. Chuẩn hóa NFC/hoa thường/khoảng trắng/dấu câu, giữ dấu tiếng Việt; không gửi đáp án cho predictor.
- `GET /api/reading/attempts/{id}`, `/students/{id}/history`, `/students/{id}/summary`: chỉ hồ sơ thuộc tài khoản.
- `POST /api/reading/games`, `GET /games/{id}`, `POST /games/{id}/answers`: câu hỏi, đáp án và thưởng phía server; UUID chống trùng.
- `POST /api/reading/students/{id}/activity`: `START/PULSE/END`, đồng hồ server, giới hạn 30 giây mỗi khoảng, chống cộng thời gian chồng giữa các tab. Client chỉ gửi nhịp khi tab hiện và có thao tác gần đây; không tự gửi số giây hoặc nhận thưởng theo thời gian.
- `/api/speech/health`, `/api/speech/transcribe`: gateway có xác thực, kiểm DTO trả về, MIME/dung lượng/timeout và lọc lỗi nội bộ.
- V8 tạo `reading_attempts`, `reading_progress`, `reading_game_sessions`, `reading_game_answers`; V9 tạo `reading_activity_sessions`. Không sửa migration cũ hoặc ghi lại bài/điểm viết. Database hiện tại có 26 bảng nghiệp vụ; MySQL 8.4.4, cấu hình local hiệu lực cổng 3307.

ASR thành công mới lưu attempt/progress nguyên tử; lỗi AI không tạo lượt hoàn thành. Không giữ transaction trong lúc chờ model, không lưu audio thô. Cùng UUID/payload trả attempt đã có; UUID dùng cho payload khác trả 409.

## File mới và chỉnh sửa

Frontend mới:

- `src/pages/ReadingPage.tsx`, `ReadingGames.tsx`, `ReadingPage.css`.
- `src/components/ReadingPractice.tsx`, `ReadingArt.tsx`, `reading-types.ts`.
- `src/hooks/useAudioRecorder.ts`, `useReadingAudio.ts`, `useReadingActivity.ts`.
- `public/reading-audio/*`: sáu bản thu ở hai định dạng và tài liệu nguồn.
- `e2e/reading.spec.ts`, `local-settings.ts`, `run-local-suite.cjs`, `support/E2ePasswordHash.java`.

Frontend chỉnh sửa: `src/App.tsx` thêm route/menu/cổng đọc–viết và lazy load; README/DESIGN; năm spec cũ dùng cấu hình YAML/properties chung, sửa dọn fixture theo phụ thuộc thông báo/nhận xét. Không xóa kịch bản hoặc vô hiệu test cũ.

Backend mới: `ReadingController`, `SpeechController`, DTO `ReadingDtos`, `SpeechDtos`; service `ReadingCatalog`, `ReadingComparisonService`, `ReadingService`, `ReadingPersistence`, `ReadingGameService`, `ReadingActivityService`, `SpeechService`; `reading/catalog.json`; migration V8/V9; `ReadingApiTests`, `SpeechServiceTests`.

Backend chỉnh sửa: `SecurityConfig`, `ApiExceptionHandler`, `StudentService`, `BackendApplicationTests`, README. Mở rộng DBML theo migration mới; không tự sửa các lệch V6 lịch sử. Không đổi credentials thật hoặc thay đổi config/V7 người dùng đã sửa sẵn.

AI bổ sung: WAV CC0 `tests/fixtures/reading-speech.wav`, lời chép/nguồn/hash, script tải lại; test speech tự tìm fixture và đối chiếu lời chép; `.gitignore` cho phép đúng WAV nhỏ này, vẫn bỏ qua model nặng. Pipeline nhận dạng nét và trọng số không đổi; hash đã kiểm tra lại.

Thành phần dùng lại: auth/JWT, WorkspaceProvider/chọn bé, Axios và useResource, shell/menu, Loading/ErrorPanel, Pip và phong cách font hiện có. DrawingCanvas, PracticePage, useRecognition và API viết được bảo toàn.

## Bằng chứng kiểm thử

- Java: `gradlew.bat test bootJar` với JDK 21, **44/44 đạt**, gồm test cũ và gateway/ownership/đối chiếu/persistence/idempotency/game/activity mới. Kiểm tra lại 9 ReadingApiTests sau assertion client tự gửi số giây cũng đạt.
- Frontend: `npm run build` (TypeScript + Vite) và `npm run lint` đạt. Module đọc được lazy load; bundle chính còn cảnh báo kích thước khoảng 540 KB, không phải lỗi build.
- AI: `python -X utf8 -B -m unittest discover -s tests -v`: **31 đạt, 1 SKIP / 32**. SKIP duy nhất cần project train ngoài ổ D không truy cập được; checkpoint đóng gói và cả ba model viết được kiểm thử thật.
- HTTP thật PhoWhisper: WAV CC0 lời người đọc “mèo”, 1,0533125 giây → HTTP 200, transcript **MÈO**, inference khoảng **2.890,668 ms** trên CPU. Hash model `68be1132662ee33a22d8ad80f59daf4825175e088fc698f5ae102cbd8c10ab9a`. Đây là smoke test một từ, không phải benchmark giọng trẻ.
- Chrome: lượt toàn bộ **12/12 E2E đạt**, khoảng 1,9 phút. Bao gồm sáu kịch bản viết/auth/admin cũ và sáu kịch bản đọc: 12 màn ở bốn độ rộng; giữ phiên/đổi bé/reload; micro ảo dùng WAV lời nói thật qua MediaRecorder; từ chối quyền; dừng tracks khi rời trang; silence/mất mạng; ASR/đối chiếu/lưu/reload; retry không trùng; bảy trò thật, gồm hai trò giọng nói hoàn thành bằng attempt ASR thật.
- Native Chrome đã tải/giải mã/phát đủ **12 file OGG/MP3** local. Không thay API thành công hoặc transcript bằng dữ liệu giả. Các test ép lỗi chỉ dùng cho nhánh thất bại/boundary; E2E gọi dịch vụ và database thật.
- Chặng V9 chạy riêng kiểm tra ASR/lưu và đồng hồ hoạt động: **2/2 đạt**, 25,8 giây. Tổng **13 kịch bản E2E duy nhất đã chạy đạt**, gồm lượt toàn bộ12 và kiểm tra bổ sung; không phải một lượt chạy toàn bộ13.

Đã mở xem screenshot thực tế: `frontend/test-results/reading-1440-0.png` (trang chủ), `reading-390-1.png` (chữ cái), `reading-390-7.png` (practice), `reading-real-result.png` (transcript thật), `reading-real-transcript.png` (lịch sử), `reading-achievements-earned.png` (thưởng), `reading-parent-activity.png` (thời gian học). Screenshot dùng hồ sơ kiểm thử; không chụp dữ liệu trẻ thật.

Đã sửa các lỗi phát hiện: hash JSON xuống dòng trước đó; dọn fixture bị khóa ngoại; micro còn sống trong thời điểm chuyển màn; dữ liệu voice-game cũ khi ghi lại; hình minh họa/ví dụ chữ chưa đúng; bộ lọc thiếu con vật; harness Playwright không có binary multipart đầy đủ. Tài khoản ADMIN E2E UUID chỉ tồn tại trong test và đã được dọn, không đổi admin đang dùng.

## Giới hạn đã ghi nhận

- Chưa kiểm thử micro vật lý, máy Android/iPhone thật hoặc Safari/WebKit. Chrome desktop và bốn viewport đã kiểm tra; thiết bị micro trong automation là thiết bị ảo dùng bản thu thật. MP3 là fallback tương thích, chưa phải bằng chứng Safari thực chạy thành công.
- Chrome của môi trường kiểm thử không có giọng TTS tiếng Việt: đã kiểm tra thông báo fallback; không khẳng định đã nghe mẫu TTS thành công trên máy này. Thiết bị có giọng vi-VN dùng giọng đó; thiết bị thiếu cần cài giọng hoặc phụ huynh đọc mẫu. Sáu tiếng con vật local đã phát được thật.
- Chưa đo độ chính xác trên giọng trẻ, chất lượng phát âm/âm vị/thanh điệu, latency ở quy mô nhiều người hoặc GPU. Kết quả chỉ nói về nhận dạng và độ khớp nội dung.
- Thời gian học là ước lượng hoạt động theo nhịp server và trạng thái tương tác, không phải phép đo sự tập trung. Không cộng theo thời gian tab bị bỏ quên vô hạn; không dùng chỉ số này để thưởng.
- Chưa có CRUD quản trị catalog đọc, bộ thu âm mẫu giọng Việt cho mọi từ, hoặc truyện dài. Catalog source và câu ngắn hiện đã có; đây là phần mở rộng, không giả định đã triển khai.

## Chạy và xem

Các server QA đang chạy local: frontend `http://127.0.0.1:15173/hoc-doc`, Spring 18080, AI 18000. Đăng nhập PARENT rồi chọn/tạo hồ sơ. Restart Spring kết thúc các JWT trong RAM, cần đăng nhập lại.

Chạy bình thường bằng lệnh trong README của ba dịch vụ (8000/8080/5173). Để chạy lại E2E với cổng QA hiện tại:

```powershell
cd frontend
node e2e/run-local-suite.cjs
```

Runner đọc config local, tạo BCrypt ADMIN fixture UUID riêng, chạy Chrome và dọn đúng fixture; không in password/token. Không commit dữ liệu model nặng, venv, file cấu hình bí mật hoặc kết quả test.
