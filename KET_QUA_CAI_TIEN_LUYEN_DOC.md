# KẾT QUẢ CẢI TIẾN LUYỆN ĐỌC — 17/12/2026

## Cập nhật mức khớp và lời động viên — 17/12/2026

Yêu cầu mới bổ sung **mức khớp theo âm đầu–vần–thanh của văn bản ASR**. Không đổi sao thưởng, XP, tiến độ, migration hay checkpoint; model vẫn chỉ nhận audio, không nhận đáp án. Các số liệu 16 Java/24 E2E ở phần báo cáo trước bên dưới là kết quả lịch sử.

### Lỗi gửi bài: nguyên nhân đã tái hiện

Trên backend 8080 đang chạy, cùng token **PARENT** và hồ sơ mới thuộc đúng tài khoản: /auth/me trả 200/PARENT, GET tra mã lượt trả **403**, nhưng POST bài animal-dog trả **200** và transcript thật MÈO. Đây là backend cũ chưa nạp endpoint tra mã lượt mới; đường dẫn lỗi bị lớp bảo mật trả thành thông báo quyền. Không có bằng chứng token phụ huynh bị tab giáo viên ghi đè.

Đã sửa riêng [readingSubmission.ts](frontend/src/api/readingSubmission.ts): nếu endpoint tra mã trả 403/404/405, kiểm lại /auth/me phải là PARENT và danh sách /students phải có bé đó trước khi gửi POST với **cùng UUID**. POST vẫn kiểm quyền và chống trùng ở backend; không nới SecurityConfig, không đổi client đăng nhập hoặc lưu token. Đã thử lại bằng Chrome thật trên frontend 5173/backend 8080: gửi animal-dog thành công, kết quả hiện, token phụ huynh giữ nguyên; dữ liệu thử đã dọn.

Test hai tab đăng nhập giáo viên bằng form thật xác nhận sessionStorage của tab phụ huynh không đổi và bài đọc vẫn gửi được. Token giáo viên vẫn nhận 403 ở API đọc; phụ huynh khác bị chặn hồ sơ không thuộc tài khoản. Nguồn: [reading-permissions.spec.ts](frontend/e2e/reading-permissions.spec.ts), [ReadingApiTests.java](backend/src/test/java/com/example/backend/ReadingApiTests.java).

### Đã thay đổi gì?

| Vấn đề | Thay đổi | File chính | Kiểm tra/kết quả |
| --- | --- | --- | --- |
| Lỗi quyền giả ở bước tra mã | Tương thích backend cũ nhưng vẫn xác minh PARENT/hồ sơ và giữ UUID. | [readingSubmission.ts](frontend/src/api/readingSubmission.ts) | Gửi thật animal-dog trên Chrome/8080 đạt; test backend cũ, hai tab, teacher/foreign child đạt. |
| Chưa có mức khớp từng phần | Backend tách dấu thanh, giữ hình dạng nguyên âm, lấy âm đầu/vần rồi căn chỉnh các tiếng. | [ReadingMatchEvaluator.java](backend/src/main/java/com/example/backend/service/ReadingMatchEvaluator.java), [ReadingComparisonService.java](backend/src/main/java/com/example/backend/service/ReadingComparisonService.java) | Chó/chó=100%; chó/cho và chó/khó=66,66%; chó/mèo=0%. |
| Ngưỡng/làm tròn | So các số đếm nguyên để chọn mức; hiển thị cắt xuống 2 số lẻ; chỉ đủ mọi phần mới correct=true/100%. | [ReadingMatchEvaluator.java](backend/src/main/java/com/example/backend/service/ReadingMatchEvaluator.java) | Kiểm 49/50/74/75/99/100 và 99.999% không thành 100%. |
| Động viên/chỗ luyện | Trả đúng 4 câu đã yêu cầu, 1–4 sao trang trí và gợi ý âm đầu/vần/thanh hoặc tiếng thiếu/thừa. | [ReadingDtos.java](backend/src/main/java/com/example/backend/dto/ReadingDtos.java), [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx), [ReadingPage.css](frontend/src/pages/ReadingPage.css) | Test các mức và thao tác nghe mẫu/đọc lại; sao trang trí không cộng thưởng. |
| Lịch sử/tiến độ | Lưu readingMatch có version trong comparison_json hiện có; JSON cũ thiếu trường vẫn đọc được. | [ReadingPersistence.java](backend/src/main/java/com/example/backend/service/ReadingPersistence.java), [reading-types.ts](frontend/src/components/reading-types.ts), [ReadingPage.tsx](frontend/src/pages/ReadingPage.tsx) | Test lưu/mở lại mức 66,66%; JSON cũ không bị chấm lại; XP/sao và matched_attempts vẫn theo quy tắc cũ. |
| Lỗi/im lặng | Không tạo kết quả mức khớp khi chưa nhận dạng được hoặc API lỗi. | [ReadingComparisonService.java](backend/src/main/java/com/example/backend/service/ReadingComparisonService.java), [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx) | Empty/space/dấu câu bị từ chối; test im lặng cũ và lỗi hệ thống không hiện điểm 0%. |

### Công thức và giới hạn diễn giải

Mỗi tiếng hợp lệ có âm đầu (nếu có), vần và thanh. Ví dụ chó = ch/o/sắc; cho = ch/o/ngang, nên khớp 2/3 phần. Tiếng bắt đầu bằng nguyên âm không có âm đầu thì chỉ có 2 phần. Nếu bản nhận dạng thêm âm đầu không có ở mẫu, phần thừa đó cũng bị tính chưa khớp.

Căn chỉnh tiếng bằng quy hoạch động: thay thế có chi phí số phần chưa khớp; thiếu/thừa tiếng có chi phí toàn bộ phần của tiếng đó. Tổng phần là các loại phần có mặt trong mỗi cặp đã căn chỉnh; tiếng thiếu/thừa không nhận phần khớp. Tỉ lệ gốc = matchingParts / totalParts; phần trăm hiển thị = floor(matchingParts × 10000 / totalParts) / 100, riêng đủ mọi phần là 100.

Với chữ cái, chọn kết quả tốt nhất trong acceptedTexts của catalog; các tên như b/bờ/bê hoặc e lờ được xét. Tên chữ dạng ký tự phụ âm đơn không có nguyên âm được đối chiếu nguyên ký tự, không tự bịa ra vần hay thanh. Vẫn giữ dấu nguyên âm như ă/â/ê/ô/ơ/ư, chỉ tách riêng dấu thanh.

| Mức gốc | Lời hiển thị | Sao trang trí |
| --- | --- | --- |
| Dưới 50% | Bé đã mạnh dạn đọc rồi! Mình nghe mẫu và thử lại nhé. | 1 |
| Từ 50% đến dưới 75% | Bé làm được một nửa rồi đó! Đọc chậm thêm chút nha. | 2 |
| Từ 75% đến dưới 100% | Gần đúng hết rồi! Chỉ còn một chút xíu nữa thôi. | 3 |
| Đủ 100% | Tuyệt vời! Bé đọc khớp hoàn toàn rồi! | 4 |

Sao ở đây **không cộng vào sao thưởng**. Các trường matched/accuracy cũ tiếp tục phục vụ quy tắc tiến độ/trò chơi cũ; mức khớp hiển thị nằm trong comparison.readingMatch. Vì vậy 66,66% mới không được dùng để tự tăng matched_attempts hay sửa lại bài đã lưu trước đây.

Đây là so khớp cấu trúc chữ của **lời máy nghe được**, không phải phép đo phát âm/thanh điệu trên audio; lỗi ASR vẫn có thể làm mức khớp thấp. Không công bố độ chính xác model từ những kiểm tra này.

### Kiểm thử mới

- **27/27 Java đạt**: 13 ReadingApiTests, 9 ReadingMatchTests, 1 concurrency và 4 SpeechServiceTests. Có các cặp chó/chó, chó/cho, chó/khó, chó/mèo, thiếu/thừa tiếng, không có âm đầu, tên chữ, không có lời, các mốc động viên và JSON cũ.
- Build/lint frontend và bootJar đạt. AI thật đang dùng checkpoint local hiện có, không đổi model hoặc gửi đáp án cho model.
- **30/30 E2E đạt trong một lượt chạy cô lập với AI QA18000 và backend QA18080 riêng**. Bộ mới kiểm backend cũ trả 403, hai tab PARENT/TEACHER, bảo vệ hồ sơ, nhận dạng thật MÈO → mẫu chó/mèo, và bản TTS công khai cho → mẫu chó; không giả transcript thành công.
- Hai lượt trước dùng chung AI8000 với web đang mở nên có ca SPEECH_BUSY, gồm lượt có probe chạy song song và lượt có số retry khác giả định test. Giao diện giữ đúng UUID; test trò đọc được chỉnh chỉ chờ qua SPEECH_BUSY, lỗi khác vẫn thất bại. Đã tách riêng AI QA18000, backend QA18080 và chạy lại đủ30/30 đạt, không nới assertion về số lần retry.
- Bản TTS “cho” phục vụ kiểm luồng nhận dạng và công thức, không được gọi là dữ liệu giọng trẻ hay benchmark.

### Chưa kiểm tra

Chưa micro vật lý, Safari/iPhone/Android thật, chuẩn ngữ âm giáo dục hoặc độ chính xác giọng trẻ. Việc tách tiếng là quy tắc chữ viết trong code, chưa có bộ tách âm vị từ audio. PENDING và chống suy luận trùng vẫn có giới hạn process như báo cáo trước.

Backend8080 đã nạp JAR cuối và health200; log xác nhận schema kids_handwriting đã ở V12, No migration necessary. Web5173 gửi bản TTS cho ở animal-dog bằng Chrome trả66,66%, lưu2/3 phần, correct=false,2 sao trang trí; summary attempts=1/matchedAttempts=0/stars=0/xp=2. Fixture live UUID được dọn; QA schema và ba dịch vụ QA đã dọn. Giữ AI8000/frontend5173 và backend8080 mới đang chạy. Cần đăng nhập lại do restart backend; không commit/push.


## B?o c?o ?n ??nh tr??c khi th?m m?c kh?p

Đã cải tiến riêng luồng luyện đọc. Không commit/push; không sửa V8/V9, checkpoint, công thức so khớp, sao/XP hoặc cách tính đã hoàn thành. Các file Story chưa commit được giữ nguyên. Báo cáo mô tả đã cập nhật tại [BAO_CAO_LUYEN_DOC.md](BAO_CAO_LUYEN_DOC.md).

## Đo hiện trạng trước khi sửa

Đã dùng frontend QA 15173 → backend QA 18080 → AI QA 18000, trên schema MySQL thử riêng, không dùng dữ liệu ứng dụng. MySQL QA là 8.4.4; các migration V1–V12 có sẵn trong source đã áp trên schema này, có 5 bảng reading_*. Không tạo migration mới cho các sửa luyện đọc.

| Kiểm tra ban đầu | Kết quả | Nguyên nhân/giới hạn |
| --- | --- | --- |
| ReadingApiTests + SpeechServiceTests | 12/12 đạt: 9 + 3. | Kiểm thử backend dùng database QA thật, speech có đối tượng thay thế ở test ranh giới. |
| AI startup / test_speech_api.py | Không khởi động/import được. | Venv thiếu cv2; sau bổ sung còn thiếu onnxruntime, dù cả hai đã khai báo trong requirements. |
| reading.spec.ts + reading-audio.spec.ts | 11/17 đạt, 6 lỗi. | 3 lỗi do AI không chạy; 3 test audio giả định nguồn cũ hoặc chưa chặn WAV. |
| Frontend build / lint | Đạt / đạt. | Không có lỗi TypeScript hay lint trước sửa. |
| Học liệu | 109 nội dung, 125 văn bản mẫu/ví dụ khác nhau; phủ file 40/125. | Còn 85 văn bản chưa có file; bản thu người thật có 8 file nhưng code chỉ chọn 1 khi các manifest đầy đủ. |

Nguồn kiểm tra: [ReadingApiTests](backend/src/test/java/com/example/backend/ReadingApiTests.java), [SpeechServiceTests](backend/src/test/java/com/example/backend/SpeechServiceTests.java), [test_speech_api.py](ai-server/tests/test_speech_api.py), [reading.spec.ts](frontend/e2e/reading.spec.ts), [reading-audio.spec.ts](frontend/e2e/reading-audio.spec.ts), [catalog](backend/src/main/resources/reading/catalog.json), [bộ phát](frontend/src/audio/readingAudio.ts).

Kế hoạch đã nêu trước sửa: khôi phục dependency và sửa test lệch → ưu tiên người đọc/bổ sung mẫu → xử lý busy/gửi lại → lọc lịch sử/micro/lời hiển thị → công cụ WER và cập nhật tài liệu.

Các vấn đề được loại trừ: lỗi test fallback không chứng minh hệ thống tạo âm giả, vì test bỏ sót nguồn WAV; test mất phản hồi ban đầu thiếu byte multipart do route.fetch của Playwright, không phải API tự làm mất audio. Đã sửa cách kiểm tra đúng nguồn và dùng WAV thật/UUID của trình duyệt để kiểm nhánh mất phản hồi. Không sửa auth hoặc các chức năng ngoài luyện đọc khi gặp lỗi setup do chạy biên dịch đè lên class của backend QA đang chạy; đã khởi động lại QA sau khi biên dịch xong. Nguồn: [hai bộ E2E](frontend/e2e/reading-audio.spec.ts), [test mất phản hồi](frontend/e2e/reading.spec.ts).

## Bảng kết quả

| Vấn đề | Đã sửa gì | File | Cách kiểm tra | Kết quả |
| --- | --- | --- | --- | --- |
| AI không import được | Cài cv2 và onnxruntime còn thiếu theo requirements hiện có, giữ các dependency khác; không sửa main.py hay model. | [requirements.txt](ai-server/requirements.txt), [speech test](ai-server/tests/test_speech_api.py) | Khởi động AI, health, nhận dạng WAV thật và toàn bộ speech tests. | AI ready, loadAttempts=1; 23/23 test đạt. |
| Giọng máy ghi đè người đọc | Ghép manifest để bản thu người thật ghi đè khi cùng khóa; giữ đường phát âm chuyên biệt hiện có. | [readingAudio.ts](frontend/src/audio/readingAudio.ts), [audio E2E](frontend/e2e/reading-audio.spec.ts) | Test đúng URL MP3 người thật khi ba nguồn cùng có văn bản; phát không cần voice Việt. | Đạt; 8 văn bản có bản thu người thật được ưu tiên. |
| Thiếu file nghe mẫu | Chỉ tạo văn bản đọc còn thiếu bằng Edge TTS, kiểm stream/từ provider, xuất JSON và trang nghe duyệt. | [complete_reading_samples.py](ai-server/tools/complete_reading_samples.py), [manifest](frontend/public/learning-voice/manifest.json), [review](frontend/public/learning-voice/reading-review.html) | Đếm lại, kiểm SHA-256 và giải mã từng file; so số mẫu sau khi hợp nhất nguồn. | Thêm 85 file thật, phủ 125/125; còn 0. Chưa nghe duyệt chuyên môn. |
| SPEECH_BUSY bị biến thành lỗi chung | Trả code=SPEECH_BUSY và Retry-After; giao diện thử lại 3 lần sau 2/4/8 giây, có hủy/thử lại. | [SpeechService](backend/src/main/java/com/example/backend/service/SpeechService.java), [SpeechErrorAdvice](backend/src/main/java/com/example/backend/controller/SpeechErrorAdvice.java), [readingSubmission](frontend/src/api/readingSubmission.ts) | Gateway test, test busy/giữ cùng UUID/hủy không tự gửi tiếp. | Đạt; lỗi khác không bị gán là busy. |
| Mất phản hồi/gửi nhiều lần | API tra SAVED/PENDING/NOT_FOUND; chặn suy luận trùng cùng mã trong process; giữ mã/hash qua reload theo bài hoặc phiên/câu trò đọc. | [ReadingService](backend/src/main/java/com/example/backend/service/ReadingService.java), [ReadingController](backend/src/main/java/com/example/backend/controller/ReadingController.java), [ReadingPractice](frontend/src/components/ReadingPractice.tsx), [readingSubmission](frontend/src/api/readingSubmission.ts), [ReadingGames](frontend/src/pages/ReadingGames.tsx) | Test gửi đồng thời, click 3 lần, mất phản hồi sau lưu, reload/chọn lại file, retry sau hủy. | Đạt; cùng mã chỉ lưu 1 lượt và kiểm kết quả trước khi POST lại. |
| Lịch sử lọc sai phạm vi | Điều kiện onlyUnmatched áp trên SQL trước COUNT/LIMIT/OFFSET; đổi lọc về trang đầu. | [ReadingPersistence](backend/src/main/java/com/example/backend/service/ReadingPersistence.java), [ReadingPage](frontend/src/pages/ReadingPage.tsx) | Java tạo 45 lượt, 25 chưa khớp ở hai trang 20/5; E2E kiểm query và dữ liệu trả về. | Đạt; tổng và phân trang theo toàn bộ dữ liệu đã lọc. |
| Micro thiếu thông báo cụ thể | Tách lỗi từ chối, thiếu thiết bị, thiết bị bận, định dạng không hỗ trợ; giải thích tự dừng 30 giây; hỗ trợ MP4/AAC. | [useAudioRecorder](frontend/src/hooks/useAudioRecorder.ts), [ReadingPractice](frontend/src/components/ReadingPractice.tsx), [speech tests](ai-server/tests/test_speech_api.py) | E2E quyền/lifecycle/lỗi thiết bị/dừng theo đồng hồ; decoder kiểm ngắn/dài/im lặng/WebM/MP4. | Đạt ở Chrome micro ảo và giải mã; chưa xác minh Safari/micro thật. |
| Dễ hiểu nhầm kết quả là điểm phát âm | Hiện rõ “lời máy nghe được”, so khớp với bài mẫu và máy có thể nghe nhầm, cả trước và sau gửi. | [ReadingPractice](frontend/src/components/ReadingPractice.tsx) | E2E nhận dạng thật; xem ảnh desktop và practice 390px. | Đạt; không thêm điểm phát âm hoặc đổi công thức. |
| Chưa có công cụ WER | Đọc audio/lời chép thật hoặc transcript thật đã có; tính WER theo tổng lỗi/tổng đơn vị tham chiếu và tỉ lệ câu khớp. | [evaluate_reading_asr.py](ai-server/tools/evaluate_reading_asr.py), [hướng dẫn](ai-server/tools/READING_ASR_EVALUATION.md), [test thuật toán](ai-server/tests/test_reading_asr_evaluation.py) | 5 test: chuẩn hóa giữ dấu, phép đếm lỗi, WER có thể >1, câu khớp, dữ liệu đầu vào. | 5/5 đạt; chưa có dữ liệu giọng trẻ nên không báo accuracy. |
| Tài liệu lệch | Cập nhật báo cáo, API/history/source audio, trạng thái và giới hạn; giữ phần nghiệm thu cũ có nhãn lịch sử. | [báo cáo](BAO_CAO_LUYEN_DOC.md), [READING_ACCEPTANCE](project-memory/READING_ACCEPTANCE.md), [STATUS](project-memory/STATUS.md), [frontend README](frontend/README.md), [backend README](backend/README.md), [AI README](ai-server/README.md) | Mở lại đường dẫn, đếm lại dữ liệu, diff/check phạm vi. | Đã cập nhật theo code và kết quả chạy hiện tại. |

Phần dùng chung bắt buộc sửa là thứ tự chọn file của [readingAudio.ts](frontend/src/audio/readingAudio.ts). Manifest learning-voice được thêm học liệu nhưng các file nguồn cũ không bị thay nội dung; API client/exception handler chung và code các chức năng khác không sửa. [SpeechErrorAdvice](backend/src/main/java/com/example/backend/controller/SpeechErrorAdvice.java) chỉ áp dụng controller đọc/speech.

## Số liệu trước và sau

| Chỉ số | Trước | Sau |
| --- | --- | --- |
| Nhóm/nội dung đọc | 9 / 109 | 9 / 109, giữ nguyên 29 chữ, 77 từ/cụm từ, 3 câu. |
| Văn bản mẫu/ví dụ khác nhau | 125 | 125. |
| Có file phù hợp / thiếu file | 40 / 85 | 125 / 0. |
| File giọng người thật | 8 | 8; được ưu tiên cho cả 8 văn bản tương ứng. |
| Mục learning-voice / mục complete | 61 / 60 | 146 / 145. |
| File TTS mới | 0 | 85, tổng 218,692 giây sau giải mã. |
| Nguồn cuối được chọn cho bài đọc | 1 người thật + 22 phonics + 17 learning-voice | 8 người thật + 17 phonics + 100 learning-voice. |
| Tổng thời lượng file được chọn | 55,612417 giây | 273,849583 giây; không phải thời lượng trẻ đã luyện. |
| Java đọc/speech | 12/12 | 16/16: ReadingApiTests 11, SpeechServiceTests 4, concurrency 1. |
| Python speech | Import lỗi | 23/23. |
| E2E đọc | 11/17 | 24/24 trong một lượt cuối. |
| Test công cụ WER | Chưa có | 5/5, chỉ kiểm thuật toán. |
| Frontend build/lint | Đạt/đạt | Đạt/đạt. |

Số file/tổng thời lượng được đếm từ manifest hợp lệ, hash kiểm bằng SHA-256, thời lượng tính từ tổng samples/sample_rate sau giải mã bằng PyAV. Script đếm chạy lại nằm trong mục 6 của [BAO_CAO_LUYEN_DOC.md](BAO_CAO_LUYEN_DOC.md). Không dùng số file âm thanh làm số mẫu huấn luyện model. Hash checkpoint đọc lại: 68be1132662ee33a22d8ad80f59daf4825175e088fc698f5ae102cbd8c10ab9a, giữ nguyên so với trước.

Danh sách file mới đầy đủ: [reading-review.json](frontend/public/learning-voice/reading-review.json). Nghe duyệt tại [reading-review.html](frontend/public/learning-voice/reading-review.html) khi frontend phục vụ thư mục public. File mới ghi nguồn giọng tổng hợp Microsoft Edge/Hoài My, không gán CC0. Nếu phải thêm dấu chấm cuối để provider chốt câu, requestedText/providerText ghi đúng yêu cầu và văn bản thực gửi; không đổi từ hoặc dấu tiếng Việt.

Văn bản còn thiếu sau các lượt thử: **Không còn văn bản thiếu file (0/125)**. Provider từng trả ConnectionClosedBeforeAudio, đóng kết nối với mã 1006 trước audio; chỉ file tạo thành công mới vào manifest. Chạy lại complete_reading_samples.py để tiếp tục phần chưa có, --verify-only để kiểm mà không tạo mẫu.

## Kiểm thử và bằng chứng

Các lệnh đã chạy: Gradle test lọc ReadingApiTests, SpeechServiceTests, ReadingRequestConcurrencyTests; Python unittest discover cho test_speech_api.py và test_reading_asr_evaluation.py; Playwright reading.spec.ts/reading-audio.spec.ts; npm run build và npm run lint. Java sử dụng schema QA riêng qua DB_NAME; không dùng kết quả đó để nói dữ liệu của phụ huynh đã thay đổi.

Lượt cuối E2E đạt 24/24; các nhánh busy, từ chối quyền, rơi phản hồi được chủ động gây lỗi để kiểm tra. Thành công và dữ liệu lưu đều đến từ API/ASR thật, không giả transcript. Test WER dùng ví dụ thuật toán, không phải kết quả model. Test tự dừng 30 giây dùng đồng hồ JS giả sau khi MediaRecorder có byte; không dùng để khẳng định độ dài audio thực trên Safari.

Đã xem ảnh kết quả desktop và practice 390px trong lượt E2E đầy đủ. Screenshot/build/test output là artifact local bị Git bỏ qua, có thể bị dọn hoặc ghi lại khi chạy bộ tiếp theo. Sau khi tạo đủ 85 file, đã chạy lại 13/13 E2E âm thanh/micro đạt và build lại để dist có đủ file mới.

## Việc chưa làm được và giới hạn

- Mẫu TTS cần con người nghe duyệt; metadata complete và decoder/hash chỉ xác minh kỹ thuật. Đã phủ đủ 125/125 văn bản; đây là mức phủ file, không phải chứng nhận phát âm chuẩn.
- Chưa kiểm micro vật lý, Safari/iPhone/Android thật hoặc dữ liệu giọng trẻ; chưa đo tải nhiều người/GPU.
- PENDING/chặn suy luận trùng hiện có phạm vi process backend; chưa thêm queue phân tán. Hủy chờ không dừng chắc chắn phép tính trên server.
- Khôi phục sau reload cần metadata sessionStorage còn và chọn lại cùng file. Không lưu audio qua reload; không gộp mọi bản thu giống nhau giữa các tab/phiên thành một lượt.
- Chưa có dataset ASR train/val/test hay benchmark giọng trẻ; công cụ WER sẵn sàng nhưng chưa báo số accuracy.
- Giữ nguyên cách chấm, sao/XP và “đã hoàn thành”; không triển khai thay đổi quy tắc giáo dục trong lượt này.

## Checklist con người kiểm tra tay

- [ ] Trên máy thật, cấp micro, đọc, dừng/nghe lại/gửi; so lời máy nhận ra với lời vừa nói.
- [ ] Từ chối quyền, rút micro hoặc để ứng dụng khác chiếm micro; kiểm thông báo và chọn file thay thế.
- [ ] Thử bản ghi quá ngắn, dài hơn 30 giây và im lặng; kiểm thông báo và không có lượt thành công giả.
- [ ] Thử Chrome trên Android và Safari trên iPhone: định dạng ghi thực tế, gửi/giải mã, nghe lại và dừng track khi ẩn tab/rời trang.
- [ ] Nghe duyệt toàn bộ file mới trong trang review: đúng từ, dấu, tên chữ, đủ đuôi câu và tốc độ; ghi riêng mẫu cần sửa.
- [ ] Làm AI bận hoặc ngắt mạng: quan sát giãn 2/4/8 giây, Hủy chờ, giữ bản ghi và Thử gửi lại; kiểm hành trình trước khi tạo lượt khác.
- [ ] Sau mất phản hồi, reload/chọn lại đúng file; kiểm chỉ một lượt đã lưu với cùng mã. Kiểm cả hai trò đọc cần giọng nói.
- [ ] Chuẩn bị lịch sử hơn 20 lượt, bật “chưa khớp”, đổi trang rồi tắt lọc; đối chiếu tổng và từng dòng.
- [ ] Khi có dữ liệu được phép dùng, chuẩn bị lời chép bằng tai theo hướng dẫn WER, ghi đúng checkpoint và bộ kiểm tra; không dùng TTS thay giọng trẻ.

Đã dừng ba dịch vụ QA và xóa đúng schema QA được tạo trong lượt này. Backend/frontend đang có của người dùng ở 8080/5173 và database ứng dụng giữ nguyên. Cần khởi động lại backend và chạy AI theo README để dùng API mới; trang nghe duyệt không cần AI, mở http://localhost:5173/learning-voice/reading-review.html khi frontend đang chạy.
