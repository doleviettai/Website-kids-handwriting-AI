# NétXinh — giao diện gia đình kết nối backend

## Phong cách

Giữ hướng dẫn `.claude/skills/tia-frontend-design-site/SKILL.md`: nền sáng, cream/coral/sky/mint/lavender, Nunito, Pip và minh họa SVG đã có. Trang đăng nhập/đăng ký có phần giới thiệu bên trái và form bên phải; điện thoại chuyển thành một cột. Thẻ hồ sơ, trạng thái lỗi và modal dùng tiếng Việt thân thiện. Có tắt chuyển động và hỗ trợ reduced motion.

## Luồng hiện tại

Đăng ký/đăng nhập → tạo/chọn hồ sơ → góc học tập → thư viện → xem nội dung bài. Phụ huynh quản lý hồ sơ thuộc tài khoản của mình, lưu xong sẽ chọn bé đó. Trang tiến độ và huy hiệu đọc theo ID bé. ADMIN có tổng quan, tài khoản, CRUD bài học/nội dung/loại lỗi và canvas tạo mẫu nét.

Phần luyện viết đã nối FastAPI/model thật qua Java API. `PracticePage` dùng `DrawingCanvas` ở mode practice, `SubmissionResult` hiển thị kết quả, nét đã lưu và mã lỗi. Mẫu admin và nét học sinh dùng cùng cấu trúc tọa độ, nhưng không gửi chữ gợi ý vào model. Canvas demo cũ không còn dùng để lưu bài local. Camera chưa hỗ trợ bởi checkpoint online hiện có.

## Chế độ canvas đã sửa theo demo gốc

`/luyen-tap/chu-don`: khung vuông 1:1, chuẩn420×420 và dòng kẻ giống serve.py. `/luyen-tap/chu-ghep`: khung5:2, chuẩn900×360, có ảnh sau preprocessing. `/luyen-tap/doan-van`: canvas từ5:2 và document các từ đã chốt, preview trước commit/sửa từ cuối/Space. Các tỷ lệ giữ trên mobile; không có min-height kéo méo canvas. Template admin giữ chuẩn900×420 để tương thích mẫu đã có.

Canvas practice mặc định tắt font gợi ý, giữ coalesced events và tọa độ float, không lọc bỏ điểm nét ngắn. Các lớp guide không gửi cho recognizer. Preview do useRecognition quản lý theo object drawing, có debounce tùy chọn, cancellation và invalidation; thay nét không được hiển thị kết quả request trước. Preview không lưu lượt/tiến độ.

Nhận dạng thử hiển thị text/confidence/candidates, word có mức hỗ trợ ký tự và gợi ý từ điển riêng. Document hiển thị chính visual text, không tự chọn gợi ý thành chữ của bé. Chỉ chốt từ sau inference thành công, chỉ gửi cả bài khi không còn từ dang dở. Word scoring bỏ qua hoa/thường/dấu câu như demo gốc và chú thích rõ. Kết quả saved có task để hiển thị nét đúng tỷ lệ; dữ liệu lưu vẫn theo900×420 đã có để không đổi schema.

## Dữ liệu và thành phần

| Vị trí                                      | Vai trò                                                      |
| ------------------------------------------- | ------------------------------------------------------------ |
| `src/api/client.ts`                         | Axios, Bearer JWT, xử lý 401 và lỗi mạng                     |
| `src/api/types.ts`                          | Kiểu dữ liệu DTO từ backend                                  |
| `src/context/AuthProvider.tsx`              | Kiểm tra phiên, nhận token sau auth và logout                |
| `src/context/WorkspaceProvider.tsx`         | Hồ sơ, bài học và tiến độ của bé đang chọn                   |
| `src/hooks/useResource.ts`                  | Fetch có hủy request và trạng thái tải/lỗi theo khóa dữ liệu |
| `src/pages/`                                | Các trang auth, hồ sơ, bài học, tiến độ, tài khoản, admin    |
| `src/components/Modal.tsx`                  | Native dialog, focus trap và Escape                          |
| `src/ConnectedApp.css`                      | Bố cục/form/trạng thái của luồng kết nối                     |
| `src/App.css`, `src/components/Artwork.tsx` | Phong cách nền và artwork dùng lại                           |

Hồ sơ/bài học/thống kê không fallback về `src/data.ts`. File đó chỉ còn được dùng cho nhãn cấp học/loại và nhóm bộ lọc; dữ liệu bài demo cũ không được nạp vào app. Các ID nội dung nhận trực tiếp từ API/MySQL.

JWT dùng sessionStorage của tab; ID bé được chọn gắn theo ID tài khoản. Tùy chọn thiết bị dùng LocalStorage. Dữ liệu cũ và dữ liệu tài khoản không tự trộn. Khi đổi URL dữ liệu hoặc bé đang chọn, useResource không hiển thị response cũ và hủy request đang chạy để tránh lẫn hồ sơ.

## Ánh xạ nghiệp vụ

- `users`: đăng ký, đăng nhập, thông tin tài khoản; mật khẩu/BCrypt không trả về web.
- `students`: CRUD biệt danh/năm sinh/cấp học, kiểm tra phụ huynh sở hữu ở service.
- `lessons`, `writing_items`: thư viện và CRUD admin, bộ lọc query URL, chuyển nội dung giữa bài, SVG từ template_json do admin vẽ.
- `submissions`, `student_progress`: lưu bài/kết quả/lỗi và cập nhật lượt/điểm theo bé; lỗi AI không tạo bài hoàn thành giả. Có trang xem lại riêng.
- `error_types`: CRUD mã/tên/mẫu phản hồi, xem trước lời nhắn cho bé. Lỗi đã dùng được bảo toàn.
- `ai_models`: gắn model path/version đã xử lý và hiển thị readiness; chưa có CRUD phiên bản model.
- `submission_errors`: báo từng lỗi trong chi tiết, nhóm lỗi trên trang phụ huynh, danh sách bài cần xem lại cho admin. Thông báo lưu DB, có đếm chưa đọc/polling/đánh dấu đã đọc; chưa có email/push.

Model word là CTC mức từ, UI chốt từng từ để tránh gán nhầm toàn trang cho model từ. Các tiêu chí thiếu dữ liệu để NULL và hiển thị “—”; không dùng confidence làm điểm đẹp chữ. Điểm từ hình học mẫu được chú thích là tham khảo, nhận dạng-only không được coi là thành thạo viết. Độ tin cậy thấp nhắc phụ huynh kiểm tra, không khẳng định lỗi của trẻ.

Mục tiêu hằng ngày và kế hoạch ở `/ke-hoach` đã dùng API/database V4 (`student_goals`, `practice_plans`, `practice_plan_items`), có `DailyGoal`/`TodayPlan` trên dashboard và phần viết. Không áp dụng mô tả cũ “chưa có form lưu mục tiêu”.

Ngày 25/11/2026: người dùng đổi chính sách xóa bài học. Hộp xác nhận ghi “Xóa vĩnh viễn”, số nội dung của bài và toàn bộ bài viết/kết quả/lỗi/tiến độ liên quan sẽ bị xóa, không thể hoàn tác. ADMIN không cần chuyển nội dung trước khi xóa bài. Sau khi xóa, thư viện được tải lại; số liệu parent thay đổi theo dữ liệu còn lại khi tải lại trang. Quyền PARENT vẫn giới hạn hồ sơ riêng và không được gọi API xóa bài. Xóa riêng item/error type chưa thay đổi chính sách.

Các trang admin ở `src/pages/admin/`, canvas dùng lại ở `src/components/DrawingCanvas.tsx`, xác nhận xóa ở `DeleteDialog.tsx`. Canvas admin lưu mẫu theo pointerdown/up, pointercancel hủy nét dang dở; pointer capture cho phép kéo ra ngoài và kẹp tọa độ trong khung. Chỉ một pointer hoạt động. Số tròn là lớp hiển thị, không ghi thành nét của mẫu. Mẫu lưu ở 900 × 420, có thể NULL; không tạo mẫu “chuẩn” tự động từ font. Replay chỉ chạy khi bấm xem, có nút dừng. API kiểm tra kích thước và tọa độ mẫu.

## Xác minh

Build/lint và E2E có các bộ auth/gia đình/admin, mô hình viết thật và ba chế độ canvas. Module đọc có bộ E2E riêng; kết quả chạy cụ thể ở `project-memory/STATUS.md`. Kiểm tra auth/dữ liệu không thay thế kiểm tra inference, micro và chất lượng nhận dạng.

## Module học đọc — 30/11/2026

`/hoc-doc/*` được lazy-load bên cạnh phần viết trong `App.tsx`, giữ React/Vite/CSS hiện tại. `ReadingPage.css` scope `.reading-module` và tiền tố `rd-`; không đổi canvas hoặc công thức chấm viết. Cùng JWT/WorkspaceProvider, nhưng thư viện đọc, lịch sử đọc, thống kê và game là DTO/API riêng. Bản đồ có 6 khu: chữ cái, động vật, cây/hoa/thiên nhiên, hoa quả, đồ vật, từ/câu; các trang trò chơi, thành tích, hành trình và góc ba mẹ nối từ cùng menu.

Thẩm mỹ: nền sáng ấm, card bo tròn, lavender/peach/mint/rose/blue/yellow, Fredoka + Nunito và Pip có chuyển động nhẹ. Cảnh bản đồ và minh họa SVG local không cần tải ảnh bên ngoài. Minh họa phải đúng đối tượng: các trường hợp như cá/cá heo, tôm/cua, hươu/hươu cao cổ, cây/quả, quả thông/thanh long có hình riêng; fallback sử dụng ký hiệu đúng của catalog, không lấy sách thay đồ vật chưa vẽ. Chuyển động tôn trọng tùy chọn sẵn có và prefers-reduced-motion. Layout có breakpoint điện thoại/tablet/desktop; ảnh kiểm tra lưu trong test-results được Git bỏ qua.

| File | Trách nhiệm |
| --- | --- |
| `pages/ReadingPage.tsx` | Bản đồ, thư viện và bộ lọc, route luyện đọc, thành tích, thống kê/nhật ký và góc phụ huynh |
| `pages/ReadingGames.tsx` | 7 trò với phiên/câu/đáp án/thưởng server, chạm/kéo thả, tiếp tục phiên khi tải lại |
| `components/ReadingPractice.tsx` | Học liệu mẫu, ghi/nghe lại/chọn file, multipart, trạng thái lỗi/xử lý/kết quả, hủy khi rời màn |
| `components/ReadingArt.tsx` | SVG phong cảnh và minh họa có nghĩa, dùng lại ở bài và trò chơi |
| `components/reading-types.ts` | DTO cho catalog/attempt/summary/game |
| `hooks/useAudioRecorder.ts` | Quyền micro, MediaRecorder, Blob/object URL, giới hạn, cleanup track |
| `hooks/useReadingAudio.ts` | Một nguồn âm đang phát, TTS Việt có kiểm tra hỗ trợ, tiếng con vật, effect/nhạc tự tạo, mute/volume |
| `hooks/useReadingActivity.ts` | Heartbeat START/PULSE/END theo hồ sơ, hiển thị trang và tương tác gần đây; thời gian tính ở server |

Chữ cái phân biệt tên chữ (`sampleText`, dùng khi ghi âm) với từ ví dụ (`exampleText`, nghe riêng). Khi bé học từ/câu, `text` là nội dung cần đọc. Máy chủ quyết định transcript/đối chiếu/lưu; client không dùng tên mẫu để tạo transcript. RequestId giữ cho retry cùng bản ghi; lỗi không thể đánh giá được hiển thị thân thiện, không chấm sai phát âm. Kết quả có màu cho từ khớp, thiếu, thừa, chưa khớp và raw transcript. Ngôn ngữ UI tránh gọi đây là điểm phát âm chuẩn.

Nghe mẫu ưu tiên bản thu local khớp nguyên văn trong `public/reading-samples/manifest.json`; hiện có 8 MP3 CC0, còn thiếu 117/125 văn bản mẫu/ví dụ. Nếu không có hoặc không phát được bản thu, thử giọng vi-VN trên thiết bị rồi báo rõ nếu chưa hỗ trợ; không chọn ngôn ngữ khác hoặc từ khác. Tiếng con vật có nguồn và giấy phép local riêng, luôn phân biệt với đọc tên. Nhạc nền chỉ bắt đầu khi chọn bật. Controller `audio/readingAudio.ts` chung có generation/owner để hủy cả âm đang chờ, quản lý native player cùng nguồn mẫu/nhạc; volume/mute tác động ngay, không để bản ghi và âm khác phát chồng. Bài giọng nói trong trò chơi chỉ sang câu bằng attempt thật còn hiệu lực của kết quả hiện tại.

Chặng 01/12 tăng các vùng chạm chính lên tối thiểu 44 px, làm tối chữ/nút để tăng tương phản và giữ màu pastel ở nền. Lỗi mạng/5xx khi mở lại trò chơi giữ phiên và có nút thử lại; chỉ bỏ phiên không tồn tại (404/410). Quyền micro còn chờ bị hủy khi tab ẩn, phản hồi request cũ không ảnh hưởng stream mới. Kiểm tra trình duyệt mới bao gồm phát local khi thiếu voice, hủy giữa các component và kiểm kích thước control ở 390 px.

Huy hiệu, sao, XP, level, bộ sưu tập, lịch sử và biểu đồ lấy từ backend theo hồ sơ. Dữ liệu chưa tải hiển thị “—”/loading/lỗi; không dùng số tiến độ minh họa. Góc ba mẹ phân biệt “Thời gian học đang hoạt động” (`studySeconds`, heartbeat server đo) và “Thời lượng bản ghi” (`recordedSeconds`, tổng độ dài audio), cùng chữ/từ đã luyện, chuỗi ngày, nhật ký phân trang và kết nối thống kê viết. Chỉ theo dõi thời gian trên trang học đọc đang hiển thị và có tương tác gần đây; không thưởng theo thời gian hoặc tự tăng đồng hồ client. Summary tải mới khi đổi màn; nút Làm mới lấy giá trị server hiện tại. Hoàn thành hoạt động không đồng nghĩa đạt chuẩn phát âm.

Giới hạn kiểm chứng: micro ảo trong automation chỉ kiểm tra API trình duyệt/lifecycle; vẫn cần thử micro vật lý, Safari/iOS, giọng TTS và khả năng nhận tiếng trẻ trên thiết bị đích. Không coi screenshot responsive hoặc transcript từ một audio thử là benchmark độ chính xác giáo dục.
