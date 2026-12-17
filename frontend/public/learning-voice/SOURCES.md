# Giọng đọc mẫu NetXinh

Các file này là **TTS tổng hợp thực**, không phải bản thu người thật hoặc CC0.
Provider: Microsoft Edge online TTS qua edge-tts; giọng nữ vi-VN-HoaiMyNeural, pitch +4Hz, tốc độ nguồn +0%.
Nguồn thư viện và cách dùng: https://github.com/rany2/edge-tts . Không tự gán giấy phép CC0 cho đầu ra provider.
Chỉ gửi câu học liệu công khai; không gửi âm thanh, token hoặc hồ sơ trẻ. Playback mặc định 0,88x giữ cao độ.
Chỉ lưu khi stream kết thúc đầy đủ, metadata từ bao phủ toàn bộ câu, và mọi frame được giải mã; thêm 0,25s đầu/0,45s cuối, không cắt nguồn.
Manifest ghi đúng văn bản, giọng, thời lượng/hash, từ provider và phần còn thiếu. Đây chưa phải bộ phát âm được chuyên gia thẩm định.


## Bổ sung học liệu luyện đọc — 17/12/2026

Đã thêm 85 MP3 giọng tổng hợp, tổng 218,692 giây, chỉ cho văn bản đọc còn thiếu. Mức phủ mọi nguồn đạt 125/125; không đồng nghĩa đã duyệt phát âm. Danh sách mới: [reading-review.json](reading-review.json); nghe duyệt: [reading-review.html](reading-review.html). Mẫu nấm có requestedText="nấm", providerText="nấm." (dấu chấm kết câu) để ghi đúng yêu cầu thực gửi Edge; giữ nguyên từ và dấu tiếng Việt. Các mẫu mới chưa được con người nghiệm thu ngữ âm; không gán CC0 cho đầu ra TTS.
