# Kid Handwriting AI — ngữ cảnh hiện tại

## Mức khớp từng phần và lỗi gửi animal-dog — 17/12/2026

Yêu cầu mới cho phép thêm mức khớp âm đầu/vần/thanh theo transcript, bốn câu động viên và 1–4 sao trang trí; thay cho giới hạn cũ không đổi thang hiển thị, nhưng vẫn giữ sao thưởng, XP, tiến độ và completion. Đã thêm ReadingMatchEvaluator/readingMatch trong comparison_json, không migration; legacy matched/accuracy vẫn giữ cho tiến độ/trò chơi, lịch sử thiếu readingMatch vẫn đọc được và không chấm lại.

Đã tái hiện lỗi thật trên backend8080 cũ: cùng token PARENT/đúng bé, GET requests403 nhưng POST animal-dog200. Nguyên nhân endpoint tra mã mới chưa được process nạp; không phải bằng chứng tab giáo viên ghi đè token. readingSubmission tương thích lỗi403/404/405 ở tra mã bằng cách xác minh /auth/me PARENT và /students có đúng bé trước khi POST cùng UUID; SecurityConfig/auth/client/Workspace không nới hoặc sửa. Đã gửi lại trên Chrome5173→8080 thành công, fixture UUID được dọn. E2E hai tab login giáo viên thật xác nhận sessionStorage phụ huynh không đổi; teacher vẫn403, hồ sơ khác bị chặn.

Mức khớp từ số phần khớp/tổng phần sau căn chỉnh, không ép các mốc25/50/75; tiếng không âm đầu chỉ có vần/thanh, phần thừa/thiếu bị phạt. Chó/cho và chó/khó66,66%; chó/mèo0; đúng100 mới ghi Đọc đúng. Chọn mức động viên bằng số đếm nguyên, phần trăm cắt xuống2 số lẻ để lỗi không bị làm tròn thành100. Không có lời/lỗi hệ thống không chấm0. Giữ ghi chú đây là cấu trúc lời máy nghe được, không phải điểm phát âm.

27Java/build/lint/bootJar đạt; kết quả E2E cuối và trạng thái runtime ghi trong [KET_QUA_CAI_TIEN_LUYEN_DOC.md](../KET_QUA_CAI_TIEN_LUYEN_DOC.md). Chưa micro/điện thoại thật/đánh giá giọng trẻ. Không commit/push hoặc đổi checkpoint/migration; giữ các thay đổi chưa commit có trước.


## Luyện đọc sau ổn định — 17/12/2026

Yêu cầu hiện tại chỉ cải tiến luyện đọc và không commit/push; các quyền đồng bộ Git cũ trong lịch sử không áp dụng tự động. Giữ nguyên điểm so khớp, thưởng và quy tắc hoàn thành; không sửa V8/V9 hay checkpoint.

Bộ phát nghe mẫu ưu tiên bản thu người thật khi trùng khóa. Request luyện đọc có API trạng thái SAVED/PENDING/NOT_FOUND, retry bận 2/4/8 giây và hủy chờ; metadata mã/hash giữ trong sessionStorage theo bé/nội dung hoặc phiên/câu trò đọc, không lưu audio. PENDING/chặn suy luận trùng có phạm vi process backend, bản đã lưu vẫn dùng unique key trong DB; chưa có hàng đợi phân tán. Bộ lọc onlyUnmatched được thực hiện trên SQL trước phân trang.

Có công cụ tạo học liệu TTS còn thiếu kèm trang nghe duyệt, và công cụ WER cho dữ liệu thật. Đã chạy **16 Java, 23 speech, 24 E2E đọc, 5 test WER, build/lint đạt** trên QA riêng; chưa kiểm micro/điện thoại thật hoặc đánh giá giọng trẻ. Xem số liệu âm thanh cuối cùng, giới hạn và phạm vi tại [KET_QUA_CAI_TIEN_LUYEN_DOC.md](../KET_QUA_CAI_TIEN_LUYEN_DOC.md). Những số 85 mẫu thiếu, nguồn audio ưu tiên khác và “chưa chạy” ở các mục lịch sử phải đọc theo thời điểm.


## Đồng bộ mới nhất sau khi người dùng test — 17/12/2026

Người dùng đã test nguyenvanhoang và yêu cầu đồng bộ vào master/GitHub. Đã gộp bản code2efa83c cùng commit ghi chú venvb20cc52 vào mastere591b64, giữ cả lịch sử tài liệu hai phía, báo cáo và DBML. Yêu cầu đồng bộ hiện tại cho phép commit/push để hoàn thành, không áp dụng điểm dừng không tự commit của lượt khảo sát cũ. BackendcompileTestJava/bootJar và frontendbuild/lint sau merge đều đạt; trạng thái commit/remote thực tế xem Git, kết quả và giới hạn ở đầu STATUS.md.

Code nhập có đánh vần/audio mới và StoryController/StoryService/V12 index. Không tự áp V12 lên database trong lượt đồng bộ Git. Môi trường local đã sửa cv2, ba model viết và hai model ONNX đã readiness trong lượt trước; PhoWhisper còn thiếu artifact, Groq chưa cấu hình. Người dùng xác nhận test không được suy diễn thành toàn bộ pipeline đọc/AI ngoài đã sẵn sàng.

Cập nhật: 17/12/2026 — đã giải quyết conflict và stage kết quả merge master local3061add với origin/master a3b4d94 để xử lý push non-fast-forward; đang chờ người dùng commit/push. Trạng thái merge/kiểm tra ghi tại STATUS.md.

## Code mới từ origin/master — 17/12/2026

Đã nhập thay đổi `5261b1e`/`a3b4d94` về AI chấm ảnh bài tập vào working tree trong merge hiện tại: FastAPI homework_grader ONNX/Groq, Java API giáo viên chấm từng bài/cả lớp, upload ảnh giáo viên, xuất dataset và UI liên quan. Không có migration SQL mới so với V1–V11. Giữ commit báo cáo/DBML3061add và lịch sử sửa V7; không reset/rebase/force-push.

Đã giữ nội dung cả hai phía STATUS và dọn marker conflict cũ, kiểm tra bảo toàn các file báo cáo/DBML local. Backend compileTestJava/bootJar và frontendbuild/lint đạt sau gộp; chưa chạy test runtime/model/E2E. Kết quả merge đã stage, hướng dẫn commit/push để người dùng thực hiện theo quy tắc không tự commit của workspace.

Mô tả chấm ảnh chưa tích hợp trong các mục lịch sử bên dưới cần đọc theo thời điểm: code nhập mới đã có luồng chấm ảnh riêng, không thay ba model nét online và không suy ra ảnh có dữ liệu hướng/thứ tự nét. Chưa chạy suy luận hoặc xác minh cấu hình model/Groq/camera trên máy này; kết quả test ở phần remote STATUS là bàn giao nguồn. Không đưa secret, ảnh hoặc dữ liệu bài trẻ lên dịch vụ trong lượt đồng bộ Git.

## Phân tích hệ thống và DBML hiện tại — 06/12/2026

Người dùng yêu cầu phân tích project và code để xem quan hệ trên dbdiagram. Đã đọc migration V1–V11, entity/service, DBML cũ và truy vấn metadata MySQL8.0.16/kids_handwriting ở chế độ chỉ đọc: **31bảng nghiệp vụ,247cột,78index gồmPK,41FK,11migration success**; có thêm flyway_schema_history là bảng kỹ thuật không đưa vào ERD nghiệp vụ.

`project-memory/database.dbml` hiện là bản mô tả schema thực đã đối chiếu, thay cho bản tham chiếu có một số cột V6 chưa khớp. `database-overview.dbml` là bản chỉ PK/FK (69cột, cùng31bảng/41FK) để xem đường nối. Hai bản có7TableGroup, ghi chú tiếng Việt; không thêm FK giả cho reading catalog JSON, item_key, email người được mời hoặc model PhoWhisper. Bảng cấu hình theo bé dùng quan hệ1–0..1; bảng nối giữ N–N vật lý.

Đã sửa mô tả classroom_invitations, homework_submission_pages, kích thước ghi chú lớp, review_batches.description và bỏ graded_at không tồn tại. Bản đầy đủ được parser @dbml/core13.1.0 chấp nhận và so khớp metadata từng cột/index/FK/default; export MySQL thành công nhưng không thực thi. Không sửa Java/frontend/AI/migration, không thay database hoặc pull/merge/commit. Bố cục trên website dbdiagram chưa được thử; hướng dẫn dán và phân tích luồng ở SYSTEM_ANALYSIS.md. Các marker conflict/file báo cáo có sẵn trong workspace được giữ nguyên.

## Âm thanh đánh vần hiện tại — 17/12/2026

Yêu cầu mới dùng chuỗi âm đầu–vần–tiếng nền–tên thanh–tiếng hoàn chỉnh, thay chuỗi rút gọn và khoảng nghỉ dài. reading/phonics.json là dữ liệu biên soạn, có baseSyllable, tone, completeWord, spellingSequence; âm tiết đặc biệt có chuỗi riêng.

TTS vẫn Edge/Hoài My tạo trước trong ai-server, không thêm dịch vụ TTS runtime/model mới. Manifest v2 ở frontend/public/phonics-audio có 18 từ/36 mục, cache nguồn/provenance và sáu mẫu thanh. Bản phát PCM WAV; controller chung nạp byte/bộ giải mã trước, chuyển bằng ended, chỉ thêm nghỉ sau khi kết thúc. Chrome đo 172–248 ms. Thẻ có nghe từ/đánh vần/chậm/phát lại; BLEND dùng cùng engine. Loader chung ưu tiên đoạn phonics khớp nguyên văn rồi giữ nguồn đọc/fallback cũ cho phần khác.

Chưa nghiệm thu ngữ âm bằng tai chuyên môn/thiết bị thật; không dùng ASR từ đơn hoặc thời lượng/waveform để khẳng định giọng mẫu đạt chuẩn. Không đổi ASR/checkpoint/schema/DB. Kết quả và giới hạn ở [TTS_ACCEPTANCE.md](TTS_ACCEPTANCE.md) và STATUS.md.

Cập nhật: 01/12/2026 — đã tạo nhánh sync/nguyenvanhoang-d3d2569 và nhập commit d3d2569 theo yêu cầu. Kết quả kiểm tra local trong STATUS.md; database ứng dụng hiện vẫn V1–V9.

## Nhập commit d3d2569 trên nhánh riêng — 01/12/2026

Người dùng yêu cầu rẽ nhánh và kéo đúng `d3d2569e1d257965cd59b11bc4c5cd99cdeaa6f9` từ nguyenvanhoang. Đã fetch, tạo `sync/nguyenvanhoang-d3d2569` từ master `c43eb2e`, merge commit đích bằng merge commit `716a70e`. Master giữ nguyên, chưa push lên GitHub. Xung đột STATUS.md được gộp giữ cả hai phía; ba file tài liệu đang sửa trước khi nhập đã được stash tạm, khôi phục đầy đủ rồi dọn stash của lượt này.

Code mới có audio player/học số/học nâng cao và V10–V11. Frontend build/lint đạt; backend bootJar và15test liên quan (NumberLearningApiTests, AdvancedLearningApiTests, DemoSeedMigrationTests) đạt trên schema thử riêng, migrate V1–V11 rồi dọn. Không áp dụng V10–V11 vào database ứng dụng trong lượt chỉ nhập code; database thật vẫn9migration success, checksum V7=260872067. Không chạy lại toàn bộ Java/AI/E2E hoặc xác minh âm thanh bằng tai; kết quả nghiệm thu âm thanh trong commit nguồn là lịch sử của nhánh nguồn.

## Phục hồi checksum V7 trên máy local — 01/12/2026

Người dùng gặp lỗi startup checksum V7 sau merge. Đã kiểm tra Git diff và tính lại checksum: bản `64bc5ce`=1069116084, bản merge=260872067; khác biệt chỉ khai báo collation bốn cột của bảng tạm, không đổi seed hoặc schema bảng thật. Đã backup schema local trước, cập nhật riêng history V7 success=1 từ đúng checksum cũ sang mới, đối chiếu V1–V6 không đổi. Không rerun V7, không tự repair/clean/baseline, không sửa file migration thêm lần nữa. Chi tiết và kiểm tra startup/V8–V9 ở STATUS.md; hướng dẫn đúng trường hợp checksum ở backend/README.md.

Database máy này được xác nhận MySQL8.0.16/127.0.0.1:3306/kids_handwriting, V1–V9 success và26bảng nghiệp vụ. Toàn bộ46testJava/bootJar đạt; JAR khởi động và HTTP health UP trên cổng thử18080, đã dừng trước bàn giao. Số lượng tài khoản/hồ sơ/bài học/nội dung/bài viết/ghi danh có trước không đổi sau sửa và test. Các mô tả MySQL8.4.4/cổng3307 từ nhánh nguồn bên dưới là môi trường nghiệm thu trước merge; chưa chạy lại AI/frontend/E2E trong lượt checksum này.

## Gộp master local và origin/master — 01/12/2026

Đã hợp nhất tài liệu của commit sửa backend `64bc5ce` với module đọc từ `origin/master`, giữ cả lịch sử sửa V7 và phần đọc/PhoWhisper/âm thanh. Các kết quả test, cấu hình MySQL 8.4.4/cổng3307 và server QA trong phần học đọc bên dưới là bàn giao từ nhánh nguồn, chưa được xác minh lại trên máy này sau merge; lượt sửa V7 local trước đó dùng MySQL8.0.16/cổng3306. Không suy ra môi trường, model hoặc server của nhánh nguồn đang có sẵn ở máy hiện tại.

Code sau gộp có V8–V9; `DemoSeedMigrationTests` giới hạn target7 để tiếp tục kiểm tra riêng V1–V7. V7 tự gộp có cả collation cấp cột từ nhánh nguồn và cấp bảng từ local: máy đã chạy một trong các bản V7 trước đây cần đối chiếu checksum trước khi khởi động, không tự sửa history hoặc chạy repair khi chưa kiểm tra. Tiến độ xử lý merge và kiểm tra tại STATUS.md.

## Trạng thái mới nhất: học đọc cùng học viết

- Yêu cầu MASTER PROMPT và lượt tiếp tục sau gián đoạn đã cho phép triển khai đầy đủ module đọc; giới hạn chỉ Giai đoạn 2 trong mục lịch sử bên dưới đã được thay thế.
- Cùng một website, auth/JWT và hồ sơ PARENT; `/hoc-doc/*` dùng giao diện riêng, có cổng chuyển sang luyện viết giữ phiên/hồ sơ. Không tạo database hoặc tài khoản đăng nhập riêng. Catalog đọc có 109 nội dung/9 nhóm, gồm đủ29chữ với tên chữ và từ ví dụ riêng; học liệu nằm ở backend resource, không phải tiến độ demo.
- React MediaRecorder/upload → Spring `/api/reading/attempts` → FastAPI `/speech/transcribe` → PhoWhisper local → Spring đối chiếu văn bản và lưu thật. Backend lấy đáp án từ catalog, giữ dấu tiếng Việt, căn chỉnh từ thiếu/thừa/thay thế; idempotency UUID/payload, ownership và transaction. Không lưu audio thô, không có điểm phát âm/âm vị tự tạo.
- V8 thêm bốn bảng đọc/trò chơi; V9 thêm phiên hoạt động; V10 bổ sung lộ trình số, phiên/câu trả lời và tiến độ; V11 bổ sung ledger cho trò ghi nhớ âm thanh. Flyway hiện có V1–V11; V10/V11 dùng migration mới, không sửa V1–V9 hoặc reset dữ liệu. MySQL8.4.4, cấu hình local hiện dùng127.0.0.1:3307/kids_handwriting. Các lệch DBML/V6 đã ghi trước đó vẫn cần đối chiếu riêng, không suy ra DBML là schema duy nhất.
- Bảy trò có phiên/câu hỏi/đáp án/thưởng server; hai trò đọc cần attempt ASR thật. Sao từ trò hoàn thành, XP có phần tham gia thực theo nội dung/ngày, không dùng confidence/độ khớp để tạo điểm phát âm. Huy hiệu, bộ sưu tập, ngày học, lịch sử và góc ba mẹ lấy API; thống kê đọc/viết phân biệt.
- Thời gian học đang hoạt động (`studySeconds`) tách khỏi thời lượng bản ghi (`recordedSeconds`): heartbeat15s khi tab hiện và có thao tác trong60s; server đếm/cap30s mỗi khoảng, chống cộng chồng giữa các tab, không nhận số giây tùy ý và không thưởng theo thời gian. Đây là ước lượng hoạt động, không đo sự tập trung.
- Sáu tiếng con vật thật local có OGG/MP3 và nguồn/giấy phép. Âm đọc từ ưu tiên MP3 local trong `frontend/public/reading-samples/manifest.json`, hiện có8bảnCC0(ba,bò,chim,chó,cá,giày,hoa,mèo), còn thiếu117/125văn bản mẫu/ví dụ; không thay âm/thanh khác cho tênchữ. Chưa có bản thu thì dùng TTSgiọngViệt hoặc báo rõ nếu thiếu. WikimediaHTTP429 đang ngăn tải thêm; script resume/verify-only có tại `ai-server/tools/fetch_reading_samples.py`.
- Audio dùng controller dùng chung có globalgeneration/owner: pending ở component khác bị hủy khi dừng/ghi âm, nativeplayer nghelạicũngđượcquảnlý, volume/mute tácđộngfileđangphát, khôngphátchồng. Quyềnmicrequestcũkhôngđượcdừngrequestmới; tabẩnkhôngtựghikhipermissionđếnmuộn. Nhạc/hiệuứngtựtạochỉpháttheothao tác. SVG/emoji phù hợp từ, không dùng hình mặc định sai nghĩa.
- Đã có WAV CC0 từ đơn mèo, PhoWhisper trả MÈO và luồng browser→server→lưu→reload thành công. Đây là smoke test, chưa đánh giá giọng trẻ. Kết quả trước:44Javađạt, AI31đạt/1SKIPnguồntrainngoàiD. Lượt01/12frontendbuild/lint và toàn bộ21/21E2Eđạt(gồm13cũ+8audio), cả8MP3mẫuphátđượctrênChrome. Chi tiết và screenshot ở [READING_ACCEPTANCE.md](READING_ACCEPTANCE.md).
- Chưa kiểm thử micro vật lý, Android/iPhone thật, Safari/WebKit; Chrome4viewport và microảo dùng bản thu thật đã chạy. ChromeQAkhôngvoicevi:8MP3localđãphátthậtvàphầnthiếuvẫnkiểmfallback;khôngbáoTTSViệttựphátthànhcông. MainbundlecònwarningVite~540KB. ChưaCRUDcatalogđọc,bảnthumẫuchomọitừhoặctruyệndài.
- Server QA để xem đang chạy: Vite15173→Spring18080→AI18000; đăng nhập PARENT/chọn bé tại `/hoc-doc`. JWT allowlist trong RAM nên restart Spring cần login lại. Không ghi credential/token vào tài liệu. Các tài khoản/dữ liệu UUID E2E đã dọn; giữ nguyên thay đổi có sẵn của người dùng.

## Lịch sử PhoWhisper/FastAPI Giai đoạn 2 — 30/11/2026

- Theo Agent `.claude/agents/vietnamese-reading-ai.md` và Skill `.claude/skills/vietnamese-reading/SKILL.md`, người dùng chỉ cho triển khai Giai đoạn 2: module speech trong ai-server. Frontend, Spring Boot và database chưa được tích hợp luyện đọc; không tự chuyển Giai đoạn 3.
- Bộ local `ai-server/model/phowhisper-vivos-final-clean/` đã có và model/WhisperProcessor đã tải thực tế thành công trên CPU. SHA-256 trọng số: `68be1132662ee33a22d8ad80f59daf4825175e088fc698f5ae102cbd8c10ab9a`. Không train, không tải model trên mạng, không đọc `training_args.bin`; chưa có trainer_state/log xác minh global step 2079.
- `app/speech/` độc lập với recognizers viết tay. `GET /speech/health` báo trạng thái riêng; `POST /speech/transcribe` nhận multipart một trường `file`, trả transcript/thời gian xử lý/định danh model hoặc lỗi có mã. Load một lần mỗi process lúc startup, lỗi speech không đổi readiness handwriting; không reload mỗi request.
- Audio giới hạn 10 MiB, 0,25–30 giây; kiểm MIME/container, giải mã WAV/FLAC bằng SoundFile và Ogg/WebM/MP3/M4A bằng PyAV, chuyển mono/16kHz, từ chối rỗng/hỏng/im lặng/video. Body riêng speech cho phép thêm 64 KiB multipart; các endpoint viết giữ giới hạn 3.000.000 byte và hợp đồng cũ.
- Dependency speech ghim riêng ở `ai-server/requirements-speech.txt`: torch 2.9.1, transformers 5.22.1, safetensors 0.8.0, soundfile 0.13.1, av 16.0.1, python-multipart 0.0.22. Không nâng cấp hàng loạt stack cũ. Đã khôi phục TensorFlow đúng 2.21.0 do venv cũ thiếu tensorflow.python; dùng Windows extended path để vượt lỗi cài đường dẫn dài, không đổi registry/kiến trúc.
- Nhận dạng và so sánh nội dung là hai việc riêng: Giai đoạn 2 chỉ trả ASR, không có điểm phát âm/confidence tự tạo, chưa so sánh đáp án hay lưu DB. Timeout sinh 90 giây là giới hạn mềm theo bước generate, không phải hard cancellation.
- Khi hồi quy phát hiện 10 JSON metadata viết tay đang LF nhưng hash gốc dùng CRLF, gồm nhãn snapshot lồng ở `model/ghep/data/label_map.json`. Chỉ khôi phục đúng xuống dòng sau khi xác nhận giá trị JSON không đổi và byte khớp hash đã có; không đổi trọng số/logic/provenance. Không bỏ qua kiểm tra hash. Test parity nguồn train ngoài repo bỏ qua nếu ổ D: không truy cập được.
- Chưa có `audio.wav` lời nói tiếng Việt trong workspace: test transcription thật phải SKIP và chưa được tuyên bố hoàn thành Giai đoạn 2. Cần WAV lời nói thật 0,25–30 giây, đặt `SPEECH_TEST_AUDIO` hoặc dùng audio.wav; lời chép tham chiếu giúp đối chiếu chất lượng. Sóng test tổng hợp chỉ dùng kiểm tra decoder/lỗi.

## Đối chiếu code và database khi tạo skill — 27/11/2026

Phạm vi lượt này chỉ khảo sát và hoàn thiện skill `.claude/skills/learning-management/SKILL.md`, kèm `references/project-map.md`; chưa triển khai các tính năng quản lý học tập mới. Các mô tả cũ bên dưới cần đọc cùng kết quả đối chiếu này.

- Code hiện có ba role PARENT/TEACHER/ADMIN, cấp học MAU_GIAO đến LOP_5, lớp/đợt chấm/bài tập giáo viên, mục tiêu/kế hoạch, nhận xét Admin tạo/xem, thông báo lưu DB có đã đọc và ảnh vở nhiều trang có kiểm tra quyền. Model nét online đã nối thật; model V5+Kids chấm ảnh vở vẫn chờ tích hợp. Không suy ra việc upload ảnh đồng nghĩa ba model online hỗ trợ CAMERA.
- Metadata chỉ đọc xác nhận MySQL **8.4.4**, database kids_handwriting, **21 bảng nghiệp vụ**, Flyway V1–V7 success. Con số MySQL 8.0.16, schema chỉ tới V4, “chưa có đã đọc/upload” ở phần mô tả cũ không còn phản ánh đầy đủ workspace hiện tại.
- DBML là tham chiếu và hiện lệch V6/database ở một số cột/bảng: classroom_invitations, homework_submission_pages, graded_at của student_evaluations, độ dài ghi chú liên hệ lớp và kiểu description của review_batches. Tên cột/kiểu/index thật ghi tại tài liệu tham chiếu của skill; không sửa migration hay schema theo DBML chưa khớp.
- Ba nhóm nghiệp vụ của skill là mục tiêu cho lần triển khai được giao: (A) mở rộng sửa nhận xét Admin và lịch sử phụ huynh hỗ trợ/ghi chú riêng, (B) báo cáo học tập PDF theo bé/khoảng ngày từ backend, (C) bài học DRAFT/PUBLISHED có audit. Các phần mới này **chưa triển khai**; không có cột/endpoint/dependency PDF hoặc status bài học trong code hiện tại.
- Báo cáo phải phân biệt predicted_text/confidence, text_accuracy/is_correct, tiêu chí geometry nullable và total_score đã kết hợp nội dung với geometry. Không có một cột “điểm nhận dạng” độc lập; không đổi công thức/model để bổ sung số liệu báo cáo.

## Sau đồng bộ dinhphuong vào master — 27/11/2026

Code hiện tại đã có V1–V7: mục tiêu/kế hoạch luyện tập, thông báo có trạng thái đã đọc và nhận xét (V4); giáo viên/lớp học/báo cáo (V5); cấp học đến lớp 5, bài tập Toán/Tiếng Việt, nộp ảnh vở nhiều trang, chấm thủ công/hẹn giờ gửi, lời mời và xin vào lớp (V6); dữ liệu demo giáo viên/gia đình/lớp học (V7). Các mục mô tả giới hạn ở dưới được viết từ phiên tích hợp canvas trước merge; xem STATUS.md và code mới để phân biệt. Ảnh bài tập hiện dùng cho giáo viên chấm thủ công, chưa có model camera tự chấm và không thay thế ba model nét online.

Đã xác minh lỗi khởi động local: schema default `utf8mb4_0900_ai_ci`, các bảng nghiệp vụ `utf8mb4_0900_as_cs`; bảng tạm trong V7 không khai báo collation nên JOIN email/tên bé lỗi 1267. Đã sửa riêng V7 đang thất bại để bảng tạm dùng `utf8mb4_0900_as_cs`, không đổi V1–V6 hoặc collation bảng thật. Đã sao lưu local (file trong backend/build/migration-backups, Git ignore), gỡ đúng history V7 success=0 và migrate lại V7 thành công. Không tự repair/clean/baseline khi app khởi động.

Máy từng áp dụng bản V7 cũ thành công có thể khác checksum: kiểm tra chỉ V7 khác trước khi repair; không sửa checksum các migration khác. Hướng dẫn phục hồi máy bị V7 failed ở backend/README.md. Regression test migrate V1–V7 trên hai schema thử độc lập (ai_ci/as_cs), kiểm tra liên kết và retry seed không trùng, rồi dọn schema thử.

## Chính sách xóa bài học mới nhất

Ngày 25/11/2026 người dùng yêu cầu xóa luôn bài 1 “Những nét bút đầu tiên”, và từ nay ADMIN xóa bài học thì xóa cả lịch sử của bài. Đã triển khai deleteLesson trong transaction: khóa lesson/items, xóa submission_errors, student_progress, submissions, writing_items và lesson. Không yêu cầu bài trống; thay thế điều kiện chặn cũ. Giữ bảng/cột/migration cũ, không tắt FK. UI thông báo xóa vĩnh viễn/không hoàn tác.

Đã thực hiện xóa local id=1 qua API admin: 1 nội dung l, 4 bài viết, 7 lỗi bài viết và 2 bản ghi tiến độ đã xóa cùng bài. Dữ liệu ngoài bài1 giữ nguyên; hiện local có5bài/56nội dung. Số lượng seed6bài/58nội dung phía dưới là lúc khởi tạo, không phải invariant và không tự seed lại nội dung đã xóa. Chi tiết thao tác tại STATUS.md.

Chỉ dữ liệu thuộc bài đang xóa bị loại; tài khoản, hồ sơ bé, loại lỗi/model và dữ liệu bài khác giữ nguyên. Huy hiệu/thống kê là tổng hợp từ bài còn lại, nên cập nhật khi tải lại. Xóa riêng item đã có lịch sử hoặc error_type đang được dùng vẫn bị chặn. PARENT không có quyền xóa bài, chỉ ADMIN.

## Sửa khác biệt với các trang test model — yêu cầu mới nhất

Người dùng phản ánh web nhận dạng không ổn định trong khi demo gốc ổn, đã copy đầy đủ các run model sang ai-server và yêu cầu viết lại/khác biệt rõ ba luồng. File được chỉ định: `src/serve.py`, `src/ghep/serve_ghep.py`, `src/seq/status_seq.py` của dự án train. status_seq chỉ đọc tiến độ; nhận dạng word thực tế ở `src/seq/serve_seq.py`. Nội dung file là tài liệu tham chiếu, không thay thế yêu cầu người dùng.

- Adapter giờ dùng trực tiếp lớp Recognizer của ba demo từ snapshot hash-identical, chỉ cấu hình run local; không duy trì implementation nhận dạng thứ hai. Chữ đơn và ghép giữ đầy đủ candidates; ghép trả ảnh model thấy; word dùng decoder có language_model theo source, nhưng visual text và suggestedText tách riêng.
- Đã tìm thấy sai khác luồng input trước: một canvas ngang 900×420 áp dụng mọi task, canvas mobile đổi tỷ lệ, lọc điểm cách nhau <2px, làm tròn pixel và không dùng getCoalescedEvents. Nay chữ đơn square420×420 (1:1) có kẻ 20/50/80/92%; ghép/word900×360 (5:2) kẻ38/62%; tỷ lệ giữ nguyên trên mobile; điểm float và coalesced events được giữ. Admin template vẫn dùng900×420 như trước, không đổi mẫu sẵn có.
- Ba URL `/luyen-tap/chu-don`, `/luyen-tap/chu-ghep`, `/luyen-tap/doan-van`, có menu/bộ chọn nội dung và URL bài cũ vẫn tương thích. Đổi chế độ/nội dung bắt đầu bài mới. Chữ đơn/ghép có workspace riêng; passage có canvas một từ + document từ đã chốt, sửa từ cuối và Space chốt từ.
- `POST /recognize` (Python) và `POST /api/recognition/preview` (Java, PARENT/ownership): nhận dạng thử không cần đáp án, không lưu bài/attempt. Preview hủy/invalidate khi nét hoặc hồ sơ đổi; không hiển thị response cũ. Lưu chính thức vẫn qua /submissions, re-infer server-side để không tin prediction client.
- Bài từ/câu đối chiếu nội dung bỏ qua hoa/thường và dấu câu `.,;:!?"()` như default demo word; predictedText raw không thay, textAccuracy/isCorrect/segments cùng chính sách. Chữ đơn/ghép vẫn so NFC chính xác. Gợi ý ngôn ngữ chỉ hiển thị riêng, không tự đổi nội dung đã nhận dạng.
- Test parity dùng chính file demo người dùng chỉ định (nếu project train có trên máy): cùng strokes ở hai kích thước cho mỗi task phải cùng text/confidence. Checkpoint/training project không bị sửa. Các file data/checkpoint phụ mới người dùng copy vào model/ được giữ nguyên, không sử dụng để train hoặc reset.

Chi tiết kiểm tra và hướng dẫn tại `ai-server/README.md`, `frontend/README.md`; báo cáo model cũ ở MODEL_REVIEW.md vẫn mô tả run/checkpoint, không phải benchmark cải thiện chất lượng viết.

## Mục tiêu và phạm vi

Đồ án AI hỗ trợ trẻ mẫu giáo và lớp 1 học/luyện viết chữ, số tiếng Việt. Tên giao diện **NétXinh**, bạn cáo **Pip**. Đích đến là nhận chữ từ cảm ứng hoặc ảnh giấy, đánh giá và phản hồi thân thiện.

Ban đầu người dùng hoãn model để làm chức năng trước. **Yêu cầu mới nhất 24/11/2026 đã mở tích hợp FastAPI/model thật/canvas/kết quả/lỗi và thông báo cho ADMIN/PARENT.** Không áp dụng điểm hoãn cũ, không tạo điểm giả. [Đặc tả đầy đủ](prompts/04-full-project-spec.md) giữ nội dung gốc và các điều chỉnh.

Sau bước database, người dùng đã yêu cầu **sửa frontend** vì bản demo không thay đổi. Phạm vi mới cho phép nối frontend cùng các API cần thiết: đăng ký/đăng nhập, hồ sơ nhiều bé, bài học và dữ liệu tiến độ. Không dừng ở điểm bàn giao bước 1 cũ; luồng tích hợp này đã được thực hiện.

Ngày 24/11/2026 đã hoàn thành CRUD quản trị bài học/nội dung/lỗi và canvas mẫu nét. Người dùng xác nhận **PARENT chỉ quản lý các bé của tài khoản mình**. Sau đó đã thêm model và chỉ định source train `D:/Coding/Python/HandWriting` để tích hợp nhận dạng thật. API quản lý phiên bản model vẫn chưa làm.

## Kiến trúc hiện tại

| Thư mục | Hiện trạng |
| --- | --- |
| `frontend/` | React 19 + TypeScript + Vite 8 + React Router 7 + axios; đã nối API, không fallback nội dung/hồ sơ về demo |
| `backend/` | Java 21, Spring Boot 4.2.0, Gradle 9.9.2, JPA/Flyway/MySQL, Security OAuth2 Resource Server JWT |
| `ai-server/` | Python 3.12, FastAPI, TensorFlow 2.21/Keras 3.15.1; ba checkpoint thật và snapshot inference/labels tương ứng |
| `.claude/skills/` | Hướng dẫn thiết kế có sẵn; UI dùng `tia-frontend-design-site` |
| `project-memory/` | Ngữ cảnh, bàn giao, schema và prompt dùng lại |

Luồng đã chạy: frontend → Vite proxy `/api` → Spring Boot → FastAPI/model → MySQL. Giữ Gradle dù mô tả gốc ghi Maven. AI mặc định cổng 8000 loopback, Java 8080, Vite 5173. Lệnh chạy đầy đủ ở README mỗi dịch vụ.

## Database

Schema thật **`kids_handwriting`**, MySQL 8.4.4; cấu hình local hiệu lực hiện dùng `127.0.0.1:3307`. Không ghi mật khẩu trong bộ nhớ. App hỗ trợ `backend/config/local.properties` hoặc `local.yaml`, đều bị Git bỏ qua; có `.example` cho máy khác. App tìm file ở cả cwd backend và cwd gốc repo.

Schema tham chiếu [database.dbml](database.dbml) gồm 9 bảng nền (`users`, `students`, `lessons`, `writing_items`, `ai_models`, `submissions`, `error_types`, `submission_errors`, `student_progress`) và 5 bảng mới ở V4 (`student_goals`, `practice_plans`, `practice_plan_items`, `submission_comments`, `notifications`). V1/V2/V3 giữ nguyên, không đổi cột bảng cũ. Có bảng kỹ thuật `flyway_schema_history`.

- Unique email, `(item_type,text_value)`, `(task,version)`; khóa ghép tiến độ `(student_id,item_id)`; các FK giữ đúng schema.
- Bảng dùng `utf8mb4_0900_as_cs` để phân biệt dấu/chữ hoa-thường. Văn bản lưu theo NFC.
- Seed V2: 6 bài, 58 nội dung (29 chữ cái, 10 số, 11 chữ ghép, 5 từ, 3 câu), 6 loại lỗi, 3 model metadata và ADMIN BCrypt. Sau V3 có 11 loại lỗi; path model v1 trỏ đến checkpoint thực tế.
- `l` thuộc bài nét cơ bản; không lặp trong bài bảng chữ cái vì unique toàn cục. Template `l/0/1/o` chỉ là tham khảo, chưa thẩm định bộ mẫu chữ viết tay.
- Không sửa V1/V2 hoặc seed đã chạy; dùng migration mới khi có thay đổi. Không bật clean/baseline tự động; Hibernate chỉ validate.

## Auth và dữ liệu gia đình

- Vai trò `PARENT`, `TEACHER`, `ADMIN`; trẻ là hồ sơ thuộc phụ huynh, không có tài khoản STUDENT. Giáo viên do ADMIN cấp tài khoản, chỉ quản lý lớp và học sinh trong lớp mình (liên kết qua mã mời lớp do phụ huynh nhập).
- Đăng ký qua web luôn PARENT. JWT HS256, thời hạn 1 giờ, secret Base64 >=32 byte trong config local/biến môi trường.
- Server giữ allowlist phiên JWT trong bộ nhớ. Logout thu hồi token hiện tại; restart server kết thúc toàn bộ phiên, yêu cầu đăng nhập lại. Chưa có refresh token/Redis/đa instance.
- Frontend lưu JWT trong sessionStorage của tab; ID bé đang chọn gắn với ID tài khoản. Chỉ tùy chọn giao diện dùng LocalStorage. Không tự nhập dữ liệu demo cũ vào tài khoản.
- CRUD hồ sơ chỉ lấy biệt danh, năm sinh, cấp học. Kiểm tra parent sở hữu tại service; truy cập chéo trả 404. Profile có lịch sử/tiến độ không được xóa ở phiên bản hiện tại (409), để không xóa hành trình của trẻ.
- Bài cảm ứng được gửi cho model thật; lỗi AI không ghi bài hoàn thành/attempt giả. Khi nhận dạng thành công, bài/lỗi/tiến độ ghi trong một transaction, khóa hồ sơ bé để tránh mất lượt đồng thời. Không giữ transaction trong lúc chờ HTTP inference. Chi tiết bài chỉ PARENT sở hữu hoặc ADMIN xem được.

## URL frontend

| URL | Nội dung |
| --- | --- |
| `/dang-nhap`, `/dang-ky` | Đăng nhập, tạo tài khoản phụ huynh |
| `/` | Chào gia đình mới hoặc dashboard theo bé đang chọn |
| `/ho-so` | Thêm/sửa/xóa/chọn hồ sơ nhiều bé |
| `/bai-hoc` | Thư viện từ DB, query `grade`, `type`, `q` |
| `/bai-hoc/:lessonId` | Nội dung từ DB, chọn chữ/số/từ/câu và xem mẫu nét nếu có |
| `/tien-do`, `/phu-huynh` | Số liệu, 7 ngày, lịch sử phân trang theo bé |
| `/thanh-tich` | Huy hiệu theo số bài thật, không giả lập |
| `/cai-dat` | Thông tin tài khoản và tùy chọn thiết bị |
| `/quan-tri` | ADMIN: thống kê, tài khoản phân trang, xem thư viện |
| `/quan-tri/bai-hoc` | ADMIN: thêm/sửa/xóa bài học, thứ tự/cấp học, liên kết quản lý nội dung |
| `/quan-tri/noi-dung` | ADMIN: CRUD nội dung, chọn/chuyển bài, vẽ và lưu mẫu nét |
| `/quan-tri/loai-loi` | ADMIN: CRUD mã/tên/mẫu phản hồi tiếng Việt và xem trước |
| `/luyen-viet/:lessonId?item=:itemId` | PARENT: canvas, gửi bài nhận dạng, viết từng từ cho câu |
| `/bai-viet/:submissionId` | PARENT sở hữu hoặc ADMIN: kết quả, nét đã lưu, lỗi và model version |
| `/quan-tri/bai-viet` | ADMIN: danh sách bài cần xem lại, lọc bài lỗi và trạng thái model |

URL `/luyen-viet` không có ID vẫn về thư viện. `PracticePage` dùng `DrawingCanvas` mode practice để gửi nét thật, `SubmissionResult` hiển thị điểm/nhận dạng/segments/lỗi. Không dùng canvas demo lưu bài local. Chuông header dẫn tới báo cáo parent/admin, chưa có email/push hoặc trạng thái đã đọc; dữ liệu cập nhật khi vào trang/bấm làm mới.

Chưa đăng nhập được chuyển về `/dang-nhap`. Axios gắn JWT, 401 kết thúc phiên; lỗi mạng có thông báo/thử lại, không fallback demo. useResource hủy request cũ và không hiển thị dữ liệu hồ sơ trước khi đổi bé. Modal hồ sơ dùng native dialog cho focus/Escape; sidebar điện thoại có cuộn để truy cập đăng xuất.

## API đã có

`/api/auth/register`, `/login`, `/me`, `/logout`; CRUD `/api/students`; `/api/students/{id}/overview`, `/submissions?page=0`; `/api/lessons`, `/api/lessons/{id}`; `/api/admin/overview`, `/api/admin/users?page=0`; `/api/system/health`.

ADMIN đã có GET/POST `/api/admin/lessons`, `/items`, `/error-types` và PUT/DELETE từng `/{id}`. Giữ nguyên schema, không sửa migration. Các form kiểm tra hợp lệ, NFC, duplicate; nội dung LETTER một chữ, DIGIT 0–9, DIGRAPH 2–3 chữ, WORD/SENTENCE tối đa 255 ký tự. Có thể chưa xếp bài (`lessonId=null`).

Xóa bài học của ADMIN xóa cả nội dung và lịch sử/lỗi/tiến độ trong transaction theo chính sách mới 25/11/2026. Xóa riêng nội dung có bài/tiến độ và đổi chữ/loại vẫn bị chặn; loại lỗi đã dùng không xóa/đổi mã, nhưng sửa tên/phản hồi được. Ràng buộc riêng item/error_type trả 409, không áp dụng để chặn xóa cả bài học.

`DrawingCanvas` tái sử dụng ở frontend: Pointer Events, một pointer, hoàn tác/bỏ mẫu, số thứ tự điểm bắt đầu, replay và tải JSON. Lưu `template_json={width,height,strokes}` ở tọa độ 900 × 420; mẫu null nếu trống. API kiểm tra khung 1–4096, 1–100 nét, tối đa 20.000 điểm và tọa độ hữu hạn trong khung. Chữ font gợi ý không phải nét chuẩn tự động. Admin phải vẽ/duyệt nội dung chuẩn. Phụ huynh đọc mẫu từ thư viện khi tải lại trang/đăng nhập lại.

Controller trả DTO, không trả entity/password hash. API admin chỉ ADMIN, API bé chỉ PARENT. Vite proxy mặc định backend 8080, có thể đổi bằng `API_PROXY_TARGET`. Khi deploy phải cấu hình reverse proxy và SPA fallback riêng. Hướng dẫn chi tiết: `backend/README.md`, `frontend/README.md`.

## Quy tắc AI dành cho giai đoạn sau

**Các pipeline sau đã nối thật, phần quản lý phiên bản/ảnh và kiểm định độ chính xác là công việc tiếp theo.**

- `LETTER`, `DIGIT` → `SINGLE_CHAR`; `DIGRAPH` → `COMPOUND`; `WORD`, `SENTENCE` → `PARAGRAPH`.
- TOUCH có nét `x,y,t`. CAMERA không có lịch sử thời gian: `direction_score`, `stroke_order_score` phải NULL; entity đã bảo vệ quy tắc này.
- TEXT theo NFC khi lưu/so sánh. WORD/SENTENCE tối đa 255 ký tự trong schema gốc, chưa có item_type PARAGRAPH.
- Ba checkpoint khớp SHA-256 với source train: `baseline_stable/best.keras` → don; `ghep_handwriting_v4/ghep_best.keras` → ghep; `seq/word_stable/word_best.keras` → word. Đã copy source snapshot/labels/preprocessing/SVM vào `ai-server`, không sửa dự án train bên ngoài hoặc model đã đưa. Provenance ở `ai-server/vendor/provenance.json`.
- Chữ đơn cần input online 128×7 và ShapeSummary; chữ ghép dùng ảnh render từ nét + geometry 148 lớp; word CTC cần features×5/lengths và custom masks, 212 lớp. Inference dùng đúng code train. Đáp án chỉ dùng sau nhận dạng, không làm đổi prediction.
- Model word train theo từ, nên UI chốt từng từ qua wordEnds, căn chỉnh missing/extra words và lưu segments/strokeStart/strokeEnd. Chưa OCR cả trang/nhiều dòng. Chưa camera vì các model cần nét online, không giả lập nét từ ảnh.
- `HttpAiClient` gọi FastAPI `/analyze`; `/health` báo readiness từng model. Model không sẵn sàng/malformed response/missing error code → không ghi bài/tiến độ.
- Điểm geometry tham khảo từ template: hình dạng (raster IoU chuẩn hóa) và tương đồng khung, hướng/thứ tự khi đủ gán nét. Không mẫu/không cơ sở thì NULL. Đây không phải model chấm đẹp chữ đã hiệu chuẩn.
- Điểm tổng = trung bình trọng số tiêu chí có thật (0.3/0.3/0.2/0.2, chuẩn hóa khi thiếu) × textAccuracy. Không mẫu =100×textAccuracy, nhãn độ đúng nội dung. Sao >=90/70/50. Chỉ xét thuộc khi có geometry, attempts>=3, điểm hiện tại>=80, predicted khớp và confidence>=0.65; nhận dạng-only không xác lập thành thạo.
- Lỗi mới WRONG_TEXT/LOW_CONFIDENCE/MISSING_STROKES/EXTRA_STROKES/WRONG_DIRECTION; câu góp ý lấy error_types, confidence thấp yêu cầu người lớn kiểm tra, không khẳng định trẻ sai. Parent xem nhóm lỗi theo bé, admin xem các bài lỗi và chi tiết.
- Chưa có upload/storage ảnh, CRUD phiên bản model, Java Swagger, email/push/đã đọc và idempotency key. Khi frontend timeout, xem lịch sử trước khi gửi lại vì server có thể vừa lưu xong.

## Phong cách và phần còn lại

Đọc `.claude/skills/tia-frontend-design-site/SKILL.md` khi làm UI. Giữ nền sáng pastel, coral, Nunito, Pip/SVG, chuyển động nhẹ/tắt motion. Không chuyển repo sang Next.js theo các tham chiếu dự án gốc trong skill. Chi tiết frontend tại `frontend/docs/DESIGN.md`.

Admin đã quản lý bài/nội dung/mẫu/lỗi và xem báo cáo nhận dạng. Chưa có quản lý phiên bản model, ảnh/camera, Java Swagger hay kiểm định giáo dục. Tiếp tục theo yêu cầu mới; không suy diễn toàn bộ đặc tả đã xong.
