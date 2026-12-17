# TTS và chuẩn đánh vần NétXinh — 17/12/2026

**Trạng thái:** đã triển khai và kiểm tra kỹ thuật. Chưa nghiệm thu ngữ âm bằng tai chuyên môn hoặc loa/điện thoại thật. Không dùng thời lượng file, metadata có dấu hay transcript ASR để tuyên bố giọng đọc đã đạt chuẩn.

## Hành vi hiện tại

Trang /hoc-nang-cao/am-va-van giữ giao diện NétXinh, mỗi thẻ có **Nghe từ mẫu / Nghe đánh vần / Nghe chậm / Phát lại toàn bộ**. Chuỗi có tiếng nền và tên thanh theo yêu cầu mới:

| Từ | Chuỗi | Bản từ PCM | Bản chuỗi để nghe duyệt | Đầu vào DSP |
| --- | --- | --- | --- | --- |
| ba | bờ → a → ba | [Nghe từ](../frontend/public/phonics-audio/segment-0da0e72c92948c09392cb3e2.wav) | [Nghe chuỗi](../frontend/public/phonics-audio/clip-7250df62683e7378545a3199.wav) | [Nguồn trước xử lý](../frontend/public/phonics-audio/source-804e2b6a183e5301f02886f0.mp3) |
| mẹ | mờ → e → me → nặng → mẹ | [Nghe từ](../frontend/public/phonics-audio/segment-0e6fd220170eb3f55c84e00e.wav) | [Nghe chuỗi](../frontend/public/phonics-audio/clip-a5ef024b3da2127df5c95997.wav) | [Nguồn trước xử lý](../frontend/public/phonics-audio/source-a1dc1568d3bfdd34884b0102.mp3) |
| bé | bờ → e → be → sắc → bé | [Nghe từ](../frontend/public/phonics-audio/segment-2d3cf54c3900f607758c1f15.wav) | [Nghe chuỗi](../frontend/public/phonics-audio/clip-c8584c7785fd18a2d96664ea.wav) | [Nguồn trước xử lý](../frontend/public/phonics-audio/source-72f398ea01649e0d667d4722.mp3) |
| nhà | nhờ → a → nha → huyền → nhà | [Nghe từ](../frontend/public/phonics-audio/segment-71ffdfe5305242692f2b333c.wav) | [Nghe chuỗi](../frontend/public/phonics-audio/clip-1abb0ae7a2717c0bb5ee7ea8.wav) | [Nguồn trước xử lý](../frontend/public/phonics-audio/source-78b733ff249a6cb5f468d85e.mp3) |
| cá | cờ → a → ca → sắc → cá | [Nghe từ](../frontend/public/phonics-audio/segment-6e18261907a6ffff6308de94.wav) | [Nghe chuỗi](../frontend/public/phonics-audio/clip-808cb9b7cdea0f93b8c865dd.wav) | [Nguồn trước xử lý](../frontend/public/phonics-audio/source-0d0976c9e17f1c2a3cbacb34.mp3) |

[Trang nghe thử, waveform, tiếng nền và sáu thanh](../frontend/public/phonics-audio/preview.html). Khi Vite đang chạy, mở /phonics-audio/preview.html. Đây là artifact nghe duyệt; bài học vẫn ở trang hiện có. Player trong artifact tự dừng player khác khi phát.

Có đủ **18 từ / 36 mục normal+spelling**, **55 đoạn âm dùng chung**, sáu mẫu ma / mà / má / mả / mã / mạ. Nghe chậm và phát lại dùng cùng nguồn, không nhân bản audio.

## Khảo sát và nguyên nhân có bằng chứng

- Trước sửa, thẻ chỉ gọi sound.speak(item.text), chưa phát chuỗi âm đầu–vần–tiếng nền–thanh–tiếng hoàn chỉnh. Nguồn gồm 8 bản thu CC0 ở reading-samples, TTS Hoài My trong learning-voice, rồi giọng vi-VN của trình duyệt khi thiếu file. Không có API TTS runtime trong Spring/FastAPI.
- Bản thu cũ “ba” dài 0,968 s, còn tín hiệu sát cuối (khoảng 0,964 s). Đây là dấu hiệu cần nghe/đối chiếu nguồn, chưa đủ để kết luận âm đã bị cắt.
- Nguồn TTS có đệm và nhiễu codec nhỏ sau lời nói. Ví dụ file “ba” 1,85 s có nhiều khung sau lời nói chỉ khoảng 0,00007 RMS; dò đỉnh biên độ hoặc giữ toàn bộ đệm khiến phần này bị tính là lời nói. Cộng thêm khoảng nghỉ sau file sẽ tạo khoảng cách dài. Thêm im lặng không sửa thanh điệu.
- Text gửi TTS dùng NFC, giữ nguyên dấu; me và mẹ là hai văn bản/khóa cache riêng. Không tìm thấy timer cố định dùng để kết thúc lời nói trên thẻ cũ.
- Ở bước chẩn đoán, PhoWhisper local trả MỀ cho cả nguồn TTS “mẹ” và bản MP3 sau xử lý; “bé” cùng trả ĐE trước/sau. Đây **không phải** kết luận nguồn đọc sai hoặc đạt chuẩn: nhận dạng từ đơn có giới hạn. Kết quả không chứng minh frontend làm mất thanh. Bản phát cuối dùng PCM và được kiểm tra giữ waveform; vẫn cần nghe duyệt me/mẹ, be/bé và các thanh.
- Tải file lỗi sau khi phát, tải treo và hủy yêu cầu đang chờ cần xử lý thống nhất. Controller hiện có fallback, timeout khi thiếu dữ liệu và generation/owner để ngăn âm cũ phát muộn.
- Đo Chrome ban đầu còn thêm độ trễ khởi động giữa các đoạn. Đã nạp sẵn byte và bộ giải mã, dùng PCM để tránh nén MP3 lần hai/đệm codec, bù độ trễ khởi động quan sát được khi tính khoảng nghỉ. Không rút thời gian của lời nói.

## Kiến trúc và công nghệ

Giữ **Microsoft Edge TTS qua edge-tts 7.4.2**, giọng vi-VN-HoaiMyNeural, dùng venv/dependencies hiện có. Năm tiếng bắt buộc tạo với pitch gốc; một số âm đang hoạt động tốt được tái sử dụng, thông số thực tế nằm trong từng segment. Không thay provider, tải model mới hoặc train Whisper.

Python tạo học liệu công khai trước khi dùng. Spring trả catalog/chuỗi, Vite phục vụ file local. Runtime không gọi Edge mỗi lần bấm. ASR MediaRecorder → Spring → FastAPI/PhoWhisper giữ nguyên.

Manifest v2 lưu từng file thật, nguồn, SHA-256, giọng, thời lượng, waveform metrics và thứ tự. Chỉ nhận stream hoàn tất và WordBoundary đủ văn bản có dấu. Frame RMS 5 ms nhận biết im lặng; giữ trọn khoảng từ cuối do provider báo, đệm ngắn 30/80 ms, không time stretch hay cắt theo thời lượng đoán. Bản phát là **WAV PCM 16-bit mono 24 kHz**. File đầu vào giữ để nghe trước/sau; audit nêu rõ khi tái sử dụng nguồn đã qua xử lý ở phiên trước.

Engine chỉ chuyển bước khi ended. Timer chỉ thêm nghỉ sau ended hoặc báo lỗi tải thiếu dữ liệu. Mục tiêu 200 ms có bù đệm nguồn và độ trễ khởi động quan sát được. Chrome đo năm chuỗi cuối cho **172–248 ms**: ước lượng theo event browser và khoảng lặng waveform, không phải đo loa bằng microphone. Tô sáng theo bước đang phát; pause/resume giữ khoảng nghỉ còn lại.

Cache manifest, byte/object URL và nguồn theo text NFC/giọng/tốc độ/pitch/profile. Khóa có dấu không gộp me/mẹ. Các file trung gian không còn tham chiếu đã dọn. Toàn bộ đường dẫn/audio trong manifest là thật.

## Dữ liệu và trường hợp đặc biệt

PhonicsExample giữ onset/rhyme/parts, thêm initialName, rhymeName, baseSyllable, tone, completeWord, spellingSequence. Tiếng nền được biên soạn rõ, không lấy tiếng hoàn chỉnh rồi bỏ mọi dấu bằng thuật toán.

Vần kết thúc bằng t không có tiếng thanh ngang tương ứng: baseSyllable=null cho “vịt/bút”, không tổng hợp vit/but như từ hợp lệ. Chuỗi riêng: vờ → ít → nặng → vịt và bờ → út → sắc → bút. “ong” không có âm đầu. Những chuỗi ngoài năm mẫu bắt buộc vẫn cần người chuyên môn duyệt cách dạy.

Hoạt động BLEND dùng cùng engine. Frontend tương thích catalog cũ để trang không lỗi khi backend chưa restart; restart backend vẫn cần để API/hoạt động dùng catalog mới đầy đủ.

## Kiểm tra đã chạy

| Kiểm tra | Kết quả/phạm vi |
| --- | --- |
| Frontend npm run build, npm run lint | Đạt với bản PCM cuối |
| Python test_phonics_audio.py | **7/7**: nhiễu codec, giữ đuôi từ/provider interval, khoảng nghỉ, guard ngắn, cache NFC có dấu, PCM waveform, đầu vào lỗi |
| generate_phonics_audio.py --verify-only | Đủ 18 từ, 36 mục, sáu thanh; hash/nguồn/thứ tự hợp lệ, không clipping ở bản phát |
| Java PhonicsCatalogTests + bootJar | **3/3**, không Spring context/database |
| Chrome phonics-audio.spec.ts | **11/11 trong các lượt xác minh**: 1 bài đo năm chuỗi, 9 bài điều khiển/lỗi/giao diện và 1 bài hồi quy stalled khi còn bộ đệm; âm thật, API fixtures cô lập khỏi tài khoản/DB |
| ASR fixture có sẵn | HTTP200/MÈO, model local vẫn hoạt động; không lưu attempt/progress |
| Viewport | 1440/768/390/360 px không tràn; nút ≥44 px; đã xem ảnh Chrome |

E2E kiểm tra thứ tự/ended từng bước, tất cả 18 từ, cache, phát lại, pause/resume, đổi/gỡ thẻ, hủy pending, file lỗi, manifest/preload timeout, fallback lifecycle và catalog cũ. Fallback lifecycle dùng test double sự kiện vì Chrome QA không có voice vi-VN; không coi đó là kiểm thử giọng Việt thật trên thiết bị.

Chưa chạy lại toàn bộ Java/AI/E2E; chưa micro vật lý, Safari/iPhone/Android thật hoặc nghiệm thu ngữ âm bằng người chuyên môn. Không đổi code ASR, checkpoint, migration, database hay dữ liệu người dùng. Không commit/push.

## File thay đổi và lý do

- backend: dto/ExtendedLearningDtos.java, service/VietnameseQuestionFactory.java, resources/reading/phonics.json — dữ liệu tiếng nền/thanh/chuỗi và dùng cho BLEND.
- frontend/src/audio/readingAudio.ts, audio/phonics.ts, hooks/useReadingAudio.ts — engine dùng chung, cache, giải mã trước, ended/pause/replay/cancel/fallback và một nguồn phát.
- frontend/src/components/learning/PhonicsCard.tsx, LearningSession.tsx, pages/AdvancedLearningPage.tsx, pages/PhonicsAudio.css — bốn nút, trạng thái/tô sáng, tích hợp trang/trò cũ và responsive.
- ai-server/tools/generate_phonics_audio.py, tools/phonics_audio.py — tạo/cache/audit TTS và xuất PCM/preview.
- frontend/public/phonics-audio — audio thật, nguồn, manifest/cache, SOURCES.md, preview.html, quality-report.json.
- ai-server/tests/test_phonics_audio.py, backend/src/test/java/com/example/backend/PhonicsCatalogTests.java, frontend/e2e/phonics-audio.spec.ts — kiểm thử.
- project-memory/STATUS.md, PROJECT_CONTEXT.md, tài liệu này — bàn giao và giới hạn xác minh.

## Thêm từ và tạo lại audio

1. Bảo đảm từ có ID trong backend/src/main/resources/reading/catalog.json.
2. Thêm bản ghi vào reading/phonics.json. Biên soạn âm đầu/vần/tiếng nền/thanh/tiếng hoàn chỉnh và spellingSequence đúng cấu trúc. Chuỗi kết thúc bằng đúng sampleText, giữ dấu NFC. Không sao chép máy móc quy tắc “ba” cho âm tiết đặc biệt.
3. Từ ai-server, chạy:

~~~powershell
.\.venv\Scripts\python.exe tools/generate_phonics_audio.py --tone-checks
.\.venv\Scripts\python.exe tools/generate_phonics_audio.py --verify-only
~~~

Có thể dùng --item word-me để tạo một từ. Script giữ cache/nguồn đã xác minh; lỗi provider không tạo file giả, ghi failedItems và trả mã lỗi để tiếp tục bằng cùng lệnh. Mỗi lần đổi tham số cần kiểm tra thông số thực tế và nghe lại nguồn/bản PCM.

Biến môi trường: NETXINH_TTS_VOICE, NETXINH_TTS_PITCH, NETXINH_TTS_WORD_RATE, NETXINH_TTS_SOUND_RATE. Không cần API key. Tạo mới cần mạng/provider; file đã tạo vẫn phục vụ local khi provider lỗi. Restart backend khi thay catalog, tải lại trang để nạp manifest, build frontend lại khi đóng gói.

Trước dùng như học liệu chuẩn, cần nghe duyệt trên thiết bị đích, nhất là “mẹ” không thành “me”, be/bé và hỏi/ngã. Nếu nguồn giọng không đạt, cần chọn giọng/cấu hình khác hoặc bản thu đã được duyệt; không bù bằng kéo dài file hoặc suy ra điểm chuẩn phát âm từ ASR.
