# Đánh giá nhận dạng luyện đọc

Công cụ evaluate_reading_asr.py đọc audio thật và lời chép tham chiếu do con người chuẩn bị. Chưa có tập giọng trẻ nên chưa công bố độ chính xác. Các ví dụ trong test chỉ xác minh thuật toán.

Chuẩn bị một thư mục riêng ngoài Git, chỉ dùng dữ liệu được phép sử dụng. Mỗi audio là một bài đọc 0,25–30 giây, tối đa 10 MiB; hỗ trợ WAV/FLAC/WebM/Ogg/MP3/M4A/MP4 chỉ audio. Viết references.jsonl bằng UTF-8, mỗi dòng gồm đường dẫn tương đối tới file và lời chép **thực sự được nói**, không lấy đáp án bài tập thay cho lời chép:

~~~json
{"audio":"nguoi-01/bai-01.wav","text":"Lời chép đã nghe và kiểm tra"}
~~~

Mỗi file chỉ xuất hiện một lần. Người nói và câu đã dùng khi huấn luyện không đưa vào tập kiểm tra độc lập; ghi lại nguồn, nhóm tuổi/giọng vùng miền/thiết bị, cách chia tập và checkpoint bằng metadata riêng, không đưa danh tính trẻ vào repo. Nhờ người nghe đối chiếu lời chép trước khi đo. TTS không thay cho dữ liệu giọng trẻ.

Từ ai-server, khi FastAPI có model local thật:
~~~powershell
.\.venv\Scripts\python.exe -X utf8 -B tools/evaluate_reading_asr.py D:\DuLieuRieng\Doc --endpoint http://127.0.0.1:18000/speech/transcribe --output D:\DuLieuRieng\ket-qua-doc.json
~~~

Gửi lần lượt từng file; không retry vô hạn hoặc tạo transcript khi API lỗi. Nếu có file lỗi hoặc trộn hash checkpoint, công cụ trả mã thoát 2 và không báo điểm toàn bộ tập. Xem failures để xử lý rồi chạy lại. File kết quả chứa lời chép và transcript, cần giữ ngoài Git như dữ liệu gốc.

Có thể tính lại từ transcript **đã nhận dạng thật** bằng --predictions D:\DuLieuRieng\predictions.jsonl; mỗi dòng gồm audio, transcript và modelSha256 nếu có. Chế độ này không gọi AI, vì vậy chất lượng đầu vào phụ thuộc nguồn transcript; không dùng số tự tạo để báo accuracy.

WER = tổng khoảng cách sửa / tổng đơn vị cách trắng của lời chép tham chiếu. Một thao tác thêm/xóa/thay có giá 1; WER có thể lớn hơn 1 nếu có nhiều từ thừa. Không dùng công thức accuracy của chức năng đối chiếu bài để tính WER.

Tỉ lệ câu khớp = số cặp lời chép/transcript giống nhau sau chuẩn hóa / số mẫu. Chuẩn hóa NFC, chữ thường, dấu câu và khoảng trắng; giữ dấu tiếng Việt. Đơn vị cách trắng có thể là một tiếng trong từ nhiều tiếng, chưa phải bộ tách từ ngôn ngữ học. Hai chỉ số đo nhận dạng văn bản, không đo phát âm.

Chạy kiểm tra thuật toán:
~~~powershell
.\.venv\Scripts\python.exe -X utf8 -B -m unittest discover -s tests -p test_reading_asr_evaluation.py -v
~~~
