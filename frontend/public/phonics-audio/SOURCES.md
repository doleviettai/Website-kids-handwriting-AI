# Âm thanh đánh vần tiếng Việt

TTS tổng hợp qua edge-tts 7.4.2: vi-VN-HoaiMyNeural. Cấu hình tạo mới: pitch +0Hz. Một số âm tái sử dụng nguồn đã xác minh, thông số thực tế nằm trong từng segment. Không gán CC0 cho đầu ra provider. Thư viện: https://github.com/rany2/edge-tts . Chỉ gửi học liệu công khai, không gửi bản ghi hoặc hồ sơ trẻ.

Cấu hình NETXINH_TTS_VOICE / NETXINH_TTS_PITCH / NETXINH_TTS_WORD_RATE / NETXINH_TTS_SOUND_RATE; không cần API key. Cache khóa theo văn bản NFC đầy đủ dấu, giọng, tốc độ, pitch và phiên bản DSP. Không bỏ dấu tiếng hoàn chỉnh.

Chỉ nhận stream hoàn tất và WordBoundary bao phủ đủ văn bản. Giữ nguyên file đầu vào/hash và timing để nghe trước/sau; nguồn tái sử dụng được ghi rõ trong audit. RMS frame 5 ms nhận biết im lặng thay vì lấy đỉnh nhiễu codec làm lời nói. Giữ trọn khoảng thời gian từ cuối do provider báo; đệm ngắn 30 ms đầu/80 ms cuối, chuẩn hóa peak giới hạn 0,78; không time stretch hoặc cắt theo thời lượng phỏng đoán. Bản phát dùng WAV PCM 16-bit mono 24 kHz để tránh nén MP3 lần hai và độ đệm codec khác nhau giữa trình duyệt. File MP3 đầu vào được giữ nguyên riêng; kiểm tra lại clipping/hash.

Manifest v2 ghi từng bước và thứ tự theo dữ liệu đã biên soạn. Trình duyệt nạp đủ file trước khi phát, chuyển bước bằng ended; timer chỉ dành cho khoảng nghỉ và timeout tải, không giới hạn lời nói. Khoảng nghỉ mục tiêu 200 ms có bù đệm sẵn của hai file. File clip ghép chỉ dành cho nghe duyệt/xuất mẫu; bài học phát từng file riêng. Preview gồm năm từ bắt buộc và kiểm tra sáu thanh.

Metadata đúng văn bản và kiểm tra kỹ thuật không thay thế nghe/thẩm định tiếng Việt trên loa và thiết bị thật.
