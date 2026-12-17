# NétXinh — frontend kết nối MySQL qua API

React + TypeScript + Vite. Phiên bản hiện tại có đăng ký/đăng nhập, nhiều hồ sơ bé và thư viện bài học lấy từ backend. Không dùng dữ liệu mẫu/LocalStorage để thay thế dữ liệu tài khoản, hồ sơ hoặc bài học.

## Chạy

Khởi động hoặc **Stop/Run lại backend trong IDE** để nạp các API mới. Nếu chạy terminal, từ gốc repo:

```powershell
cd backend
./gradlew.bat bootRun
```

Terminal riêng cho frontend:

```powershell
cd frontend
npm install
npm run dev
```

Mở `http://localhost:5173/dang-ky` để tạo tài khoản phụ huynh hoặc `/dang-nhap` nếu đã có tài khoản. Dùng URL Vite in ra nếu cổng đã có server. Khởi động lại Vite nếu đang dùng cấu hình proxy cũ. Không chạy hai backend cùng cổng 8080.

Vite chuyển `/api` sang `http://localhost:8080`. Có thể đặt `API_PROXY_TARGET` trước khi chạy Vite nếu backend dùng cổng khác. Cấu hình thực tế của backend và JWT nằm ở `backend/config/local.properties` được Git bỏ qua; xem [hướng dẫn backend](../backend/README.md).

## Luồng để xem thay đổi

1. Vào `/dang-ky`, tạo tài khoản của ba mẹ.
2. Chọn **Hồ sơ các bé** → **Thêm hồ sơ bé**; nhập biệt danh, năm sinh, cấp học.
3. Chọn **Vào góc học tập**, hoặc chuyển bé bằng bộ chọn ở thanh trên.
4. Vào **Bài học của bé**, lọc/tìm và mở một bài để xem nội dung từ database.
5. Sửa/xóa hồ sơ ở trang hồ sơ; tải lại hoặc đăng xuất/đăng nhập để kiểm tra dữ liệu đã lưu.

Hồ sơ đã có lịch sử học được giữ lại, thao tác xóa sẽ nhận thông báo giải thích.

## Các URL

| URL                      | Nội dung                                                            |
| ------------------------ | ------------------------------------------------------------------- |
| `/dang-nhap`, `/dang-ky` | Đăng nhập và tạo tài khoản phụ huynh                                |
| `/`                      | Trang chào gia đình/chọn bài theo hồ sơ bé                          |
| `/ho-so`                 | Thêm, sửa, xóa và chọn hồ sơ bé từ MySQL                            |
| `/bai-hoc`               | Bài học, tìm kiếm và bộ lọc được lưu trong query URL                |
| `/bai-hoc/:lessonId`     | Nội dung chữ/số/từ/câu và mẫu nét nếu có                            |
| `/tien-do`, `/phu-huynh` | Tiến độ, hoạt động 7 ngày và lịch sử theo bé                        |
| `/thanh-tich`            | Huy hiệu tính từ số bài đã có trong hệ thống                        |
| `/cai-dat`               | Thông tin tài khoản; tùy chọn âm thanh/chuyển động trên thiết bị    |
| `/quan-tri`              | Chỉ ADMIN: thống kê, danh sách tài khoản phân trang và xem thư viện |
| `/quan-tri/bai-hoc`      | ADMIN: thêm/sửa/xóa bài học và sắp xếp theo cấp                     |
| `/quan-tri/noi-dung`     | ADMIN: CRUD chữ/số/từ/câu, chuyển bài và vẽ mẫu nét                 |
| `/quan-tri/loai-loi`     | ADMIN: CRUD loại lỗi và mẫu phản hồi tiếng Việt                     |

## Thử chức năng quản trị

Đăng nhập tài khoản ADMIN đã cấu hình trên máy. Vào **Quản lý bài học** → **Thêm bài học**; đặt tên, cấp và thứ tự. Tại thẻ bài học, chọn **Quản lý nội dung** → **Thêm nội dung**. Chọn loại, chữ/số/từ/câu, độ khó và thứ tự; vẽ trên khung để tạo mẫu. **Lưu nội dung** ghi cả nội dung và `template_json` vào MySQL. Tải lại, mở sửa để tiếp tục mẫu đã lưu.

Canvas hỗ trợ chuột/cảm ứng/bút, hoàn tác nét cuối, bỏ mẫu, hiện chữ gợi ý, xem thứ tự nét và tải JSON. Các số tròn thể hiện điểm bắt đầu và thứ tự nét; chữ font mờ chỉ là gợi ý, người quản trị chịu trách nhiệm tạo mẫu chuẩn. Để khung trống nếu chưa có mẫu. Khung lưu ở tọa độ 900 × 420 dù kích thước hiển thị thay đổi.

Trong **Loại lỗi & phản hồi**, thêm mã duy nhất dạng `WRONG_SPACING`, tên tiếng Việt và lời góp ý; xem trước lời nhắn cho bé rồi lưu. Pipeline viết thật lấy lời góp ý từ danh mục này theo mã lỗi nhận được; độ khớp nội dung và hình học tham khảo vẫn được phân biệt rõ.

Xóa bài học có hộp xác nhận: **xóa vĩnh viễn bài, mọi nội dung trong bài và toàn bộ bài viết/kết quả/lỗi/tiến độ của các bé liên quan đến bài đó**. Không thể hoàn tác. Số lượng nội dung trong bài hiển thị ở lời xác nhận. Lịch sử và thành tích tổng hợp của phụ huynh sẽ thay đổi khi tải lại. Dữ liệu của các bài khác và hồ sơ các bé được giữ.

Chính sách này áp dụng khi xóa **bài học**. Xóa riêng nội dung đã có bài/tiến độ hoặc loại lỗi đã dùng vẫn bị chặn. Các bộ lọc quản trị được lưu trong query URL. Sau cập nhật của admin, phụ huynh tải lại trang/đăng nhập lại để nhận dữ liệu mới.

PARENT quản lý các bé của tài khoản mình tại **Hồ sơ các bé**. Khi lưu hồ sơ mới/sửa xong, hồ sơ đó được chọn cho buổi học. Không có chức năng sửa/chuyển bé thuộc tài khoản phụ huynh khác.

`/luyen-viet` chuyển về thư viện; `/luyen-viet/:lessonId?item=:itemId` đã có canvas gửi bài vào model thật. Chi tiết bài đã lưu tại `/bai-viet/:submissionId`. Admin xem bài/lỗi và model tại `/quan-tri/bai-viet`.

## Luyện viết với model thật

Mở terminal riêng cho FastAPI trước (xem [README AI](../ai-server/README.md)):

```powershell
cd ai-server
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Chạy lại backend và frontend. PARENT chọn bé → bài học → nội dung → **Bé bắt đầu luyện viết**. Viết trên canvas, bấm **Gửi bài để nhận xét**. Nét bút, kết quả nhận dạng, model version, điểm, lỗi và tiến độ được lưu vào MySQL khi model xử lý thành công. Tải lại trang chi tiết để xem lại. Nếu AI chưa sẵn sàng, bài chưa được chấm/lưu; giao diện giữ nét để thử lại.

## Ba chế độ luyện viết riêng

| Đường dẫn | Cách viết |
| --- | --- |
| `/luyen-tap/chu-don` | Một chữ/số mỗi lượt, khung vuông 1:1, dòng kẻ 20/50/80/92% như demo chữ đơn |
| `/luyen-tap/chu-ghep` | Một chữ ghép mỗi lượt, khung ngang 5:2, dòng kẻ 38/62%, xem ảnh model sau tiền xử lý |
| `/luyen-tap/doan-van` | Khung viết từng từ 5:2 và khung bài đã ghép riêng; nhận dạng mỗi từ rồi chốt bằng nút hoặc Space |

Có bộ chọn nội dung trong từng chế độ. URL từ bài học `/luyen-viet/:lessonId?item=...` vẫn mở đúng chế độ theo loại bài. Menu PARENT có **Góc luyện viết**. Đổi chế độ/nội dung bắt đầu bài mới; nét chưa gửi không tự lưu.

**Nhận dạng thử** hiển thị máy đọc được gì, độ tin cậy/các khả năng khác, chưa lưu bài hoặc tính attempt. Có tùy chọn đọc sau nhấc bút. Nét mới/undo/reset vô hiệu kết quả thử cũ và hủy request đang chờ để tránh hiển thị lẫn bài. Hình gợi ý mặc định tắt trong practice, không gửi cho model.

Model từ/câu train theo **từng từ**: viết một từ, nhận dạng và bấm **Xong từ này** (hoặc Space khi focus ngoài form/button) để chốt. Khung bài bên cạnh hiển thị từ đã nhận dạng và confidence; sửa từ cuối khi khung hiện tại trống. **Gửi cả bài** chỉ bật khi không còn từ dang dở. Chấm nội dung từ/câu bỏ qua hoa/thường và dấu câu như demo gốc; raw prediction và gợi ý từ điển hiển thị riêng, gợi ý không tự thay nội dung của bé.

Canvas có tỷ lệ cố định theo mode ở cả desktop/mobile; giữ điểm cảm ứng gộp/getCoalescedEvents và nét dấu ngắn, không kéo méo nét theo tỷ lệ khung. Chưa nhận ảnh camera hoặc đoạn nhiều dòng trong một canvas vì checkpoint này là model word-online.

Kết quả có hai loại: độ đúng nội dung khi chưa có mẫu; hoặc đối chiếu geometry với mẫu admin khi có. Phần không đủ cơ sở đánh giá hiển thị “—”. Đây không phải model chấm chữ đẹp đã kiểm định. Khi confidence thấp, thông báo yêu cầu ba mẹ kiểm tra bài thật trước khi kết luận bé sai. Nét mờ/gợi ý và đánh số không được đưa vào nhận dạng, chỉ dữ liệu bút của bé được gửi.

Chuông header và trang `/thong-bao` lấy thông báo từ database, đếm chưa đọc, cập nhật khi đổi trang/focus và polling 60 giây; hỗ trợ đánh dấu đã đọc. Ba mẹ xem nhóm lỗi thường gặp theo bé; admin lọc bài có lỗi, mở chi tiết và kiểm tra trạng thái ba model. Chưa có email/push.

## Học đọc tiếng Việt

PARENT chọn **Thế giới học đọc** trên menu hoặc mở `/hoc-doc`. Module dùng chung phiên JWT và hồ sơ bé với phần viết; lối chuyển hoạt động nằm ở header desktop, menu và cuối bản đồ khám phá. Không cần đăng nhập lại khi chuyển đọc/viết.

| Đường dẫn | Nội dung |
| --- | --- |
| `/hoc-doc` | Bản đồ 6 khu khám phá và số liệu thật theo bé |
| `/hoc-doc/the-gioi/alphabet` | 29 chữ hoa/thường, nghe tên chữ và ví dụ riêng |
| `/hoc-doc/the-gioi/animals` | Từ động vật, lọc gần gũi/rừng/dưới nước/chim và côn trùng |
| `/hoc-doc/the-gioi/plants` | Cây, các bộ phận, hoa và thiên nhiên |
| `/hoc-doc/the-gioi/fruits` | Hoa quả |
| `/hoc-doc/the-gioi/objects` | Đồ vật |
| `/hoc-doc/the-gioi/sentences` | Từ quen thuộc và câu ngắn |
| `/hoc-doc/luyen-doc/:itemId` | Nghe mẫu, ghi âm/chọn file, nhận diện và lưu bài đọc |
| `/hoc-doc/tro-choi` | 7 trò nghe/chọn hình, đọc tên, tìm chữ, ghép chữ, đọc theo, nghe tiếng con vật và nối hình/từ |
| `/hoc-doc/thanh-tich` | Sao, XP, cấp, huy hiệu và bộ sưu tập từ backend |
| `/hoc-doc/hanh-trinh`, `/hoc-doc/ba-me` | Nhật ký phân trang, biểu đồ, thống kê đọc và liên kết kết quả viết |

Học liệu được lấy từ `GET /api/reading/lessons`; nguồn catalog thuộc backend. Chữ cái dùng `sampleText` là tên chữ cần đọc; `exampleText` và hình ví dụ là học liệu riêng, không tự thay đáp án. Hình được vẽ bằng SVG local trong `ReadingArt.tsx`; phần chưa có SVG dùng đúng ký hiệu minh họa từ catalog, không thay bằng hình của vật khác.

`ReadingPractice` gọi `useAudioRecorder(30)`: xin quyền micro, ghi tối đa 30 giây, dừng/ghi lại/nghe lại hoặc chọn bản ghi có sẵn. Trình duyệt cần HTTPS hoặc localhost và micro khả dụng. Hook tự dừng track khi rời trang, đổi bài/bé hoặc tab bị ẩn. File vượt dung lượng, định dạng không hỗ trợ, quyền bị từ chối và lỗi mạng đều hiển thị; backend tiếp tục kiểm tra nội dung file/thời lượng thực.

Luồng chính: multipart `file`, `studentId`, `itemId`, `requestId` → `POST /api/reading/attempts` → FastAPI/PhoWhisper thật → server đối chiếu và lưu → UI hiển thị transcript cùng từng từ khớp/chưa khớp. Giữ requestId cho việc gửi lại cùng bản ghi. Đổi bài/bé hủy request và bỏ kết quả cũ. Chỉ hiển thị đã lưu khi server trả bản ghi thành công; ASR không rõ/lỗi không tạo transcript giả.

Trò chơi tạo phiên từ backend rồi gửi đáp án theo câu. Ghép chữ dùng chạm hoặc kéo thả; nối hình/từ có thao tác nút bằng bàn phím. Hai trò đọc tên/đọc theo gửi `readingAttemptId` của bài đọc thật; ghi lại hoặc đổi file sẽ vô hiệu kết quả cũ. Thưởng và đối chiếu được server xác minh. ID phiên được giữ trong sessionStorage theo bé/loại trò để tải lại có thể tiếp tục; điểm thưởng không được tự lưu ở frontend.

`useReadingAudio` quản lý tiếng đọc mẫu tiếng Việt, tiếng con vật, hiệu ứng Web Audio tự tạo, nhạc nền chọn bật bằng thao tác và âm lượng/tắt tiếng đồng bộ giữa các màn. Tiếng con vật được phục vụ từ `/reading-audio/`, giấy phép ở [SOURCES.md](public/reading-audio/SOURCES.md); đây là tiếng kêu, khác với phát âm tên. Giọng tổng hợp trên thiết bị chỉ dùng khi thiết bị có giọng Việt; nếu thiếu hoặc file âm thanh không tải được, UI báo đúng lỗi để phụ huynh hỗ trợ. Không tự phát khi mở trang, không coi có nút nghe là đã kiểm chứng nghe được trên mọi thiết bị. Nghe mẫu/ghi âm/rời màn dừng âm thanh đang phát.

Kết quả đọc chỉ là transcript và độ khớp nội dung, không phải đánh giá âm vị/thanh điệu hay điểm phát âm. Sao, XP và huy hiệu ghi nhận hoạt động thật. Độ chính xác ASR với giọng trẻ và khả năng nghe mẫu trên thiết bị đích cần được kiểm chứng riêng.

### Bản đọc mẫu local — 01/12/2026

Nút nghe ưu tiên MP3 giọng người thật trong `public/reading-samples/manifest.json`, khớp nguyên văn sau chuẩn hóa NFC/hoa thường. Hiện có **8 bản CC0**: ba, bò, chim, chó, cá, giày, hoa, mèo; nguồn/tác giả/hash tại [SOURCES.md](public/reading-samples/SOURCES.md). Không cần thiết bị có voice Việt để nghe các bản này. Chưa có bản thu người thật thì dùng đoạn âm local trong phonics-audio, tiếp theo file TTS trong learning-voice; chỉ khi không có/phát lỗi mới thử giọng Việt thiết bị. 117/125 là số thiếu **bản thu người thật**, không phải số thiếu của mọi nguồn âm hiện tại. Số đếm sau bổ sung TTS và file mới để nghe duyệt tại [KET_QUA_CAI_TIEN_LUYEN_DOC.md](../KET_QUA_CAI_TIEN_LUYEN_DOC.md); không thay từ hoặc dấu để giả đủ học liệu.

Controller `src/audio/readingAudio.ts` dùng chung cho mọi màn: đổi nguồn hủy cả yêu cầu đang chờ, native player nghe lại được quản lý cùng mẫu/tiếng con vật/nhạc, âm lượng và mute tác động ngay. Quyền micro tới muộn khi tab đã ẩn không được bật ghi âm; lỗi của yêu cầu cũ không dừng bản ghi mới. Lỗi mạng khi mở lại trò chơi giữ phiên để thử lại, không bắt chơi từ đầu.

Script `ai-server/tools/fetch_reading_samples.py` tải tiếp nguồn CC0 có tên khớp, kiểm hash trước khi giữ file, giới hạn dung lượng/thời lượng và dừng khi nguồn trả 429. Kiểm tra các file đã có mà không gọi mạng, từ thư mục `ai-server/`:

```powershell
.\.venv\Scripts\python.exe -X utf8 -B tools/fetch_reading_samples.py --verify-only
```

Lượt 01/12: build/lint đạt và **21/21 E2E** đạt, gồm 8 bài mới trong `e2e/reading-audio.spec.ts`. Các test phát file audio thực, kiểm thời gian phát tăng, âm lượng/mute, hủy pending giữa màn, quyền micro đến muộn, resume game và fallback; không giả lập transcript thành công. Vẫn chưa kiểm chứng micro vật lý hoặc điện thoại/Safari thật.

Góc ba mẹ phân biệt **Thời gian học đang hoạt động** (`studySeconds`) với **Thời lượng bản ghi** (`recordedSeconds`). `useReadingActivity` gửi START/PULSE/END khi module hiển thị và có tương tác trong 60 giây gần đây, heartbeat 15 giây; server đo thời gian, không nhận số giây tự khai từ client và không thưởng điểm theo thời gian mở trang. Ẩn trang, rời module hoặc đổi bé kết thúc khoảng đang hoạt động. Đây là thời gian hoạt động trên trang học đọc, không phải toàn bộ thời gian học ngoài thiết bị hoặc thời gian học viết. Summary được tải lại khi chuyển màn hoặc bấm Làm mới; không có bộ đếm tăng giả ở frontend.

## Đăng nhập và dữ liệu

- Axios gắn Bearer JWT; lỗi 401 kết thúc phiên và đưa về đăng nhập. Mất kết nối có thông báo/thử lại, không âm thầm chuyển sang demo.
- JWT chỉ lưu trong `sessionStorage` của tab; hồ sơ/bài học nằm ở MySQL. ID bé đang chọn lưu theo tài khoản trong sessionStorage; đổi bé không làm lẫn dữ liệu tiến độ.
- Đăng xuất thu hồi token hiện tại trên backend khi kết nối được, rồi xóa token ở trình duyệt. Nếu mất kết nối, phiên cục bộ vẫn được xóa, token phía server chỉ kết thúc khi hết hạn hoặc server khởi động lại.
- Backend quản lý danh sách phiên JWT trong bộ nhớ: restart backend yêu cầu đăng nhập lại; hết hạn sau 1 giờ.
- Dữ liệu demo LocalStorage phiên cũ không tự nhập vào tài khoản mới. Chỉ tùy chọn giao diện tiếp tục dùng LocalStorage.
- ADMIN dùng tài khoản seed từ cấu hình local; tài khoản đăng ký qua web luôn là PARENT.

## Kiểm tra

```powershell
npm run lint
npm run build
```

Kiểm tra trình duyệt (cần backend/frontend đã chạy, Google Chrome và `mysql` trong PATH):

```powershell
npm run test:e2e
```

Có thể đặt `E2E_BASE_URL` khi frontend dùng cổng khác. E2E kiểm tra desktop/375px, đăng ký, CRUD hồ sơ, tải lại, chuyển bé, thư viện, lỗi mạng, đăng xuất và CRUD nội dung quản trị/vẽ mẫu/feedback. Test admin đăng nhập bằng credentials trong cấu hình local và chỉ tạo/sửa/xóa dữ liệu thử có UUID riêng. Sau khi chạy, chỉ tài khoản/hồ sơ/nội dung giả của lần test đó được dọn bằng MySQL CLI. Test đọc kết nối từ cấu hình local, không chạy với database production. Không bật trace/video chứa token. Ảnh kiểm tra nằm trong `test-results/` được Git bỏ qua.

Nếu tài khoản admin đã thay đổi sau seed, dùng runner local để tạo một ADMIN kiểm thử UUID tạm và tự dọn sau test, không đổi credentials đang dùng:

```powershell
node e2e/run-local-suite.cjs
```

Runner mặc định frontend15173, dùng JDK21 và BCrypt từ cache Gradle đã có sau khi chạy backend tests; đọc cả local.yaml/local.properties. Có thể đặt `E2E_BASE_URL`, `JAVA_HOME`, `MYSQL_CLI` cho môi trường khác. Bộ E2E hiện có13kịch bản; kết quả lượt toàn bộ và lượt kiểm tra bổ sung được ghi chính xác trong `project-memory/READING_ACCEPTANCE.md`.

Test `e2e/recognition.spec.ts` cần FastAPI/model thật, gửi cả ba task rồi kiểm tra MySQL/parent/admin; chỉ dọn bài/lỗi/tiến độ/hồ sơ/tài khoản giả UUID do chính test đó tạo. Không coi test kỹ thuật là phép đo accuracy nhận dạng trên trẻ thực tế.

`e2e/reading.spec.ts` kiểm tra module đọc tại 1440/768/390/360px, điều hướng/đổi bé/giữ phiên viết, vòng đời MediaRecorder và dừng track, từ chối micro, audio im lặng và lỗi mạng, transcript thật lưu/tải lại, 7 loại trò chơi và thưởng server. Kiểm thử ghi âm tự động dùng thiết bị micro ảo cho lifecycle, không tạo kết quả ASR giả; luồng nhận dạng cần audio tiếng Việt thật (`SPEECH_TEST_AUDIO`) và server thật. Nếu thiếu fixture audio, test nhận dạng tương ứng bỏ qua có lý do. Cần thử bổ sung micro vật lý và giọng đọc trên điện thoại/tablet đích. Kết quả chạy cụ thể được ghi ở `project-memory/STATUS.md`.

`e2e/lesson-cascade.spec.ts` tạo riêng bài/nội dung và lịch sử fixture, kiểm tra hộp xác nhận xóa, quyền ADMIN, bài/nét/lỗi/tiến độ đã biến mất và hồ sơ bé vẫn còn. Chỉ dọn dữ liệu UUID của chính test. Có thể chạy riêng `npm run test:e2e -- admin-content.spec.ts lesson-cascade.spec.ts family.spec.ts` để kiểm tra thay đổi xóa bài mà không cần nạp model AI.

Khi deploy, cấu hình proxy `/api` tới backend và fallback đường dẫn ứng dụng về `index.html`; proxy dev của Vite không áp dụng vào thư mục `dist/`.


### Ổn định luyện đọc 17/12/2026

Trước gửi, giao diện tra mã lượt đã lưu/đang xử lý. SPEECH_BUSY được thử lại tối đa 3 lần, giãn 2/4/8 giây; nút Hủy chờ giữ bản ghi/mã lượt và không hứa dừng server. Khi mất phản hồi, tra lại trước khi POST; sessionStorage giữ mã/hash theo bé/bài hoặc phiên/câu trò đọc, không giữ audio. Sau reload cần chọn lại cùng file. Lịch sử gửi onlyUnmatched=true và backend lọc toàn bộ trước phân trang.

Thông báo micro phân biệt từ chối quyền, thiếu thiết bị, thiết bị bận và định dạng không hỗ trợ; tự dừng ở 30 giây có giải thích. E2E kiểm Chrome/micro ảo; backend giải mã WebM/Opus và MP4/AAC; chưa xác minh Safari/iPhone/Android hoặc micro thật. Luôn ghi rõ kết quả là so khớp lời máy nghe được, không chấm phát âm.

Tạo tiếp học liệu từ ai-server bằng tools/complete_reading_samples.py. Danh sách file mới và bộ nghe duyệt: [reading-review.json](public/learning-voice/reading-review.json), [reading-review.html](public/learning-voice/reading-review.html). Tất cả file mới là giọng tổng hợp Microsoft Edge; cần nghe duyệt, không tự gọi là CC0 hoặc chuẩn phát âm. Kết quả kiểm thử hiện tại xem [báo cáo cải tiến](../KET_QUA_CAI_TIEN_LUYEN_DOC.md); không lấy số test lịch sử làm kết quả mới.

### Mức khớp theo các phần — 17/12/2026

Kết quả mới có comparison.readingMatch do backend tính. UI chỉ định dạng phần trăm; không tự chấm hay làm tròn lên 100. Chỉ correct=true mới ghi Đọc đúng. Có gợi ý phần cần luyện, Nghe mẫu và Đọc lại; 1–4 sao là trang trí và có nhãn không cộng vào thưởng. JSON cũ thiếu readingMatch vẫn xem được, không tự tạo phần trăm.

Khi API tra mã trả403/404/405 do backend cũ, readingSubmission xác minh /auth/me phải là PARENT và /students có đúng bé trước khi POST cùng UUID. Không thay client/auth/sessionStorage hay nới phân quyền. Test thật hai tab login giáo viên không ghi đè phụ huynh; teacher vẫn bị chặn.

Xem công thức, các mốc, kiểm tra và giới hạn tại [kết quả mới](../KET_QUA_CAI_TIEN_LUYEN_DOC.md). Backend8080 đã nạp bản JAR đã kiểm thử; sau restart cần đăng nhập lại.
