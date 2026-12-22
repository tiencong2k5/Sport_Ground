# Kiểm chứng bản tích hợp Gateway/Web

Mốc gốc `a580002`; các kết quả dưới đây thuộc bản mở rộng trên nhánh `codex/gateway-web-deploy`, không thay số đo lịch sử trong báo cáo INT1448.

Môi trường: Docker Compose project `sport-ground-web-integration`, hai PostgreSQL 17 mới, Gateway 8080, Vite 5173. Dữ liệu thử nằm trong volume riêng, không sử dụng DB Neon/monolith cũ. Không lưu mật khẩu, JWT hoặc báo cáo Newman thô vào Git.

| Kiểm tra | Kết quả quan sát |
| --- | --- |
| Build NestJS / Vite | Thành công |
| Owner standalone + regression | 36/36, gồm bỏ qua hold chưa có quote và replay projection |
| Booking unit/integration invariants | 30/30 |
| Gateway routing/error tests | 8/8 |
| Frontend unit tests | 19/19 |
| Vercel proxy local HTTP: multipart/binary, auth/query/status, no-store, path/config/size rejection | 3/3 |
| Railway IaC TypeScript với SDK thực | Compile thành công; chưa plan/apply trên tài khoản cloud |
| Docker build cả ba service | Thành công; cả ba service và hai DB healthy |
| `web-smoke.js`, toàn bộ request qua Gateway | 25 check HTTP: login 4 vai trò, catalog/me, quyền, giữ/trùng/giá, projection, duyệt, history, dashboard, complaint, thông báo, hủy |
| `web-concurrency-smoke.js` trên DB thật | Hai khách đồng thời: một 201, một 409; giải phóng lượt thắng |
| `web-fault-smoke.js` | Ba pha prepare/outage/recover thành công; giả lập mất kết nối chỉ trong test process, không tắt dịch vụ |
| Bù trừ trên DB thật | Quote lỗi: HOLD mới chuyển RELEASED; confirm lỗi hạ tầng: HOLD cũ giữ nguyên; sau phục hồi confirm thành PENDING |
| Projection replay | Sự kiện cũ và trùng trả `applied: false`; outbox gửi xong không còn pending trong lần kiểm tra |
| `web-completion-smoke.js` | 14 check: chặn hoàn tất sớm, COMPLETED sau giờ kết thúc, review đúng điều kiện/không trùng, doanh thu không mất khi hoàn tất |
| Booking Postman/Newman qua Gateway | 11 request / 22 assertion, không lỗi |
| Owner Postman/Newman qua Gateway | 5 request / 8 assertion, không lỗi; health đổi sang `/services/owner/health` trong collection tạm |
| Giao diện trên trình duyệt thật | Đăng ký khách, đăng nhập, mở sân demo, chọn 1 giờ/120.000đ, giữ 5 phút, xác nhận; UI báo đơn chờ chủ sân duyệt |

Completion smoke chỉnh thời gian của fixture tại **Booking DB** để mô phỏng đã chơi xong; mọi thao tác hoàn tất/review vẫn đi qua Gateway. Đây không phải phép đo thời gian chờ thực tế. Fault smoke dùng OwnerClient trỏ cổng không phục vụ trong tiến trình thử; test Gateway 503/504 có upstream giả trong bộ unit. Chưa diễn tập tắt dịch vụ production.

Tái hiện với demo stack riêng: truyền `ALLOW_WEB_SMOKE=1`, `WEB_DEMO_PASSWORD` qua environment cho container Booking và chạy các script trong `services/booking-service/scripts`. Fault smoke chạy ba lần theo thứ tự `prepare`, `outage`, `recover`. Không chạy các script tạo fixture trên dữ liệu production.

## Kết quả Railway thực tế

Project `d1bf8ca1-3cdd-45c9-ae7b-4a96de932527`, environment `production`; Gateway `https://gateway-production-3152fd7b.up.railway.app`. Cả năm thành phần SUCCESS; hai DB PostgreSQL 17.12; Owner/Booking không có public domain, hai DB không có TCP proxy công khai. Config plan sau apply không có drift.

Lần kiểm tra Gateway đầu tiên: `test/cloud-gateway-smoke.cjs` đạt **14/14 check HTTP**, gồm health, catalog rỗng, API nội bộ 404, thiếu JWT 401, đăng ký/login CUSTOMER, session Owner, danh sách Booking, chặn quyền Owner/Admin 403, yêu cầu giữ mã sân không tồn tại 404. Đây là trước khi nạp dữ liệu demo. Owner deployment `fc10215d-e368-4259-bc82-e7161fded7ce` chạy commit `3ffebae` có bản sửa hold chưa có quote.

## Kết quả Vercel và dữ liệu demo

Đã merge `0dbfde8`, domain `https://sport-ground-six.vercel.app`. Đã đổi shared `FRONTEND_ORIGIN` Railway sang domain này và redeploy Owner/Gateway. Header `Access-Control-Allow-Origin` qua Gateway trả đúng origin Vercel. Catalog và login qua `/api/v1` trên Vercel trả JSON thành công.

Đã nạp 4 tài khoản demo (Owner, hai Customer, Admin), cụm/sân demo tại Hà Nội, mở 06:00–22:00, 120.000đ/giờ. Mật khẩu ngẫu nhiên nằm trong tệp riêng có ACL giới hạn trên máy triển khai. Đã khôi phục migration pre-deploy, bỏ biến seed tạm; khóa SSH tạm không dùng được đã được thu hồi và xóa tệp. Không mở public TCP proxy cho DB.

`web-smoke.js`: **25/25 check đạt**, với `BASE_URL` là Vercel, `SERVICE_HEALTH_BASE_URL` là Gateway. Các API nghiệp vụ đi qua Vercel → Gateway → dịch vụ, health dịch vụ đi qua Gateway. Bao gồm đăng nhập 4 vai trò, phân quyền, chống trùng, snapshot giá, projection lịch, chủ sân duyệt, lịch sử, dashboard/doanh thu, complaint/thông báo và hủy đơn. `web-concurrency-smoke.js` qua Vercel: hai khách cùng giờ trả một 201 và một 409; giải phóng lượt giữ thắng. Không thấy `projection_deferred` trong log Booking của lần kiểm tra.

Trình duyệt thật trên domain Vercel: đăng ký khách QA, mở sân demo, chọn một giờ, giữ chỗ với đếm ngược 5 phút và giá 120.000đ, gửi đơn thành công, nhìn thấy đơn trong lịch sử ở trạng thái chờ. Đơn UI `BK-MXXZK67Z-AFA0BC` sau đó được Owner duyệt thành CONFIRMED qua API. Không ghi JWT/mật khẩu vào Git.

Chưa kiểm chứng: upload Cloudinary/email Resend khi chưa có cấu hình; mọi trang và mọi trình duyệt/responsive; toàn bộ race giữa bảo trì Owner và xác nhận Booking; di chuyển dữ liệu cũ; tải lớn/nhiều replica. Lịch/dashboard dùng projection có thể trễ, nguồn chuẩn chống trùng vẫn tại Booking.
