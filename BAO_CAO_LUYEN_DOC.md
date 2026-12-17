# BÁO CÁO CHỨC NĂNG LUYỆN ĐỌC — NÉTXINH

Ngày khảo sát: 17/12/2026. Phạm vi: các màn hình trong /hoc-doc, xử lý bài đọc, học liệu âm thanh, dữ liệu và kiểm thử trực tiếp liên quan.

Báo cáo bắt đầu từ [READING_ACCEPTANCE.md](project-memory/READING_ACCEPTANCE.md), rồi đối chiếu với mã nguồn hiện có. Những số liệu ghi “đếm lại” được lấy bằng script ở mục 6; kết quả chạy ứng dụng trong tài liệu cũ được ghi riêng, không coi là kết quả chạy lại hôm nay. Bản cập nhật đã chạy backend, AI và frontend trên môi trường QA riêng, rồi sửa và kiểm thử chức năng luyện đọc. Kết quả chi tiết tại [KET_QUA_CAI_TIEN_LUYEN_DOC.md](KET_QUA_CAI_TIEN_LUYEN_DOC.md); các số liệu lịch sử vẫn được phân biệt với kết quả mới.

## 1. Tóm tắt

Luyện đọc giúp trẻ làm quen với chữ cái, từ/cụm từ và câu ngắn qua hình minh họa, nghe mẫu và tự đọc. Bé ghi âm hoặc chọn file có sẵn, rồi gửi để hệ thống chuyển giọng nói thành văn bản. Hệ thống so văn bản nhận dạng với nội dung được chấp nhận và chỉ ra phần khớp, thiếu, thừa hoặc thay thế. Phụ huynh xem lại lời máy nghe được và lịch sử luyện đọc của bé. Kết quả này hỗ trợ luyện tập, chưa phải đánh giá độ chuẩn của phát âm hay thanh điệu.  
Nguồn: [ReadingPage.tsx](frontend/src/pages/ReadingPage.tsx), [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx), [ReadingComparisonService.java](backend/src/main/java/com/example/backend/service/ReadingComparisonService.java).

## 2. Người dùng làm gì?

Điều kiện dùng chung: phụ huynh đăng nhập, chọn hồ sơ con thuộc tài khoản của mình; các API gửi bài và xem lịch sử đọc yêu cầu quyền PARENT. Nguồn: [SecurityConfig.java](backend/src/main/java/com/example/backend/config/SecurityConfig.java), [ReadingPersistence.java](backend/src/main/java/com/example/backend/service/ReadingPersistence.java).

1. **Mở thế giới học đọc.** Tại /hoc-doc, bé chọn chủ đề hoặc tiếp tục nội dung chưa luyện; thư viện có tìm kiếm và bộ lọc. Đường dẫn thực hành là /hoc-doc/luyen-doc/:itemId. Nguồn: [ReadingPage.tsx](frontend/src/pages/ReadingPage.tsx).
2. **Xem nội dung và nghe mẫu.** Bài chữ cái tách tên chữ khỏi từ ví dụ; bé cần đọc tên chữ, không lấy từ ví dụ làm đáp án. Bé có thể chỉnh âm lượng, tạm dừng hoặc nghe lại mẫu; tiếng kêu con vật được ghi rõ là nguồn âm khác với cách đọc tên. Nguồn: [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx), [ReadingAudioPlayer.tsx](frontend/src/components/ReadingAudioPlayer.tsx).
3. **Ghi âm.** Bé bấm micro, cho phép trình duyệt dùng micro, đọc rồi bấm dừng; giới hạn một bản ghi là 30 giây. Có lựa chọn file âm thanh khi không ghi trực tiếp được. Nguồn: [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx), [useAudioRecorder.ts](frontend/src/hooks/useAudioRecorder.ts).
4. **Nghe lại và gửi bài.** Bản ghi có nút nghe lại trước khi gửi; trang không tự tải bản ghi lên ngay sau khi dừng. Giao diện kiểm tra mã lượt trước khi gửi, tự thử lại AI bận tối đa 3 lần sau 2/4/8 giây và có nút Hủy chờ. Bản ghi được giữ khi thử lại; metadata mã lượt/hash được giữ trong sessionStorage để phục hồi sau tải lại và chọn lại cùng file. Nguồn bổ sung: [readingSubmission.ts](frontend/src/api/readingSubmission.ts). Nguồn: [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx).
5. **Xem kết quả.** Giao diện hiện nguyên văn lời máy nghe được, nhận xét và các từ được đánh dấu; chỉ báo “đã lưu” sau khi API trả thành công. Lượt nhận dạng thành công nhưng chưa khớp nội dung vẫn được lưu để luyện lại. Nguồn: [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx), [ReadingPersistence.java](backend/src/main/java/com/example/backend/service/ReadingPersistence.java).
6. **Mở hành trình hoặc Góc ba mẹ.** Người dùng xem lịch sử bài đọc, lời nhận dạng, các lượt chưa khớp và thống kê đọc; lịch sử trả tối đa 20 bản ghi mỗi trang. Bộ lọc “chưa khớp” gửi onlyUnmatched=true tới backend, lọc toàn bộ lịch sử trước khi đếm và phân trang; đổi bộ lọc đưa người dùng về trang đầu. Nguồn: [ReadingPage.tsx](frontend/src/pages/ReadingPage.tsx), [ReadingPersistence.java](backend/src/main/java/com/example/backend/service/ReadingPersistence.java).

Trong sân chơi luyện đọc, hai trò “Nhìn hình & đọc tên” và “Nghe & ghi âm” dùng lại màn ghi âm này. Chúng chỉ chấp nhận kết quả bài đọc đã lưu của đúng bé, đúng nội dung, được tạo sau lúc bắt đầu phiên và chưa dùng cho câu trả lời khác. Nguồn: [ReadingGames.tsx](frontend/src/pages/ReadingGames.tsx), [ReadingGameService.java](backend/src/main/java/com/example/backend/service/ReadingGameService.java).

## 3. Hệ thống xử lý thế nào?

ASR là nhận dạng giọng nói thành văn bản. TTS là tạo giọng đọc từ văn bản; trong luồng này, TTS phục vụ nghe mẫu trước khi bé đọc, không chấm bài.

~~~mermaid
flowchart TD
    A["Mở bài: React gọi GET /api/reading/lessons"] --> B["Spring đọc catalog.json"]
    B --> C["Hiện chữ, hình và nội dung cần đọc"]
    C --> D["Nghe mẫu: file phù hợp hoặc giọng Việt của thiết bị"]
    D --> E["Bé ghi âm bằng MediaRecorder hoặc chọn file"]
    E --> R["Tra trạng thái mã lượt"]
    R -->|Đã lưu| M
    R -->|Đang xử lý| W["Chờ có giãn cách hoặc hủy"]
    W --> R
    R -->|Chưa lưu| F["POST /api/reading/attempts: file + studentId + itemId + requestId"]
    F --> G["Spring lấy đáp án từ catalog và kiểm tra lượt gửi"]
    G -->|Lượt mới| H["SpeechService gọi FastAPI POST /speech/transcribe"]
    H --> I["Giải mã, kiểm tra audio, chuyển mono 16 kHz"]
    I --> J["PhoWhisper local tạo transcript"]
    J --> K["Spring chuẩn hóa và đối chiếu văn bản"]
    K --> L["Transaction: lưu reading_attempts và reading_progress"]
    L --> M["API trả kết quả, giao diện hiển thị"]
    G -->|Trùng mã và dữ liệu đã lưu| M
    H -->|Lỗi dịch vụ| X["Trả lỗi, không lưu lượt đọc"]
    I -->|Audio không hợp lệ| X
    J -->|Nhận dạng lỗi hoặc không có lời| X
~~~

Sơ đồ bám theo [ReadingPage.tsx](frontend/src/pages/ReadingPage.tsx), [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx), [ReadingService.java](backend/src/main/java/com/example/backend/service/ReadingService.java), [SpeechService.java](backend/src/main/java/com/example/backend/service/SpeechService.java), [routes.py](ai-server/app/speech/routes.py), [audio.py](ai-server/app/speech/audio.py), [loader.py](ai-server/app/speech/loader.py) và [ReadingPersistence.java](backend/src/main/java/com/example/backend/service/ReadingPersistence.java).

### 3.1. Học liệu và nghe mẫu

**Đầu vào:** mã nội dung bé chọn. Spring nạp học liệu từ JSON khi tạo ReadingCatalog; giao diện lấy danh sách bài qua GET /api/reading/lessons rồi tìm nội dung tương ứng trong danh sách, không cần gọi API chi tiết cho mỗi lần mở bài. **Đầu ra:** chữ/từ/câu, tên chữ, từ ví dụ và hình minh họa. Nguồn: [ReadingCatalog.java](backend/src/main/java/com/example/backend/service/ReadingCatalog.java), [ReadingPage.tsx](frontend/src/pages/ReadingPage.tsx).

**Đầu vào nghe mẫu:** văn bản cần đọc. Bộ phát ghép danh sách theo thứ tự learning-voice → phonics-audio → reading-samples; khi trùng khóa, nguồn đứng sau ghi đè nguồn trước. Vì vậy bản thu người thật được ưu tiên, tiếp theo là đoạn âm tạo sẵn và giọng tổng hợp khác. **Đầu ra:** phát file đã chọn; nếu không có file hoặc phát lỗi thì thử giọng tiếng Việt của trình duyệt, thiếu giọng thì báo rõ. Nguồn: [readingAudio.ts](frontend/src/audio/readingAudio.ts), các hàm preloadReadingSamples và speakReadingText.

File TTS được tạo sẵn bằng dịch vụ Microsoft Edge qua thư viện edge-tts, giọng vi-VN-HoaiMyNeural. Đây là dịch vụ bên ngoài ở bước tạo học liệu; đường đi gửi bài đọc không gọi Edge, và nút nghe mẫu không gọi một API TTS riêng của Spring/FastAPI. Nguồn: [generate_learning_voice.py](ai-server/tools/generate_learning_voice.py), [generate_phonics_audio.py](ai-server/tools/generate_phonics_audio.py), [readingAudio.ts](frontend/src/audio/readingAudio.ts).

### 3.2. Thu và gửi âm thanh

**Đầu vào:** micro hoặc file có sẵn. MediaRecorder, tức bộ ghi âm của trình duyệt, tạo dữ liệu âm thanh; hook dừng micro khi rời màn hình hoặc ẩn tab và từ chối quyền micro đến muộn khi tab đã ẩn. **Đầu ra:** bản ghi để nghe lại và gửi chủ động. Nguồn: [useAudioRecorder.ts](frontend/src/hooks/useAudioRecorder.ts).

Khi gửi, React tạo FormData, tức gói chứa cả file và các trường studentId, itemId, requestId; Axios thêm tiền tố /api. requestId là mã UUID để nhận biết lần gửi; cùng bản ghi giữ mã này khi thử lại; metadata mã/hash còn được giữ theo bé, nội dung và phiên/câu trò đọc trong sessionStorage. Mất phản hồi sẽ tra API trạng thái trước khi gửi lại; không lưu audio vào sessionStorage. Nguồn bổ sung: [readingSubmission.ts](frontend/src/api/readingSubmission.ts). Nguồn: [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx), [client.ts](frontend/src/api/client.ts).

### 3.3. Spring tiếp nhận

**Đầu vào:** gói gửi bài. Backend lấy đáp án từ catalog theo itemId, kiểm tra file và tính SHA-256, tức dấu kiểm tra dữ liệu, từ itemId, loại file và byte âm thanh; cùng UUID nhưng dữ liệu khác trả HTTP 409. **Đầu ra:** kết quả cũ nếu đã lưu đúng dữ liệu, hoặc yêu cầu nhận dạng mới. GET /api/reading/students/{id}/requests/{requestId} trả SAVED/PENDING/NOT_FOUND; request trùng đang chạy trong cùng process không gọi suy luận lần hai. Nguồn: [ReadingController.java](backend/src/main/java/com/example/backend/controller/ReadingController.java), [ReadingService.java](backend/src/main/java/com/example/backend/service/ReadingService.java), [ReadingPersistence.java](backend/src/main/java/com/example/backend/service/ReadingPersistence.java).

SpeechService chỉ chuyển file sang POST /speech/transcribe và kiểm tra cấu trúc kết quả trả về. Đáp án không được gửi cho model; API /api/speech/transcribe có tồn tại nhưng màn luyện đọc gửi qua /api/reading/attempts. Nguồn: [SpeechService.java](backend/src/main/java/com/example/backend/service/SpeechService.java), [SpeechController.java](backend/src/main/java/com/example/backend/controller/SpeechController.java), [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx).

### 3.4. FastAPI và model nhận dạng

**Đầu vào:** một trường file âm thanh. FastAPI kiểm tra định dạng khai báo và dữ liệu thật, giải mã WAV/FLAC bằng SoundFile hoặc Ogg/WebM/MP3/M4A bằng PyAV, rồi chuyển về mono, tức một kênh âm thanh, ở 16.000 mẫu/giây. **Đầu ra:** dãy mẫu số hợp lệ dài 0,25–30 giây, tối đa 10 MiB mỗi file. Nguồn: [routes.py](ai-server/app/speech/routes.py), [audio.py](ai-server/app/speech/audio.py).

**Đầu vào model:** dãy mẫu âm thanh, không có câu đáp án. WhisperProcessor chuẩn bị đặc trưng đầu vào; WhisperForConditionalGeneration sinh văn bản với ngôn ngữ Vietnamese và tác vụ transcribe. **Đầu ra:** transcript, tức lời máy nhận ra, thời gian xử lý, thời lượng bản ghi và định danh/hash model. Nguồn: [loader.py](ai-server/app/speech/loader.py), [contracts.py](ai-server/app/speech/contracts.py).

**Phân loại model:** code dùng bộ PhoWhisper có sẵn tại [thư mục model local](ai-server/model/phowhisper-vivos-final-clean), nạp file nội bộ với local_files_only=True; cấu hình xác nhận kiến trúc Whisper. [Prompt yêu cầu](project-memory/prompts/COMPLETE_VIETNAMESE_READING_SYSTEM.md) gọi đây là PhoWhisper đã fine-tune, nghĩa là đã tinh chỉnh từ model nền, nhưng không có dataset/log huấn luyện để kiểm chứng ai tinh chỉnh hoặc chất lượng lần tinh chỉnh đó; không đủ căn cứ gọi là model tự huấn luyện từ đầu của web. Nguồn đối chiếu: [loader.py](ai-server/app/speech/loader.py), [config.json](ai-server/model/phowhisper-vivos-final-clean/config.json), [PROJECT_CONTEXT.md](project-memory/PROJECT_CONTEXT.md).

### 3.5. Đối chiếu, lưu và trả kết quả

**Đầu vào:** transcript đã được SpeechService kiểm tra. Spring đối chiếu với các đáp án được chấp nhận, rồi lưu kết quả và cập nhật tiến độ trong cùng transaction, tức một nhóm thao tác cùng thành công hoặc cùng hủy khi lỗi; không giữ transaction lưu trong lúc chờ HTTP nhận dạng. **Đầu ra:** bản ghi bài đọc kèm nhận xét. Nguồn: [ReadingService.java](backend/src/main/java/com/example/backend/service/ReadingService.java), [ReadingComparisonService.java](backend/src/main/java/com/example/backend/service/ReadingComparisonService.java), [ReadingPersistence.java](backend/src/main/java/com/example/backend/service/ReadingPersistence.java).

Lượt đọc lưu transcript, kết quả đối chiếu, thời lượng, thời gian xử lý, tên và hash model; tiến độ tăng tổng lượt và tăng lượt khớp khi matched=true. Không có cột chứa file âm thanh thô trong bảng đọc; đường xử lý này không ghi file upload xuống kho lưu trữ. Nguồn: [ReadingPersistence.java](backend/src/main/java/com/example/backend/service/ReadingPersistence.java), [V8](backend/src/main/resources/db/migration/V8__Vietnamese_reading_and_games.sql), [audio.py](ai-server/app/speech/audio.py).

## 4. Cách tính mức khớp và lời động viên

### 4.1. Chuẩn hóa và lấy đáp án

Backend chuẩn hóa NFC, chữ thường, dấu câu/khoảng trắng; giữ dấu tiếng Việt. Chỉ dùng acceptedTexts trong catalog, hoặc sampleText khi thiếu; chọn cách đọc được chấp nhận có tỉ lệ phần khớp cao nhất. Với chữ cái, đây là các tên như b/bờ/bê, l/lờ/e lờ, không lấy từ ví dụ làm đáp án. Nguồn: [ReadingComparisonService.java](backend/src/main/java/com/example/backend/service/ReadingComparisonService.java), [ReadingMatchEvaluator.java](backend/src/main/java/com/example/backend/service/ReadingMatchEvaluator.java), [catalog.json](backend/src/main/resources/reading/catalog.json).

### 4.2. Chia tiếng và căn chỉnh

Tiếng là đơn vị tách tại khoảng trắng. Code tách dấu thanh khỏi chữ, giữ hình dạng nguyên âm như ă/â/ê/ô/ơ/ư, rồi xác định âm đầu và phần vần; thanh ngang cũng được tính là một phần. Đây là xử lý cấu trúc chữ của transcript, không phải phân tích âm vị trực tiếp từ audio. Nguồn: [ReadingMatchEvaluator.java](backend/src/main/java/com/example/backend/service/ReadingMatchEvaluator.java).

Mỗi cặp tiếng được căn chỉnh có các phần đang có ở một trong hai phía: âm đầu nếu có, vần, thanh. Tiếng không có âm đầu ở cả hai phía chỉ tính 2 phần; âm đầu bị thêm vào hoặc thiếu đi cũng là phần chưa khớp. Tên chữ được catalog chấp nhận nhưng chỉ là phụ âm đơn được so nguyên ký tự, không tạo vần/thanh giả. Nguồn: [ReadingMatchEvaluator.java](backend/src/main/java/com/example/backend/service/ReadingMatchEvaluator.java), các hàm parts/score.

Câu được căn chỉnh bằng quy hoạch động, tức tìm chuỗi thao tác có tổng chi phí nhỏ nhất. Thay một tiếng tốn số phần chưa khớp trong cặp; thêm/xóa một tiếng tốn toàn bộ phần của tiếng đó, không được phần khớp nào. Nguồn: [ReadingMatchEvaluator.java](backend/src/main/java/com/example/backend/service/ReadingMatchEvaluator.java), hàm align.

### 4.3. Công thức và ngưỡng

~~~text
M = tổng phần khớp sau căn chỉnh
T = tổng phần đang có sau căn chỉnh, kể cả tiếng thiếu/thừa
Tỉ lệ gốc = M / T
Phần trăm hiển thị = floor(M × 10000 / T) / 100
Đọc đúng = M == T; khi đó hiển thị đúng 100%
~~~

floor là bỏ phần lẻ phía sau, nên một bài còn lỗi không bị làm tròn lên 100%. Backend trả cả số đếm và phần trăm, không ép điểm thành 25/50/75/100; chọn mức động viên bằng số đếm nguyên trước khi trình bày. Nguồn: [ReadingMatchEvaluator.java](backend/src/main/java/com/example/backend/service/ReadingMatchEvaluator.java), hàm result.

| Tỉ lệ gốc | Lời động viên đúng theo yêu cầu | Sao trang trí |
| --- | --- | --- |
| Dưới 50% | Bé đã mạnh dạn đọc rồi! Mình nghe mẫu và thử lại nhé. | 1 |
| 50% đến dưới 75% | Bé làm được một nửa rồi đó! Đọc chậm thêm chút nha. | 2 |
| 75% đến dưới 100% | Gần đúng hết rồi! Chỉ còn một chút xíu nữa thôi. | 3 |
| 100% | Tuyệt vời! Bé đọc khớp hoàn toàn rồi! | 4 |

Các sao này chỉ động viên, không cộng vào sao thưởng. Giao diện có nhãn Mức khớp, trạng thái Đọc đúng/Chưa khớp hoàn toàn, gợi ý chỗ luyện, Nghe mẫu và Đọc lại; vẫn ghi rõ đây không phải điểm phát âm. Nguồn: [ReadingMatchEvaluator.java](backend/src/main/java/com/example/backend/service/ReadingMatchEvaluator.java), [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx).

### 4.4. Ví dụ minh họa và lỗi

Các ví dụ sau kiểm thuật toán từ transcript giả định, không phải số đo độ chính xác model:

| Đáp án / lời máy nghe | Phần khớp / tổng | Mức khớp | Kết luận |
| --- | --- | --- | --- |
| chó / chó | 3/3 | 100% | Đọc đúng. |
| chó / cho | 2/3 | 66,66% | Khớp ch/o, chưa khớp sắc/ngang; gợi ý dấu sắc. |
| chó / khó | 2/3 | 66,66% | Khớp o/sắc, chưa khớp âm đầu ch/kh. |
| chó / mèo | 0/3 | 0% | Có lời nhận dạng nhưng các phần chưa khớp. |
| áo / ao | 1/2 | 50% | Không có âm đầu; khớp vần, chưa khớp sắc/ngang. |
| bé yêu ba mẹ / bé yêu mẹ | 8/11 | 72,72% | Thiếu tiếng ba, mất cả 3 phần của tiếng đó. |
| bé yêu ba mẹ / bé rất yêu ba mẹ | 11/14 | 78,57% | Thừa tiếng rất, không được phần khớp của tiếng thừa. |

Nguồn và kiểm tra: [ReadingMatchTests.java](backend/src/test/java/com/example/backend/ReadingMatchTests.java), [ReadingMatchEvaluator.java](backend/src/main/java/com/example/backend/service/ReadingMatchEvaluator.java).

Nếu im lặng, không có lời, transcript rỗng hoặc lỗi hệ thống thì không tạo mức 0%. UI báo chưa gửi/nhận dạng được và mời đọc lại; ngưỡng im lặng/giới hạn audio giữ nguyên. Phần trăm 0 chỉ dùng khi đã có lời nhận dạng thành công nhưng không khớp phần nào. Nguồn: [audio.py](ai-server/app/speech/audio.py), [ReadingComparisonService.java](backend/src/main/java/com/example/backend/service/ReadingComparisonService.java), [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx).

### 4.5. Tương thích tiến độ, thưởng và lịch sử

Mức mới lưu tại comparison.readingMatch có version trong comparison_json hiện có; không đổi schema/migration. JSON lịch sử cũ không có trường đó vẫn xem được, không tự chấm lại. Nguồn: [ReadingDtos.java](backend/src/main/java/com/example/backend/dto/ReadingDtos.java), [ReadingPersistence.java](backend/src/main/java/com/example/backend/service/ReadingPersistence.java), [ReadingApiTests.java](backend/src/test/java/com/example/backend/ReadingApiTests.java).

Các trường matched và accuracy cũ tiếp tục dùng quy tắc đối chiếu nguyên tiếng để giữ nguyên tiến độ/trò chơi; accuracy cũ = max(0,1−khoảng cách sửa nguyên tiếng/max(số tiếng hai phía)). Không dùng giá trị cũ làm phần trăm hiển thị mới. Nguồn: [ReadingComparisonService.java](backend/src/main/java/com/example/backend/service/ReadingComparisonService.java), [ReadingGameService.java](backend/src/main/java/com/example/backend/service/ReadingGameService.java).

XP/sao thưởng và “đã hoàn thành” giữ nguyên: 2 XP cho mỗi nội dung/ngày có bài lưu; sao chỉ từ trò hoàn thành, không từ ngôi sao trang trí. Không có thay đổi ledger hay cách cộng matched_attempts. Nguồn: [ReadingPersistence.java](backend/src/main/java/com/example/backend/service/ReadingPersistence.java), [ReadingGameService.java](backend/src/main/java/com/example/backend/service/ReadingGameService.java).

## 5. Bảng file liên quan

Chỉ liệt kê file đã mở và đọc trong lượt khảo sát. File dùng chung chỉ mô tả phần trực tiếp phục vụ luyện đọc.

### Frontend

| File | Chức năng (1 câu) | Được gọi bởi / gọi đến |
| --- | --- | --- |
| [ReadingPage.tsx](frontend/src/pages/ReadingPage.tsx) | Tổ chức trang chủ, thư viện, thực hành và lịch sử đọc. | App → ReadingPractice, ReadingGames, API lessons/history/summary. |
| [readingSubmission.ts](frontend/src/api/readingSubmission.ts) | Tra mã lượt, phục hồi và thử lại có hủy. | ReadingPractice → API requests/attempts, sessionStorage. |
| [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx) | Ghi âm, gửi bài và hiển thị kết quả đối chiếu. | ReadingPage/ReadingGames → recorder, audio, POST /reading/attempts. |
| [useAudioRecorder.ts](frontend/src/hooks/useAudioRecorder.ts) | Quản lý quyền micro, bản ghi, file chọn và giải phóng thiết bị. | ReadingPractice → getUserMedia, MediaRecorder. |
| [useReadingAudio.ts](frontend/src/hooks/useReadingAudio.ts) | Nối component với bộ điều khiển âm thanh dùng chung. | Trang/component đọc → readingAudio. |
| [readingAudio.ts](frontend/src/audio/readingAudio.ts) | Chọn nguồn mẫu, phát file/giọng thiết bị và tránh phát chồng. | useReadingAudio → manifest, HTMLAudioElement, speechSynthesis. |
| [ReadingAudioPlayer.tsx](frontend/src/components/ReadingAudioPlayer.tsx) | Hiện điều khiển nghe mẫu và tốc độ phát. | ReadingPage → useReadingAudio. |
| [useReadingActivity.ts](frontend/src/hooks/useReadingActivity.ts) | Gửi nhịp trạng thái trang để ước lượng thời gian học đọc. | ReadingPage → POST /reading/students/{id}/activity. |
| [reading-types.ts](frontend/src/components/reading-types.ts) | Khai báo kiểu dữ liệu bài, kết quả, lịch sử và trò đọc. | ReadingPage, ReadingPractice, ReadingGames. |
| [ReadingGames.tsx](frontend/src/pages/ReadingGames.tsx) | Hiển thị sân chơi đọc và dùng bài đọc đã lưu cho trò cần giọng nói. | ReadingPage → ReadingPractice, API games/answers. |

### Backend

| File | Chức năng (1 câu) | Được gọi bởi / gọi đến |
| --- | --- | --- |
| [SpeechErrorAdvice.java](backend/src/main/java/com/example/backend/controller/SpeechErrorAdvice.java) | Trả SPEECH_BUSY trong phạm vi đọc/speech. | Controller → HTTP 503 và Retry-After. |
| [SpeechApiException.java](backend/src/main/java/com/example/backend/exception/SpeechApiException.java) | Tách lỗi speech bận. | SpeechService/ReadingService → SpeechErrorAdvice. |
| [ReadingController.java](backend/src/main/java/com/example/backend/controller/ReadingController.java) | Nhận API học liệu, bài đọc, lịch sử và hoạt động đọc. | Frontend → các service đọc. |
| [ReadingCatalog.java](backend/src/main/java/com/example/backend/service/ReadingCatalog.java) | Nạp và tra học liệu theo mã ổn định. | Controller/ReadingService → catalog.json. |
| [ReadingMatchEvaluator.java](backend/src/main/java/com/example/backend/service/ReadingMatchEvaluator.java) | Căn chỉnh tiếng và tính mức khớp các phần, gợi ý và sao động viên. | ReadingComparisonService → readingMatch trong JSON kết quả. |
| [ReadingService.java](backend/src/main/java/com/example/backend/service/ReadingService.java) | Điều phối kiểm tra lượt gửi, nhận dạng, so sánh và lưu. | Controller → SpeechService, Comparison, Persistence. |
| [SpeechService.java](backend/src/main/java/com/example/backend/service/SpeechService.java) | Gửi audio tới AI và kiểm tra phản hồi nhận dạng. | ReadingService/SpeechController → FastAPI /speech/transcribe. |
| [SpeechController.java](backend/src/main/java/com/example/backend/controller/SpeechController.java) | Cung cấp cổng kiểm tra trạng thái và nhận dạng độc lập. | API /api/speech → SpeechService. |
| [ReadingComparisonService.java](backend/src/main/java/com/example/backend/service/ReadingComparisonService.java) | Chuẩn hóa và căn chỉnh đáp án với lời nhận dạng. | ReadingService/ReadingGameService → VietnameseText. |
| [VietnameseText.java](backend/src/main/java/com/example/backend/util/VietnameseText.java) | Chuẩn hóa Unicode NFC để giữ chữ có dấu nhất quán. | ReadingComparisonService → Java Normalizer. |
| [ReadingPersistence.java](backend/src/main/java/com/example/backend/service/ReadingPersistence.java) | Lưu bài, tiến độ và truy vấn lịch sử/thống kê đọc. | Controller/ReadingService → các bảng reading_*. |
| [ReadingActivityService.java](backend/src/main/java/com/example/backend/service/ReadingActivityService.java) | Tính thời gian hoạt động bằng đồng hồ server. | Controller → reading_activity_sessions. |
| [ReadingGameService.java](backend/src/main/java/com/example/backend/service/ReadingGameService.java) | Xác nhận đáp án và thưởng các trò trong sân chơi đọc. | Controller → catalog, reading_attempts, bảng phiên/câu trả lời. |
| [ReadingDtos.java](backend/src/main/java/com/example/backend/dto/ReadingDtos.java) | Định nghĩa dữ liệu yêu cầu và kết quả đọc trao đổi qua API. | Controller và các service đọc. |
| [SpeechDtos.java](backend/src/main/java/com/example/backend/dto/SpeechDtos.java) | Định nghĩa phản hồi nhận dạng và trạng thái AI. | SpeechService ↔ JSON từ FastAPI. |
| [catalog.json](backend/src/main/resources/reading/catalog.json) | Chứa chữ, từ/cụm từ, câu và các đáp án được chấp nhận. | ReadingCatalog đọc khi khởi tạo. |

### AI và nguồn nghe mẫu

| File | Chức năng (1 câu) | Được gọi bởi / gọi đến |
| --- | --- | --- |
| [complete_reading_samples.py](ai-server/tools/complete_reading_samples.py) | Tạo mẫu đọc thiếu và xuất trang nghe duyệt. | Chạy thủ công → generate_learning_voice/Edge. |
| [evaluate_reading_asr.py](ai-server/tools/evaluate_reading_asr.py) | Tính WER/tỉ lệ câu khớp từ dữ liệu thật. | CLI → FastAPI hoặc transcript thật. |
| [main.py](ai-server/main.py) | Đăng ký router speech và nạp model speech khi khởi động. | Uvicorn → speech.load, speech router. |
| [routes.py](ai-server/app/speech/routes.py) | Nhận multipart audio và trả lời nhận dạng hoặc lỗi có mã. | SpeechService → decode_audio, speech.transcribe. |
| [audio.py](ai-server/app/speech/audio.py) | Giải mã và kiểm tra âm thanh trong bộ nhớ. | routes → SoundFile, PyAV, SciPy. |
| [loader.py](ai-server/app/speech/loader.py) | Nạp checkpoint nội bộ và chạy nhận dạng tiếng Việt. | main/routes → WhisperProcessor, WhisperForConditionalGeneration. |
| [contracts.py](ai-server/app/speech/contracts.py) | Quy định cấu trúc thành công, trạng thái và lỗi speech. | routes/loader/audio → phản hồi JSON. |
| [config.json](ai-server/model/phowhisper-vivos-final-clean/config.json) | Mô tả kiến trúc Whisper của checkpoint đang được tích hợp. | loader → from_pretrained. |
| [processor_config.json](ai-server/model/phowhisper-vivos-final-clean/processor_config.json) | Cấu hình bộ xử lý đặc trưng âm thanh của checkpoint. | WhisperProcessor đọc khi nạp. |
| [generate_learning_voice.py](ai-server/tools/generate_learning_voice.py) | Tạo trước file giọng mẫu tổng hợp và metadata nguồn. | Chạy thủ công → Edge TTS → learning-voice. |
| [generate_phonics_audio.py](ai-server/tools/generate_phonics_audio.py) | Tạo bộ đoạn giọng tổng hợp mà loader nghe mẫu có thể dùng lại. | Chạy thủ công → Edge TTS → phonics-audio. |
| [fetch_reading_samples.py](ai-server/tools/fetch_reading_samples.py) | Tải và kiểm tra bản thu lời nói có nguồn cho nghe mẫu. | Chạy thủ công → Wikimedia → reading-samples. |
| [manifest người đọc](frontend/public/reading-samples/manifest.json) | Ghi văn bản, đường dẫn và checksum các bản thu người thật. | readingAudio → file MP3. |
| [manifest giọng tổng hợp](frontend/public/learning-voice/manifest.json) | Ghi file TTS và cờ xác nhận bản tạo hoàn tất. | readingAudio → file có complete=true. |
| [manifest đoạn âm](frontend/public/phonics-audio/segments-manifest.json) | Ghi các đoạn âm dùng chung theo văn bản. | readingAudio → file WAV có complete=true. |
| [sources.json](frontend/public/reading-audio/sources.json) | Ghi nguồn và giấy phép tiếng con vật dùng trong học đọc. | Tài liệu nguồn đối chiếu file mà readingAudio phát. |

### Database

| File | Chức năng (1 câu) | Được gọi bởi / gọi đến |
| --- | --- | --- |
| [V8__Vietnamese_reading_and_games.sql](backend/src/main/resources/db/migration/V8__Vietnamese_reading_and_games.sql) | Tạo bảng bài đọc, tiến độ, phiên và câu trả lời trò đọc. | Flyway → reading_attempts/progress/game_sessions/game_answers. |
| [V9__Reading_activity_time.sql](backend/src/main/resources/db/migration/V9__Reading_activity_time.sql) | Tạo bảng phiên đo thời gian học đọc. | Flyway → reading_activity_sessions. |
| [database.dbml](project-memory/database.dbml) | Mô tả tham chiếu các bảng đọc tương ứng V8/V9. | Tài liệu đối chiếu; không được service dùng để tạo bảng. |

### Test

| File | Chức năng (1 câu) | Được gọi bởi / gọi đến |
| --- | --- | --- |
| [ReadingRequestConcurrencyTests.java](backend/src/test/java/com/example/backend/ReadingRequestConcurrencyTests.java) | Kiểm cùng mã đang chạy chỉ suy luận một lần. | JUnit/Mockito → ReadingService. |
| [test_reading_asr_evaluation.py](ai-server/tests/test_reading_asr_evaluation.py) | Kiểm thuật toán WER và manifest. | unittest → evaluate_reading_asr. |
| [ReadingMatchTests.java](backend/src/test/java/com/example/backend/ReadingMatchTests.java) | Kiểm phần khớp, tên chữ, ngưỡng và tương thích JSON cũ. | JUnit → ReadingMatchEvaluator/Comparison. |
| [reading-permissions.spec.ts](frontend/e2e/reading-permissions.spec.ts) | Kiểm lỗi gửi backend cũ, hai tab và phần trăm thật trên trình duyệt. | Playwright → web, API, ASR thật. |
| [ReadingApiTests.java](backend/src/test/java/com/example/backend/ReadingApiTests.java) | Kiểm tra API, lưu dữ liệu, đối chiếu, chống gửi trùng và thời gian đọc. | JUnit/MockMvc → backend/database; SpeechService được thay bằng đối tượng kiểm thử. |
| [SpeechServiceTests.java](backend/src/test/java/com/example/backend/SpeechServiceTests.java) | Kiểm tra gói HTTP sang AI và phản hồi/lỗi của gateway. | JUnit → HTTP server giả lập trong test; không đo chất lượng model. |
| [test_speech_api.py](ai-server/tests/test_speech_api.py) | Kiểm tra giải mã, giới hạn, lỗi và nhận dạng thật với fixture nếu có. | unittest/TestClient → FastAPI, checkpoint local, WAV thử. |
| [reading.spec.ts](frontend/e2e/reading.spec.ts) | Kiểm tra luồng đọc qua trình duyệt, nhận dạng, lưu và mở lại. | Playwright → frontend/backend/AI; micro tự động dùng thiết bị ảo. |
| [reading-audio.spec.ts](frontend/e2e/reading-audio.spec.ts) | Kiểm tra nguồn nghe mẫu, phát lại và vòng đời micro/âm thanh. | Playwright → trang đọc, các file mẫu và nhánh lỗi. |
| [reading-speech.json](ai-server/tests/fixtures/reading-speech.json) | Ghi lời chép tham chiếu, nguồn, giấy phép và hash WAV kiểm thử. | test_speech_api.py → đối chiếu fixture. |
| [README fixture](ai-server/tests/fixtures/README.md) | Nêu nguồn và giới hạn của bản thu thử nhận dạng. | Người chạy test → reading-speech.wav. |


## 6. Dataset và dữ liệu

### 6.1. Dữ liệu huấn luyện/đánh giá model

**Không có dataset huấn luyện ASR trong dự án được khảo sát.** Có bộ artifact để chạy model và một bản thu kiểm thử tích hợp; artifact là các file đã xuất để nạp model, không phải tập âm thanh huấn luyện. Tên thư mục chứa “vivos” không đủ để suy ra dataset VIVOS đã được đóng gói hoặc xác nhận cách chia tập. Nguồn kiểm tra: [thư mục checkpoint](ai-server/model/phowhisper-vivos-final-clean), [loader.py](ai-server/app/speech/loader.py), [test_speech_api.py](ai-server/tests/test_speech_api.py); cách tìm lại ở script dưới.

| Tên | Đường dẫn | Nguồn | Định dạng | Số lượng | Dùng để làm gì |
| --- | --- | --- | --- | --- | --- |
| Dataset huấn luyện ASR | [Khu vực AI đã khảo sát](ai-server) | Không tìm thấy trong dự án. | Không tìm thấy trong dự án. | Không tìm thấy số mẫu, số giờ hoặc chia train/val/test trong dự án. | Không có tập huấn luyện ASR để kiểm chứng việc tinh chỉnh. |
| Bộ model suy luận | [phowhisper-vivos-final-clean](ai-server/model/phowhisper-vivos-final-clean) | Bộ local do dự án tích hợp; nguồn tinh chỉnh chưa được chứng minh bằng log. | JSON, safetensors, BIN. | Đếm lại 7 file; chỉ 1 file trọng số model.safetensors. | loader nạp model để nhận dạng, không chạy huấn luyện. |
| Bản thu thử “mèo” | [reading-speech.wav](ai-server/tests/fixtures/reading-speech.wav), [metadata](ai-server/tests/fixtures/reading-speech.json) | Lingua Libre/Wikimedia; metadata ghi CC0 1.0. | WAV PCM16, mono, 16.000 Hz. | Đếm lại 1 file audio, 1 đơn vị lời chép; 16.853 mẫu âm thanh, 1,0533125 giây. | Smoke test, tức kiểm tra ngắn để xác nhận đường nhận dạng hoạt động; không phải bộ đánh giá giọng trẻ. |

Chưa tìm thấy trong dự án tập train/validation/test cho nhận dạng đọc, tức tập huấn luyện/tập chọn cấu hình/tập kiểm tra độc lập. Không tìm thấy trong dự án số lỗi nhận dạng trên một bộ đánh giá đủ mẫu. File training_args.bin có mặt nhưng không được nạp để suy đoán lịch sử huấn luyện; loader thực tế không dùng file này. Nguồn: [loader.py](ai-server/app/speech/loader.py), [PROJECT_CONTEXT.md](project-memory/PROJECT_CONTEXT.md), [README fixture](ai-server/tests/fixtures/README.md).

### 6.2. Nội dung bài đọc và âm thanh mẫu

Các số dưới đây đếm lại từ JSON và file thật sau khi bổ sung mẫu. Thời lượng tính từ số mẫu sau giải mã chia tần số lấy mẫu; “đơn vị cách trắng” là phần tách bằng split(), chưa phải số từ ngôn ngữ học. Nguồn: [catalog.json](backend/src/main/resources/reading/catalog.json), các manifest trong bảng và script mục 6.4.

| Tên | Đường dẫn | Nguồn | Định dạng | Số lượng | Dùng để làm gì |
| --- | --- | --- | --- | --- | --- |
| Danh mục bài đọc | [catalog.json](backend/src/main/resources/reading/catalog.json) | Học liệu biên soạn trong repository. | JSON. | 9 nhóm, 109 nội dung: 29 LETTER, 77 WORD, 3 SENTENCE; 129 dòng; 141 đơn vị cách trắng ở text. | Hiện bài và lấy đáp án trên server. |
| Văn bản cần giọng mẫu | [catalog.json](backend/src/main/resources/reading/catalog.json) | sampleText và exampleText. | Chuỗi JSON. | 125 chuỗi khác nhau theo khóa frontend; tổng sampleText có 148 đơn vị cách trắng khi cộng mọi nội dung. | Kiểm mức phủ file nghe mẫu. |
| Bản thu người thật | [manifest](frontend/public/reading-samples/manifest.json), [nguồn](frontend/public/reading-samples/SOURCES.md) | Lingua Libre/Wikimedia; metadata CC0. | MP3. | 8 file, 7,829333 giây; cả 8 được chọn khi trùng với nguồn tổng hợp. | Nguồn nghe mẫu ưu tiên. |
| Nguồn giọng TTS tạo sẵn | [manifest](frontend/public/learning-voice/manifest.json), [nguồn](frontend/public/learning-voice/SOURCES.md) | Microsoft Edge TTS, Hoài My; âm tổng hợp. | MP3 và JSON. | 146 file/mục, 145 complete=true, 373,42 giây ở các mục hợp lệ; 100 file được chọn cho bài đọc, 257,272 giây. | Nghe mẫu; mục chưa hoàn tất bị bỏ qua. |
| Các file TTS vừa bổ sung | [danh sách](frontend/public/learning-voice/reading-review.json), [nghe duyệt](frontend/public/learning-voice/reading-review.html) | Tạo thật bằng công cụ edge-tts hiện có; chưa nghe duyệt chuyên môn. | 85 MP3 và metadata. | 85 file mới, tổng 218,692 giây; là phần bổ sung của nguồn learning-voice phía trên, không cộng hai lần. | Lấp 85 chuỗi thiếu file đã đếm trước sửa. |
| Đoạn TTS dùng chung | [segments-manifest.json](frontend/public/phonics-audio/segments-manifest.json), [nguồn](frontend/public/phonics-audio/SOURCES.md) | Microsoft Edge TTS tạo trước. | WAV và JSON. | 55 mục/file được manifest trỏ tới, 26,654875 giây; 17 nguồn được chọn cho bài đọc, 8,74825 giây. | Cho mẫu trùng khóa; không lấy mọi file khác trong thư mục làm bài đọc. |
| Tiếng kêu con vật | [sources.json](frontend/public/reading-audio/sources.json), [nguồn](frontend/public/reading-audio/SOURCES.md) | Bản thu Wikimedia, giấy phép theo từng nguồn. | OGG và MP3. | 6 âm, 12 file; mỗi bộ định dạng 41,492125 giây, cả hai 82,98425 giây. | Nghe tiếng kêu, không thay giọng đọc tên. |

Phân bố 109 nội dung giữ nguyên: alphabet 29; words 5; sentences 3; animals 25; plants 9; flowers 4; fruits 11; objects 14; nature 9. Giao diện gộp thành 6 thế giới, nên 9 nhóm JSON không đồng nghĩa 9 thẻ chủ đề. Nguồn: [catalog.json](backend/src/main/resources/reading/catalog.json), [ReadingPage.tsx](frontend/src/pages/ReadingPage.tsx).

**Mức phủ file hiện tại: 125/125, không còn văn bản thiếu file.** Nguồn cuối được chọn gồm 8 bản thu người thật, 17 đoạn phonics và 100 file learning-voice, tổng 273,849583 giây. Trước sửa là 40/125 và thiếu 85; đây là mức phủ kỹ thuật, chưa chứng minh mẫu đã được chuyên gia duyệt hoặc nghe qua thiết bị thật. Nguồn: ba manifest, [readingAudio.ts](frontend/src/audio/readingAudio.ts), script mục 6.4 và [kết quả](KET_QUA_CAI_TIEN_LUYEN_DOC.md).

Một số yêu cầu từng bị Edge đóng kết nối trước khi trả audio; chỉ giữ file sau khi provider hoàn tất và metadata từ bao phủ văn bản. Mẫu “nấm” dùng yêu cầu “nấm.” để chốt câu, requestedText/providerText ghi đúng sự khác biệt dấu chấm cuối; không đổi từ hay dấu tiếng Việt, khóa nghe mẫu bỏ dấu câu cuối như trước. Nguồn: [complete_reading_samples.py](ai-server/tools/complete_reading_samples.py), [review JSON](frontend/public/learning-voice/reading-review.json), [readingAudio.ts](frontend/src/audio/readingAudio.ts).

Các file này là học liệu nghe mẫu, không phải dataset huấn luyện ASR và không có chia train/val/test. Số thiếu bản thu **người thật** vẫn là 117/125; số thiếu file từ **mọi nguồn** hiện là 0/125. Nguồn: [manifest người thật](frontend/public/reading-samples/manifest.json), [loader.py](ai-server/app/speech/loader.py), script mục 6.4.

### 6.3. Dữ liệu sinh ra khi người dùng luyện đọc

| Tên | Đường dẫn | Nguồn | Định dạng | Số lượng | Dùng để làm gì |
| --- | --- | --- | --- | --- | --- |
| reading_attempts | [Khai báo V8](backend/src/main/resources/db/migration/V8__Vietnamese_reading_and_games.sql), [ghi/đọc](backend/src/main/java/com/example/backend/service/ReadingPersistence.java) | Lượt nhận dạng và đối chiếu thành công, kể cả chưa khớp. | Bản ghi SQL; đối chiếu lưu JSON. | Chưa đếm bản ghi database ứng dụng; không coi là 0. | Lưu transcript, mẫu, kết quả, thời lượng, thời gian và định danh model. |
| reading_progress | [V8](backend/src/main/resources/db/migration/V8__Vietnamese_reading_and_games.sql), [ReadingPersistence](backend/src/main/java/com/example/backend/service/ReadingPersistence.java) | Cập nhật từ bài đọc đã lưu. | SQL theo cặp bé/nội dung. | Chưa đếm database ứng dụng; kiểm thử dùng schema QA riêng. | Tổng lượt, lượt khớp và mốc luyện gần nhất. |
| reading_game_sessions / reading_game_answers | [V8](backend/src/main/resources/db/migration/V8__Vietnamese_reading_and_games.sql), [ReadingGameService](backend/src/main/java/com/example/backend/service/ReadingGameService.java) | Phiên/câu trả lời trong sân chơi đọc. | SQL; kế hoạch câu hỏi JSON. | Chưa đếm database ứng dụng; kiểm thử dùng schema QA riêng. | Lưu câu đã trả lời, kết quả, thưởng và bài ASR làm bằng chứng cho trò đọc. |
| reading_activity_sessions | [V9](backend/src/main/resources/db/migration/V9__Reading_activity_time.sql), [ReadingActivityService](backend/src/main/java/com/example/backend/service/ReadingActivityService.java) | Sự kiện START/PULSE/END. | SQL với thời điểm và số giây. | Chưa đếm database ứng dụng; kiểm thử dùng schema QA riêng. | Ước lượng thời gian hoạt động trên trang đọc. |
| Bản ghi âm tạm | [useAudioRecorder.ts](frontend/src/hooks/useAudioRecorder.ts), [routes.py](ai-server/app/speech/routes.py), [audio.py](ai-server/app/speech/audio.py) | Micro hoặc file do người dùng chọn. | Blob trên trình duyệt, byte/mẫu âm thanh khi xử lý. | Không có kho audio người dùng được lưu trong luồng này để đếm. | Nghe lại trước khi gửi và đưa vào ASR; không tự trở thành dataset huấn luyện. |

V8/V9 khai báo tổng cộng 5 bảng tên bắt đầu bằng reading_. Các định nghĩa đọc trong [database.dbml](project-memory/database.dbml) tương ứng các bảng này, nhưng chưa lấy schema QA và số bản ghi thử làm số liệu database ứng dụng; schema QA đã chạy thật V1–V12 và có đủ các bảng đọc. Nguồn: [V8](backend/src/main/resources/db/migration/V8__Vietnamese_reading_and_games.sql), [V9](backend/src/main/resources/db/migration/V9__Reading_activity_time.sql).

### 6.4. Cách đếm có thể chạy lại

Chạy từ thư mục gốc dự án bằng PowerShell. Script chỉ đọc JSON/file, giải mã âm thanh trong bộ nhớ và in kết quả; không gọi dịch vụ bên ngoài hay tạo dữ liệu. Python dùng PyAV đã có trong môi trường AI.

~~~powershell
@'
from pathlib import Path
import collections, hashlib, json, os, re, unicodedata, wave
import av

root = Path.cwd()
def load(rel):
    return json.loads((root / rel).read_text(encoding="utf-8-sig"))
def key(text):
    text = unicodedata.normalize("NFC", text).lower()
    return re.sub(r"[.,;:!?]+$", "", re.sub(r"\s+", " ", text).strip())
def duration(path):
    with av.open(str(path)) as container:
        return sum(f.samples / f.sample_rate for f in container.decode(audio=0))

catalog_path = root / "backend/src/main/resources/reading/catalog.json"
lessons = load(catalog_path.relative_to(root))
items = [item for lesson in lessons for item in lesson["items"]]
required = {key(i["sampleText"]) for i in items}
required |= {key(i["exampleText"]) for i in items if i.get("exampleText")}
print("catalog", len(lessons), len(items),
      dict(collections.Counter(i["kind"] for i in items)))
print("groups", {lesson["id"]: len(lesson["items"]) for lesson in lessons})
print("lines/text_units/sample_units/unique_samples",
      len(catalog_path.read_text(encoding="utf8").splitlines()),
      sum(len(i["text"].split()) for i in items),
      sum(len(i["sampleText"].split()) for i in items), len(required))

merged = {}
sources = [
    ("learning-voice", "manifest.json", True),
    ("phonics-audio", "segments-manifest.json", True),
    ("reading-samples", "manifest.json", False),
]
for folder, manifest, require_complete in sources:
    entries = load(f"frontend/public/{folder}/{manifest}")["entries"]
    selected = [e for e in entries
                if not require_complete or e.get("complete") is True]
    seconds = 0
    for entry in selected:
        path = root / "frontend/public" / entry["src"].lstrip("/")
        assert path.is_file(), path
        assert hashlib.sha256(path.read_bytes()).hexdigest() == entry["sha256"]
        measured = duration(path)
        assert abs(measured - entry["durationSeconds"]) < 0.00001
        seconds += measured
        merged[key(entry["text"])] = (folder, measured)
    print("source", folder, "entries", len(entries), "usable", len(selected),
          "seconds", round(seconds, 6))

chosen = collections.defaultdict(list)
for text in required & merged.keys():
    folder, seconds = merged[text]
    chosen[folder].append(seconds)
print("coverage/missing", len(required & merged.keys()), len(required - merged.keys()))
for folder, values in sorted(chosen.items()):
    print("chosen", folder, len(values), round(sum(values), 6))
print("chosen_total", round(sum(sum(v) for v in chosen.values()), 6))

for extension in (".ogg", ".mp3"):
    files = list((root / "frontend/public/reading-audio").glob("*" + extension))
    print("animal", extension, len(files), round(sum(map(duration, files)), 6))

fixture = root / "ai-server/tests/fixtures/reading-speech.wav"
with wave.open(str(fixture), "rb") as wav:
    print("fixture", 1, wav.getnframes(), wav.getframerate(),
          wav.getnchannels(), wav.getsampwidth(), wav.getnframes()/wav.getframerate())
print("fixture_sha256", hashlib.sha256(fixture.read_bytes()).hexdigest())
assert hashlib.sha256(fixture.read_bytes()).hexdigest() == load(
    "ai-server/tests/fixtures/reading-speech.json")["sha256"]
model = root / "ai-server/model/phowhisper-vivos-final-clean"
print("model_file_count", sum(p.is_file() for p in model.iterdir()))
with (model / "model.safetensors").open("rb") as handle:
    print("model_sha256", hashlib.file_digest(handle, "sha256").hexdigest())

for rel, pattern in [
    ("backend/src/test/java/com/example/backend/ReadingApiTests.java", r"@Test\b"),
    ("backend/src/test/java/com/example/backend/SpeechServiceTests.java", r"@Test\b"),
    ("ai-server/tests/test_speech_api.py", r"^    def test_"),
    ("frontend/e2e/reading.spec.ts", r"^\s*test\("),
    ("frontend/e2e/reading-audio.spec.ts", r"^\s*test\("),
]:
    print("test_definitions", rel,
          len(re.findall(pattern, (root/rel).read_text(encoding="utf8"), re.M)))

skip = {".git", ".venv", "venv", "node_modules", "build", "dist",
        "__pycache__", "vendor", ".gradle"}
candidates = []
for directory, folders, filenames in os.walk(root):
    folders[:] = [name for name in folders if name not in skip]
    for name in filenames:
        if re.search(r"vivos|trainer_state|speech.*train|train.*speech|\.ipynb$", name, re.I):
            candidates.append(str((Path(directory)/name).relative_to(root)))
print("training_filename_candidates", candidates)
'@ | .\ai-server\.venv\Scripts\python.exe -X utf8 -B -
~~~

Kết quả đếm hiện tại: catalog 9/109; loại 29/77/3; dòng/đơn vị text/đơn vị sample/chuỗi mẫu khác nhau = 129/141/148/125; mức phủ 125, thiếu 0; model 7 file; các số khai báo test theo thứ tự là 13/4/23/11/12. Playwright mở rộng một test theo hai loại lỗi micro: reading.spec.ts có11ca, reading-audio.spec.ts có13ca; thêm6ca trong reading-permissions.spec.ts là30ca đã chạy đạt. ReadingMatchTests có9 test và concurrency có1 test bổ sung. Tìm tên file huấn luyện như script không có kết quả; đã đối chiếu thêm nội dung module speech và tài liệu, không lấy riêng phép tìm tên làm bằng chứng lịch sử huấn luyện. Nguồn số đếm: các đường dẫn được script mở ở trên.

### 6.5. Số chỉ được ghi trong tài liệu cũ

[READING_ACCEPTANCE.md](project-memory/READING_ACCEPTANCE.md) ghi lần kiểm thử trước đã nhận “MÈO” từ bản thu “mèo”, thời gian suy luận khoảng 2.890,668 ms trên CPU. Đây là số trong tài liệu lịch sử, không phải thời gian đo lại trong lượt này; thời lượng 1,0533125 giây của file thì đã đếm lại từ WAV.

Cùng tài liệu ghi 21/21 E2E đạt ở một lượt trước; E2E là kiểm thử xuyên suốt qua trình duyệt và các dịch vụ. Số này thuộc bộ kiểm thử ở thời điểm đó, không phải kết quả chạy mới hoặc số test luyện đọc hiện tại; code hiện có 11 khai báo test trong reading.spec.ts và 12 khai báo trong reading-audio.spec.ts; một khai báo chạy với hai loại lỗi micro nên Playwright thực chạy 11+13=24 ca, đã đạt trong một lượt mới. Nguồn: [READING_ACCEPTANCE.md](project-memory/READING_ACCEPTANCE.md), [reading.spec.ts](frontend/e2e/reading.spec.ts), [reading-audio.spec.ts](frontend/e2e/reading-audio.spec.ts).

Hash trọng số đã đọc lại từ file thật là 68be1132662ee33a22d8ad80f59daf4825175e088fc698f5ae102cbd8c10ab9a, khớp giá trị trong [PROJECT_CONTEXT.md](project-memory/PROJECT_CONTEXT.md). Hash trùng chỉ xác nhận đúng file trọng số, không xác nhận độ chính xác trên giọng trẻ. Nguồn file: [model.safetensors](ai-server/model/phowhisper-vivos-final-clean/model.safetensors), cách tính ở script trên.

### 6.6. Công cụ đánh giá nhận dạng đã bổ sung

[evaluate_reading_asr.py](ai-server/tools/evaluate_reading_asr.py) đọc một thư mục audio và references.jsonl có lời chép thật. Công cụ gửi từng audio tới FastAPI hoặc đọc transcript đã nhận dạng thật, rồi tính WER = tổng thao tác thêm/xóa/thay / tổng đơn vị cách trắng tham chiếu; WER có thể lớn hơn 1 nếu nhiều nội dung thừa.

Tỉ lệ câu khớp = số câu giống nhau sau chuẩn hóa / số mẫu. Giữ dấu tiếng Việt; nếu có file lỗi hoặc trộn hash checkpoint thì không trả chỉ số cho toàn bộ tập. Có [hướng dẫn dữ liệu](ai-server/tools/READING_ASR_EVALUATION.md) và [5 test thuật toán](ai-server/tests/test_reading_asr_evaluation.py) đạt, nhưng chưa có dữ liệu giọng trẻ nên chưa công bố accuracy, WER hoặc tỉ lệ câu khớp của model trên trẻ.

## 7. Hạn chế hiện tại và hướng phát triển

### 7.1. Trạng thái đã xác minh

| Mức | Kết luận có căn cứ | Bằng chứng |
| --- | --- | --- |
| Đã chạy lại được | Backend QA, FastAPI/PhoWhisper và frontend chạy thật; WAV “mèo” được nhận dạng, lưu và mở lại. | [reading.spec.ts](frontend/e2e/reading.spec.ts), [test_speech_api.py](ai-server/tests/test_speech_api.py), [kết quả](KET_QUA_CAI_TIEN_LUYEN_DOC.md). |
| Đã kiểm thử các sửa chính | 27 test Java và 30 E2E đọc đạt trong lượt mức khớp mới; build/lint/bootJar đạt. Kết quả 23 test speech và 5 test WER thuộc lượt ổn định trước, không đổi model/decoder trong lượt mức khớp này. | [ReadingApiTests.java](backend/src/test/java/com/example/backend/ReadingApiTests.java), [ReadingRequestConcurrencyTests.java](backend/src/test/java/com/example/backend/ReadingRequestConcurrencyTests.java), [SpeechServiceTests.java](backend/src/test/java/com/example/backend/SpeechServiceTests.java), [test_reading_asr_evaluation.py](ai-server/tests/test_reading_asr_evaluation.py), [kết quả](KET_QUA_CAI_TIEN_LUYEN_DOC.md). |
| Chưa nghiệm thu bằng tai | File TTS tạo thật và có metadata; cờ complete xác nhận luồng tạo file hoàn tất, không xác nhận chuẩn phát âm giáo dục. | [danh sách file mới](frontend/public/learning-voice/reading-review.json), [trang nghe duyệt](frontend/public/learning-voice/reading-review.html). |
| Chưa có dữ liệu chất lượng giọng trẻ | Chưa có dataset huấn luyện/đánh giá ASR của giọng trẻ trong dự án; không công bố WER hay tỉ lệ câu khớp của model trên trẻ. | [hướng dẫn đánh giá](ai-server/tools/READING_ASR_EVALUATION.md), [fixture](ai-server/tests/fixtures/README.md). |
| Mới là hướng phát triển | Quản trị catalog qua giao diện và chấm phát âm chuyên biệt chưa được triển khai. | [ReadingCatalog.java](backend/src/main/java/com/example/backend/service/ReadingCatalog.java), [ReadingController.java](backend/src/main/java/com/example/backend/controller/ReadingController.java), [ReadingComparisonService.java](backend/src/main/java/com/example/backend/service/ReadingComparisonService.java). |

### 7.2. Những kết luận cũ đã kiểm tra lại

- Báo cáo cũ đúng khi phát hiện giọng tổng hợp ghi đè bản thu người thật và bộ lọc chỉ lọc trang hiện tại. Hai điểm này đã được sửa bằng thứ tự ghép nguồn và điều kiện SQL trước LIMIT/OFFSET. Nguồn: [readingAudio.ts](frontend/src/audio/readingAudio.ts), [ReadingPersistence.java](backend/src/main/java/com/example/backend/service/ReadingPersistence.java).
- Lỗi test fallback không chứng minh ứng dụng phát giọng giả: test cũ chỉ chặn MP3, bỏ sót WAV của nguồn phonics. Test đã chặn đủ nguồn; test giọng người và test giọng tổng hợp được kiểm tra với đúng nguồn dự kiến, không giả kết quả ASR thành công. Nguồn: [reading-audio.spec.ts](frontend/e2e/reading-audio.spec.ts).
- Không áp dụng kết luận lịch sử “thiếu checkpoint” cho máy hiện tại: đủ file, model nạp được và test speech thật đạt. Tuy nhiên không dùng kết quả đó để suy ra model đã được đánh giá trên giọng trẻ. Nguồn: [loader.py](ai-server/app/speech/loader.py), [test_speech_api.py](ai-server/tests/test_speech_api.py), [kết quả](KET_QUA_CAI_TIEN_LUYEN_DOC.md).
- Những mô tả chỉ có backend AI “Giai đoạn 2”, chỉ dùng TTS thiết bị hoặc chưa chạy ứng dụng phải đọc theo thời điểm lịch sử. Bản hiện tại có đủ luồng frontend/API/lưu; nguồn file hiện tại và số đếm mới được ghi tại mục 6. Nguồn: [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx), [ReadingService.java](backend/src/main/java/com/example/backend/service/ReadingService.java), [readingAudio.ts](frontend/src/audio/readingAudio.ts).
- Điểm/chấm/XP/sao và định nghĩa “đã hoàn thành” giữ nguyên. Số thưởng tổng hợp trên đầu màn đọc vẫn không phải sao riêng của bài đọc. Nguồn: [ReadingPage.tsx](frontend/src/pages/ReadingPage.tsx), [ReadingPersistence.java](backend/src/main/java/com/example/backend/service/ReadingPersistence.java), [ReadingGameService.java](backend/src/main/java/com/example/backend/service/ReadingGameService.java).

### 7.3. Giới hạn còn lại

1. **Kết quả phụ thuộc ASR.** Máy có thể nghe nhầm; khoảng cách văn bản không xác định chắc chắn lỗi phát âm của bé. Cần dữ liệu có lời chép thật và người nghe kiểm tra để đánh giá nhận dạng. Nguồn: [ReadingComparisonService.java](backend/src/main/java/com/example/backend/service/ReadingComparisonService.java), [hướng dẫn WER](ai-server/tools/READING_ASR_EVALUATION.md).
2. **Cần nghe duyệt mẫu.** Thời lượng, checksum và metadata không thay thế đánh giá bằng tai; danh sách file mới có trang nghe để con người kiểm tra. Nguồn: [review](frontend/public/learning-voice/reading-review.html), [SOURCES](frontend/public/learning-voice/SOURCES.md).
3. **Chưa xác minh thiết bị thật.** E2E dùng Chrome với micro ảo; test giải mã đã kiểm WebM/Opus và MP4/AAC, nhưng chưa chạy Safari/iPhone/Android hoặc micro vật lý thật. Nguồn: [reading.spec.ts](frontend/e2e/reading.spec.ts), [test_speech_api.py](ai-server/tests/test_speech_api.py).
4. **Chưa có hàng đợi phân tán.** Mỗi process speech chỉ suy luận một lượt; backend theo dõi PENDING trong RAM của process, còn bản đã lưu nằm trong database. Hủy chờ dừng trình duyệt đợi/retry, không bảo đảm dừng phép tính trên server; không tuyên bố hỗ trợ hàng đợi nhiều máy chủ. Nguồn: [loader.py](ai-server/app/speech/loader.py), [ReadingService.java](backend/src/main/java/com/example/backend/service/ReadingService.java), [readingSubmission.ts](frontend/src/api/readingSubmission.ts).
5. **Khôi phục sau reload cần cùng file và metadata còn tồn tại.** sessionStorage giữ mã/hash, không giữ audio; người dùng cần chọn lại file nếu tải lại trang. Xóa dữ liệu phiên hoặc dùng tab mới không có bảo đảm tự nhận đó là cùng lượt; server chống trùng theo UUID, không gộp mọi bản thu giống nhau trên toàn hệ thống. Nguồn: [readingSubmission.ts](frontend/src/api/readingSubmission.ts), [ReadingPersistence.java](backend/src/main/java/com/example/backend/service/ReadingPersistence.java).
6. **Thời gian học và hoàn thành chưa đo năng lực đọc.** Heartbeat vẫn là ước lượng hoạt động; “đã luyện/hoàn thành” vẫn dựa vào sự tham gia theo quy tắc cũ. Chỉ đề xuất đánh giá lại cách diễn giải sau khi có dữ liệu giáo dục; không đổi công thức trong lượt này. Nguồn: [ReadingActivityService.java](backend/src/main/java/com/example/backend/service/ReadingActivityService.java), [ReadingPersistence.java](backend/src/main/java/com/example/backend/service/ReadingPersistence.java).

## 8. Phần để thuyết trình

### 8.1. Bài nói khoảng 2–3 phút

Thưa thầy cô, em xin trình bày chức năng luyện đọc của web NétXinh. Chức năng này giúp bé nhìn nội dung, nghe mẫu, tự đọc rồi xem lời mà hệ thống nhận ra. Phụ huynh có thể xem lại lịch sử để cùng con luyện thêm. Điểm em muốn làm rõ là hệ thống đang đối chiếu nội dung lời đọc, chưa chấm độ chuẩn phát âm.  
Nguồn: [ReadingPage.tsx](frontend/src/pages/ReadingPage.tsx), [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx).

Khi mở một bài, bé xem chữ hoặc hình minh họa và bấm nghe mẫu. Sau đó bé bấm micro, đọc, dừng rồi nghe lại bản ghi. Chỉ khi bấm gửi, âm thanh mới được chuyển đi nhận dạng. Nếu không dùng được micro, người dùng có thể chọn file có sẵn. Với bài chữ cái, tên chữ và từ ví dụ được tách riêng để bé biết cần đọc gì.  
Nguồn: [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx).

Về xử lý, giao diện gửi âm thanh cùng mã bài và mã lượt tới backend. Backend lấy đáp án từ học liệu của server, rồi chuyển riêng file tới FastAPI. PhoWhisper chạy bằng checkpoint local để biến giọng nói thành văn bản. Model không nhận câu đáp án. Sau đó backend mới so sánh văn bản, lưu bài và tiến độ rồi trả kết quả cho giao diện.  
Nguồn: [ReadingService.java](backend/src/main/java/com/example/backend/service/ReadingService.java), [SpeechService.java](backend/src/main/java/com/example/backend/service/SpeechService.java), [loader.py](ai-server/app/speech/loader.py).

Phần đối chiếu giữ dấu tiếng Việt, bỏ khác biệt hoa thường và dấu câu. Hệ thống tìm các đơn vị khớp, thiếu, thừa hoặc bị thay thế. Ví dụ minh họa, đáp án là “bé yêu ba mẹ” nhưng máy nghe “bé yêu mẹ” thì thiếu “ba”, mức khớp mới theo từng phần là 72,72 phần trăm và bài chưa được đánh dấu khớp hoàn toàn. Con số này nói về văn bản nhận dạng, nên em không gọi đó là điểm phát âm.  
Nguồn: [catalog.json](backend/src/main/resources/reading/catalog.json), [ReadingComparisonService.java](backend/src/main/java/com/example/backend/service/ReadingComparisonService.java).

Khi khảo sát, em đếm được 109 nội dung, gồm 29 chữ cái, 77 từ hoặc cụm từ và 3 câu. Phần nghe mẫu kết hợp bản thu người thật với giọng tổng hợp tạo sẵn; nhận dạng giọng nói và tạo giọng mẫu là hai việc khác nhau. Dự án có một bản thu thử “mèo”, nhưng chưa có dataset huấn luyện ASR hoặc bộ đánh giá giọng trẻ để xác nhận chất lượng rộng hơn. Vì vậy, hướng tiếp theo là nghe duyệt mẫu, đánh giá nhận dạng trên dữ liệu độc lập và kiểm thử thiết bị thật.  
Nguồn: [catalog.json](backend/src/main/resources/reading/catalog.json), script mục 6, [readingAudio.ts](frontend/src/audio/readingAudio.ts), [README fixture](ai-server/tests/fixtures/README.md).

### 8.2. Tám câu hỏi giảng viên có thể hỏi

**1. Em có tự huấn luyện model này không?**

Trong repository, em chỉ xác nhận được bộ PhoWhisper local được nạp để nhận dạng. Tài liệu yêu cầu nói đây là model đã tinh chỉnh, nhưng không có dataset và nhật ký đủ để kiểm chứng quá trình đó. Vì vậy em không khẳng định web tự huấn luyện model từ đầu.  
Nguồn: [loader.py](ai-server/app/speech/loader.py), [prompt](project-memory/prompts/COMPLETE_VIETNAMESE_READING_SYSTEM.md), [PROJECT_CONTEXT.md](project-memory/PROJECT_CONTEXT.md).

**2. Hệ thống có biết trẻ phát âm đúng hay sai không?**

Hiện tại hệ thống biết văn bản nhận dạng có khớp đáp án hay không. Nó chưa phân tích độ chuẩn từng âm hoặc thanh điệu; lỗi nhận dạng của model cũng có thể tạo ra kết quả chưa khớp. Vì vậy kết quả cần được phụ huynh xem cùng ngữ cảnh.  
Nguồn: [ReadingComparisonService.java](backend/src/main/java/com/example/backend/service/ReadingComparisonService.java), [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx).

**3. Điểm khớp được tính thế nào, bao nhiêu là đạt?**

Code căn chỉnh các tiếng rồi so âm đầu, vần và thanh trong lời máy nghe được với một đáp án được chấp nhận. Mức khớp bằng số phần khớp chia tổng phần, kể cả tiếng bị thiếu hoặc thừa. Chỉ khi đủ mọi phần mới hiện Đọc đúng và 100%; ngôi sao ở kết quả chỉ để động viên.  
Nguồn: [ReadingComparisonService.java](backend/src/main/java/com/example/backend/service/ReadingComparisonService.java).

**4. Có bỏ dấu tiếng Việt khi so sánh không?**

Không, dấu tiếng Việt vẫn được giữ sau chuẩn hóa NFC. Code chỉ bỏ khác biệt hoa thường, dấu câu và khoảng trắng dư. Do đó “mèo” khác “meo”, nhưng khác biệt này vẫn là khác biệt văn bản, chưa chứng minh nguyên nhân là lỗi thanh điệu của bé.  
Nguồn: [ReadingComparisonService.java](backend/src/main/java/com/example/backend/service/ReadingComparisonService.java), [VietnameseText.java](backend/src/main/java/com/example/backend/util/VietnameseText.java).

**5. Giọng đọc mẫu có phải chính PhoWhisper tạo ra không?**

Không, PhoWhisper trong dự án dùng để nhận dạng đầu vào. Nghe mẫu lấy từ bản thu người thật hoặc file TTS tạo trước bằng Edge; nếu thiếu file thì thử giọng tiếng Việt của trình duyệt. Hai phần có đầu vào và mục đích khác nhau.  
Nguồn: [loader.py](ai-server/app/speech/loader.py), [readingAudio.ts](frontend/src/audio/readingAudio.ts), [generate_learning_voice.py](ai-server/tools/generate_learning_voice.py).

**6. Dataset của chức năng này gồm những gì?**

Em tách thành dữ liệu model, học liệu bài đọc và dữ liệu người dùng phát sinh. Repository không có dataset huấn luyện ASR; chỉ có một WAV thử tích hợp, catalog cùng các file nghe mẫu và các bảng lưu lượt đọc. Không thể lấy số bài trong catalog làm số mẫu huấn luyện.  
Nguồn: [README fixture](ai-server/tests/fixtures/README.md), [catalog.json](backend/src/main/resources/reading/catalog.json), [loader.py](ai-server/app/speech/loader.py), [V8](backend/src/main/resources/db/migration/V8__Vietnamese_reading_and_games.sql).

**7. Bấm gửi lại có tạo hai bài không?**

Cùng mã lượt và cùng dữ liệu thì backend trả bài đã lưu; dùng lại mã với dữ liệu khác sẽ bị từ chối. Giao diện giữ mã/hash trong sessionStorage theo bài hoặc phiên/câu trò đọc; chọn lại cùng file sau reload có thể phục hồi khi metadata còn. Cơ chế này không có nghĩa mọi lần chọn lại file sau tải lại trang đều tự được gộp.  
Nguồn: [ReadingPractice.tsx](frontend/src/components/ReadingPractice.tsx), [ReadingService.java](backend/src/main/java/com/example/backend/service/ReadingService.java), [ReadingPersistence.java](backend/src/main/java/com/example/backend/service/ReadingPersistence.java).

**8. Em có bằng chứng chức năng chạy được tới đâu?**

Tài liệu nghiệm thu trước ghi nhận luồng nhận dạng và lưu thật bằng bản thu “mèo”, kèm kiểm thử trình duyệt. Trong lượt cập nhật mức khớp này em đã chạy dịch vụ QA riêng, 27 test Java và 30 E2E đọc đều đạt; build, lint và đóng gói backend cũng đạt. Em đã gửi lại thật ở web hiện tại, xem mức66,66% và kiểm tra bản đã lưu. Em chưa có bằng chứng benchmark giọng trẻ hoặc kiểm thử micro và điện thoại thật.  
Nguồn: [READING_ACCEPTANCE.md](project-memory/READING_ACCEPTANCE.md), [README fixture](ai-server/tests/fixtures/README.md), script mục 6.

### 8.3. Năm ý quan trọng nhất cần nhớ

1. **Nhận dạng giọng nói và chấm phát âm là hai việc khác nhau; hiện chỉ có nhận dạng và đối chiếu nội dung.** Nguồn: [ReadingComparisonService.java](backend/src/main/java/com/example/backend/service/ReadingComparisonService.java).
2. **Đáp án lấy trên server, không đưa vào model để ép kết quả.** Nguồn: [ReadingService.java](backend/src/main/java/com/example/backend/service/ReadingService.java), [SpeechService.java](backend/src/main/java/com/example/backend/service/SpeechService.java).
3. **Giữ dấu tiếng Việt; khớp hoàn toàn cần khoảng cách sửa bằng 0.** Nguồn: [ReadingComparisonService.java](backend/src/main/java/com/example/backend/service/ReadingComparisonService.java).
4. **Có 109 nội dung nhưng không có dataset huấn luyện ASR trong dự án; WAV “mèo” chỉ là mẫu thử tích hợp.** Nguồn: [catalog.json](backend/src/main/resources/reading/catalog.json), [README fixture](ai-server/tests/fixtures/README.md), script mục 6.
5. **Thành công mới lưu; cùng mã và dữ liệu gửi lại không tăng thêm lượt đã lưu.** Nguồn: [ReadingService.java](backend/src/main/java/com/example/backend/service/ReadingService.java), [ReadingPersistence.java](backend/src/main/java/com/example/backend/service/ReadingPersistence.java).

## Những điểm chưa xác minh được

- Chưa kiểm tra micro vật lý, Safari/WebKit, điện thoại Android/iPhone hoặc giọng đọc trẻ thật; xem checklist trong [KET_QUA_CAI_TIEN_LUYEN_DOC.md](KET_QUA_CAI_TIEN_LUYEN_DOC.md).
- Chưa nghe duyệt chuyên môn các file TTS mới; metadata complete chỉ nói việc tạo file đã hoàn tất. Nguồn: [reading-review.json](frontend/public/learning-voice/reading-review.json).
- Chưa có tập train/val/test của ASR để xác minh nguồn tinh chỉnh hoặc đo chất lượng trên giọng trẻ. Công cụ WER đã có nhưng không đưa ra số độ chính xác khi chưa có dữ liệu. Nguồn: [hướng dẫn](ai-server/tools/READING_ASR_EVALUATION.md).
- Chưa đo tải nhiều người/GPU hoặc hàng đợi nhiều instance; PENDING trong RAM hiện chỉ có phạm vi process backend. Nguồn: [ReadingService.java](backend/src/main/java/com/example/backend/service/ReadingService.java), [loader.py](ai-server/app/speech/loader.py).
- Database được dùng cho kiểm thử là schema QA riêng trên MySQL thật; không dùng kết quả QA làm số lượng bài hay dữ liệu của database ứng dụng. Nguồn: [kết quả](KET_QUA_CAI_TIEN_LUYEN_DOC.md).
