# Bản thu công khai dùng kiểm thử nhận dạng

`reading-speech.wav` là bản thu giọng người thật nói **“mèo”** bằng tiếng Việt,
không phải giọng TTS, không phải âm thanh hoặc transcript AI giả.

- Người đọc: Jessica Nguyen; người thu: Pamputt (Lingua Libre).
- Nguồn gốc: [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:LL-Q9199_(vie)-Jessica_Nguyen_(Pamputt)-m%C3%A8o.wav).
- Giấy phép: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
- Chuyển đổi: mono, 16.000 Hz, PCM 16 bit; giữ nội dung tiếng nói gốc.
- Thời lượng: khoảng 1,0533 giây; file 33.750 byte.
- Lời chép tham chiếu: `mèo`, lấy từ tên/nội dung bản thu của nguồn, không suy ra từ kết quả model.
- SHA-256, URL tải và chi tiết lưu trong `reading-speech.json`.

Đây là **smoke test tích hợp**, không phải benchmark chất lượng giọng trẻ và không
chứng minh model đánh giá phát âm. Trước khi dùng số liệu chính xác cần tập kiểm thử
độc lập đủ mẫu và ghi đúng checkpoint/split/decoder.

Từ `ai-server/`, dùng file cụ thể để không nhầm với test được bỏ qua vì thiếu audio:

```powershell
$env:SPEECH_TEST_AUDIO = (Resolve-Path 'tests/fixtures/reading-speech.wav').Path
.\.venv\Scripts\python.exe -X utf8 -B -m unittest discover -s tests -p test_speech_api.py -v
```

Không có audio riêng tư hoặc giọng trẻ trong fixture này. Nếu WAV bị Git ignore,
dùng `fetch_reading_speech.py` để tải lại đúng bản thu công khai và kiểm tra checksum.
