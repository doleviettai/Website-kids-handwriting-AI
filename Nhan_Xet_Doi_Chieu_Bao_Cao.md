# Đối chiếu báo cáo với repo HandWriting

Ngày đối chiếu: 05/12/2026. Tệp gốc: `Bao_Cao_Do_An_Chuyen_Nganh_2.docx` (65 trang khi xuất bằng Word). File gốc được giữ nguyên. Bản viết lại: `Bao_Cao_DACN2_Huan_Luyen_Model_Da_Doi_Chieu.docx`.

## 1. Kết luận về phạm vi

Tài liệu ban đầu mô tả toàn bộ sản phẩm NétXinh ở đường dẫn `D:\DACN2\Website-kids-handwriting-AI`. Đường dẫn này không tồn tại trong môi trường được kiểm tra; repo hiện tại là `D:\Coding\Python\HandWriting` và không có frontend React, backend Spring Boot hoặc dịch vụ FastAPI được nêu trong tài liệu. Điều này **không chứng minh các chức năng đó chưa được làm ở nơi khác**, nhưng không thể coi là kết quả đã kiểm chứng của repo huấn luyện này.

Bản viết lại giữ tên đề tài, đơn vị, sinh viên và GVHD, có phụ đề xác định phạm vi **phân hệ huấn luyện và nhận dạng**. Phần hệ thống web/chấm điểm sư phạm chỉ được nêu là hướng tích hợp cần chứng cứ riêng. Nếu cần báo cáo toàn bộ NétXinh, cần đối chiếu thêm repo ứng dụng, cấu hình phiên bản, migration và kết quả kiểm thử thật của repo đó.

## 2. Những nội dung đúng hoặc có cơ sở

- Phân thành ba nhiệm vụ chữ đơn, chữ ghép, từ là phù hợp với project.
- Chữ đơn stable có đầu vào 128 × 7, lớp ShapeSummary và ba đầu ra base/modifier/tone.
- Chữ ghép mới dùng ảnh 64 × 192 × 1 và vector hình học, có 148 lớp.
- Seq có mask, CTC và `word_best.keras`; tổng đầu ra 212 gồm blank.
- Gợi ý ngôn ngữ được giữ riêng; đáp án bài mẫu không được dùng để ép kết quả nhận dạng.
- Canvas có hoàn tác, xóa, Pointer Events và cơ chế chống nhận phản hồi cũ sau khi thêm nét.
- Checkpoint, optimizer, lịch sử, hash và snapshot là các thành phần đã có trong pipeline, dù không đồng nghĩa mọi run đã hoàn tất hoặc mọi metric cũ vẫn khớp model hiện tại.

## 3. Các nội dung cần sửa

| Vị trí bản gốc | Nhận xét | Cách viết đúng theo repo và bằng chứng |
|---|---|---|
| Mở đầu; 1.2; 2.3; chương 3; 4.1–4.2 | React 19, TS 6, Spring Boot 4.2, MySQL, FastAPI, 21 bảng, 7 migration, JWT là **ngoài phạm vi kiểm chứng hiện tại** | Không ghi là chức năng đã nghiệm thu của HandWriting. Demo hiện dùng `http.server.ThreadingHTTPServer`; xem `src/serve.py`, `src/seq/serve_seq.py`, `src/ghep/serve_ghep.py`. |
| 2.2.1 | Ghi 29 chữ và 10 số như phạm vi model là thiếu | Danh sách nhận dạng hợp lệ có **196 ký tự**; base 64, modifier 4, tone 6. `src/labels.py`, `src/char/hybrid.py`. |
| 2.2.1 | Mô tả 7 kênh có góc tiếp tuyến chưa đúng | `x_abs, y_abs, x_loc, y_loc, dx, dy, stroke_start`. Không có kênh timestamp, tốc độ hay góc trong 7 chiều. `src/char/features.py`. |
| Danh mục viết tắt; lý thuyết | BiLSTM dễ khiến người đọc hiểu nhầm kiến trúc | Repo dùng **BiGRU** cho chữ đơn và seq; không gọi model đang dùng là BiLSTM. |
| 2.2.1; bảng 2.2 | Nói SVM luôn kết hợp để tăng độ chính xác là quá mạnh | `baseline_stable` chọn alpha **0**; `baseline_701515` chọn **0,3**. Với baseline stable, kết quả cuối dùng deep. `hybrid_selection.json` từng run. |
| 2.2.2; bảng 2.2 | Ghi chữ ghép chỉ 2–3 ký tự là thiếu | Nhãn raw dài **2–4 ký tự**, 148 lớp; mỗi lớp 10 mẫu raw synthetic. |
| 2.2.2 | “Ảnh nhị phân đa mức xám” không thống nhất | Renderer tạo **ảnh grayscale** có supersampling, 64 × 192 × 1; geometry **275 chiều**. `src/ghep/data_ghep.py`, `features_ghep.py`. |
| 2.2.3 | “212 lớp ký tự” cần làm rõ | Charset **211 ký tự + 1 blank**. Không phải 212 từ hoặc câu. `src/seq/config_seq.py`. |
| 2.2.3; phạm vi | Dễ hiểu là checkpoint nhận trực tiếp đoạn văn | Những run được kiểm tra train ở **word**; demo nhận từng từ rồi ghép kết quả. VNOnDB line/paragraph chưa được dùng chứng minh khả năng của các checkpoint word. |
| 2.1; 2.2.4 | Bảo toàn thứ tự/hướng không đồng nghĩa đã chấm chuẩn sư phạm | Repo dùng thứ tự/hướng làm đặc trưng, nhưng chưa có evaluator đầy đủ chấm thứ tự/hướng theo mẫu chuẩn. Các công thức Raster IoU, 4 điểm, sao, mastery cần code của ứng dụng khác để xác nhận. |
| 4.3.1 | “Không xảy ra overfitting” từ biểu đồ là kết luận chưa có cơ sở | Nêu chênh lệch train/validation, cách dừng sớm và giới hạn. Không coi dropout hoặc early stopping là bảo đảm loại bỏ overfitting. |
| 4.3.1 | 100% trên synthetic chưa đại diện cho chữ thật | Tách nguồn human/synthetic/composed và công bố số human/lớp. Các mẫu `th` người dùng cho thấy khoảng cách dữ liệu dù synthetic test cao. |
| Phần dữ liệu/thực nghiệm còn thiếu | Chưa công bố đủ số mẫu, người viết và split thực tế | Bản mới thêm bảng raw, số sau lọc, sáu cấu hình split; không gán tất cả thành 70/15/15. |
| 4.3–4.4 | Không phân biệt model/metric khác phiên bản | Metric `reports/seq/word_stable` cũ có hash `a12fea...`, checkpoint hiện tại là `da69d1...`. Không dùng 77,5%/79,1% cũ như metric của checkpoint hiện tại. |
| 4.4; bảng 4.2–4.3 | 10 Python, 31 Java, 5 Playwright và 100% bài test toàn hệ thống chưa được chứng minh ở repo này | Lần kiểm tra hiện tại chạy **38 test Python** thành công. Không suy ra độ chính xác nhận dạng 100%. Test Java/E2E cần repo ứng dụng. |
| 4.4 | Latency 45–120 ms thiếu phương pháp đo | Bỏ số này khỏi kết quả đã xác nhận. Cần benchmark thiết bị, warm-up, số request và phân vị; thời gian epoch không phải latency inference. |
| Kết luận; phần nâng cấp | Chưa tách chức năng đã làm và mong muốn | Nhận dạng nét đã có; hiệu quả học tập ở trẻ, chấm đẹp chữ, OCR vở, tiếng Anh mức câu là phần chưa đánh giá hoặc hướng tiếp theo. |
| Tài liệu tham khảo | Số thứ tự bị khởi động lại theo tiếng Việt/Anh; trích CTC không khớp số tài liệu | Bản mới dùng một danh sách [1]–[9], tách nguồn nội bộ và tài liệu lý thuyết/API chính thức đã kiểm tra đường dẫn. |

## 4. Số liệu nên dùng trong báo cáo

### Dữ liệu raw

- Chữ đơn: **2.959 mẫu, 196 nhãn, 1 người viết**, mỗi nhãn 14–17 mẫu.
- Chữ ghép: **1.480 mẫu synthetic, 148 nhãn**, mỗi nhãn 10 mẫu; nhãn dài 2–4 ký tự.
- VNOnDB: **255 trang của 201 người**, lưu ở 3 mức với 765 file InkML: **110.746 từ, 7.296 dòng, 1.144 đoạn**. Không cộng thành 765 trang độc lập. Mức từ sau lọc còn 110.744.

### Các kết quả gắn đúng checkpoint

| Checkpoint | Tập và phương pháp | Kết quả |
|---|---|---|
| baseline_stable | 394 test, chế độ được chọn alpha=0 | **94,92%** toàn ký tự |
| baseline_701515 | 444 test, alpha=0,3 chọn trên validation | **90,77%** toàn ký tự; deep riêng 91,22% |
| ghep_stable (khác v4) | 630 test, hybrid alpha=0,5 | **96,35%** tổng; **93,11%** trên 334 human |
| ghep_handwriting_v4 hiện có | Đánh giá lại 630 test, **chưa có SVM tương ứng** | **93,17%** tổng; **87,43%** trên 334 human |
| ghep_701515 | 846 test, alpha=0 | **89,36%** tổng; **91,41%** trên 128 human |
| word_stable hiện có | Đánh giá lại 25.114 official test, greedy | **CER 5,59%; WER 14,29%; exact 85,71%** |
| word_701515 | 16.611 test mới, greedy | **CER 6,00%; WER 15,22%; exact 84,78%** |

Hai đánh giá lại được thực hiện chỉ đọc, không train thêm. Kết quả và hash đầy đủ ở `reports/report_revision/fresh_evaluation.json`. Không so trực tiếp các hàng khác tập test để quy nguyên nhân cho tỷ lệ chia. Các lượt 70/15/15 học từ đầu, trong khi lượt stable có chuyển trọng số; còn khác cả nguồn và mẫu.

### Trạng thái run cần ghi đúng

- baseline_stable: dừng sớm epoch 85, best epoch 45.
- baseline_701515: dừng sớm epoch 153, best epoch 113.
- word_stable: history hoàn thành 13 epoch; pipeline báo failed. Checkpoint vẫn chạy được.
- word_701515: **hoàn thành 30 epoch**, best CER validation ở epoch 27; không phải 160 epoch.
- ghep_stable: dừng sớm lần đầu 134, resume một epoch thành 135; best 84.
- ghep_handwriting_v4: state lưu running ở 84/100, không thấy tiến trình train hiện tại; không có SVM và báo cáo cuối. Chỉ công bố kết quả checkpoint đã đánh giá lại.
- ghep_701515: hoàn thành 100 epoch, best 94.

## 5. Khuyến nghị khi bảo vệ

1. Giới thiệu rõ đây là repo huấn luyện và demo nhận dạng của đề tài tổng thể. Nếu trình diễn NétXinh, đưa thêm mã nguồn ứng dụng để bảo vệ các chức năng web.
2. Mỗi bảng accuracy luôn ghi run, số mẫu, nguồn, split, chế độ deep/hybrid và decoder. Khi dùng lại checkpoint, kiểm tra hash của metric.
3. Nêu thẳng chữ đơn chỉ một người viết; chữ ghép còn thiếu human nhiều lớp; composed chưa phải chữ ghép được viết độc lập bởi người mới.
4. Đừng trình bày “tăng epoch giúp tránh overfitting” hoặc “kết hợp SVM luôn tốt hơn”. Số liệu thực tế có run chọn alpha=0 và có run hybrid test thấp hơn deep.
5. Không báo cáo ảnh dựng lại `th` là nét gốc người dùng hoặc kết quả 2/2 synthetic là hết lỗi thực tế. Phải thu bộ viết thật giữ riêng khỏi train.

Các tài liệu render và script tạo báo cáo được giữ trong `reports/report_revision` để truy vết; không phải model hoặc kết quả train mới.
