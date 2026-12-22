# Tích hợp giao diện qua Gateway và triển khai

## Phạm vi đối chiếu báo cáo

Mốc báo cáo INT1448 là Booking `a580002`, Owner `f927580`, giao diện nền `8aecf50`. Bản này mở rộng việc nối toàn bộ giao diện hiện có; không thay số đo hoặc kết luận của bản báo cáo gốc.

| Yêu cầu trong báo cáo | Cách giữ trong bản tích hợp |
| --- | --- |
| Hai dịch vụ nghiệp vụ | Owner quản lý sân, giờ hoạt động, giá; Booking quản lý giữ chỗ, đơn, trạng thái và chống trùng |
| Mỗi dịch vụ một PostgreSQL | `OWNER_DATABASE_URL` và `BOOKING_DATABASE_URL` khác nhau; không truy vấn chéo DB |
| Gateway chỉ định tuyến, chính sách chung | Không tính giá, tạo đơn hoặc quyết định chuyển trạng thái tại Gateway/Vercel |
| Chống trùng tại Booking | Transaction Serializable và PostgreSQL exclusion constraint của nhánh Booking được giữ |
| Giữ chỗ 5 phút | HOLD → lấy operational quote Owner → lưu giá; lỗi quote hoặc lưu snapshot được bù trừ sang RELEASED |
| Xử lý sự cố Owner | Timeout 1.500 ms/lần; GET retry 2 lần, chờ 200/400 ms; breaker 5 lỗi/10 giây; Gateway 8 giây |
| Xác nhận khi Owner lỗi | Giữ HOLD khi lỗi hạ tầng; lỗi nghiệp vụ có thể giải phóng HOLD; giá/version đổi trả 409 để khách chọn lại |

Auth, danh mục công khai, admin, khiếu nại, đánh giá và thông báo chạy cùng tiến trình Owner và dùng dữ liệu Owner. Đây là các mô-đun hỗ trợ của ứng dụng hiện có, không phải dịch vụ nghiệp vụ thứ ba.

Các phần **bổ sung sau báo cáo**: xác thực lại phiên tại Owner cho Booking, snapshot sân/giá, trạng thái COMPLETED, outbox và bản sao đọc phục vụ giao diện, cấu hình cloud và các kịch bản QA mới. Khi cập nhật báo cáo, mô tả chúng trong phần triển khai mở rộng, không trình bày như đã có ở mốc gốc.

```mermaid
flowchart LR
  UI[React trên Vercel] --> Proxy[Proxy /api/v1]
  Proxy --> G[Gateway trên Railway]
  G --> O[Owner và các mô-đun hỗ trợ]
  G --> B[Booking]
  B -->|HTTP nội bộ: session / quote / projection| O
  O --> OD[(Owner PostgreSQL)]
  B --> BD[(Booking PostgreSQL và outbox)]
```

## Đường dẫn và tính nhất quán

| Nhóm đường dẫn công khai | Đích |
| --- | --- |
| `/api/v1/bookings/**`, `/api/v1/owner/bookings/**` | Booking |
| `/api/v1/auth/**`, `/fields/**`, `/owner/**` còn lại | Owner |
| `/api/v1/admin/**`, `/reviews/**`, `/complaints/**`, `/notifications/**` | Owner |
| `/api/v1/internal/**` | Gateway trả 404 |
| `/services/owner/health`, `/services/owner/openapi.json` | Health/OpenAPI Owner |
| `/services/booking/health`, `/services/booking/openapi.json` | Health/OpenAPI Booking |

Booking là nguồn chuẩn của đơn và khoảng giờ đã chiếm. Trigger ghi outbox cùng transaction với thay đổi đơn; worker gửi bản sao qua HTTP có service token. Owner lưu bản sao đọc trong các bảng Booking/BookingHold/BookingSlot hiện hữu để dùng lại dashboard, lịch, doanh thu, review và complaint. Cursor và transaction lock bỏ qua sự kiện trùng/cũ. Route ghi đơn cũ bị chặn tại Owner; tạo bảo trì không được tự từ chối đơn ở bản sao.

Đồng bộ là **eventual consistency**: lịch/dashboard có thể chậm so với Booking khi có backlog hoặc Owner lỗi. Mutation chỉ chờ tối đa 250 ms cho projection, worker tiếp tục gửi lại nền mỗi giây. Booking vẫn quyết định cuối cùng khi giữ chỗ và trả 409 khi trùng. Kiểm tra log `projection_deferred` và số sự kiện `delivered_at IS NULL` tại Booking để phát hiện backlog; không coi lịch đọc là khóa giao dịch.

Giới hạn cần nêu trong báo cáo: chưa có giao dịch phân tán nguyên tử giữa tạo bảo trì/đổi giờ Owner và một lượt xác nhận đang chạy ở Booking; không tuyên bố đã giải quyết mọi race giữa hai miền. POST mutation không tự retry khi gặp lỗi mạng; người dùng kiểm tra lịch sử trước khi thao tác lại. Rate limit Gateway hiện theo IP kết nối; khi chạy sau proxy cần theo dõi tổng lưu lượng và cấu hình giới hạn phù hợp, chưa có rate limit phân tán giữa nhiều replica.

## Chạy cục bộ

1. Dùng Docker Desktop và Node.js 22 trở lên. Tạo tệp môi trường riêng, Git bỏ qua, đặt `JWT_SECRET`, `OWNER_SERVICE_TOKEN`, hai mật khẩu DB bằng giá trị ngẫu nhiên; thêm `WEB_DEMO_PASSWORD` nếu cần tài khoản mẫu (12–72 byte, không commit).
2. Chạy `docker compose --env-file <tệp-riêng> up -d --build`. Migration/seed là job chạy một lần, thoát 0 là bình thường. Chờ `/services/owner/health` và `/services/booking/health` qua `http://localhost:8080` trả 200.
3. Chạy `npm --prefix fe ci`, rồi `npm --prefix fe run dev`. Vite chuyển `/api` tới Gateway 8080. Có thể đổi cổng đích bằng `GATEWAY_URL`.
4. Nếu bật mật khẩu demo: `customer@sportground.test`, `customer2@sportground.test`, `owner@sportground.test`, `admin@sportground.test` dùng mật khẩu từ tệp riêng. Seed không đặt lại mật khẩu tài khoản đã dùng được. Nếu không đặt mật khẩu, các tài khoản mẫu không đăng nhập được; đăng ký khách mới trên giao diện.

Profile Owner tối thiểu của báo cáo vẫn chạy bằng `docker-compose.owner.yml`, với command riêng trỏ `owner/standalone/main.js`.

## Railway

Cấu hình hiện hành nằm tại `.railway/railway.ts`, SDK được khóa phiên bản trong package-lock. Railway chuyển cấu hình mới sang IaC; tham khảo [quy trình IaC chính thức](https://docs.railway.com/infrastructure-as-code). Ba service dùng Dockerfile đã chạy thử cục bộ.

Sau khi đăng nhập Railway, chọn một project/environment riêng cho bản này; chạy `npm ci`, `npm run check:railway`, `railway link`, rồi `railway config plan`. Cấu hình tạo `owner`, `booking`, `gateway`, `owner-db`, `booking-db` từ nhánh `codex/gateway-web-deploy`. Kiểm tra plan không xóa hoặc thay tài nguyên ngoài phạm vi; sau đó `railway config apply`. Nếu dùng project hiện có, phải import và đối chiếu cấu hình hiện tại trước khi áp dụng để giữ đủ tài nguyên.

Thiết lập shared variable `FRONTEND_ORIGIN` bằng origin production Vercel. Secret JWT và service token được Railway sinh cho Owner, Booking/Gateway tham chiếu cùng giá trị; không đưa secret vào Git. Cấu hình giữ hai DB riêng và các cổng 3012/3013/8080. Chỉ tạo public domain cho **gateway**, target port 8080. Owner/Booking dùng [private networking](https://docs.railway.com/networking/private-networking), cùng project/environment.

Owner chạy Prisma migrate trước deploy; Booking chạy SQL migration khi khởi động. Không tự nối DB monolith/Neon cũ vào bản này. Nếu cần dữ liệu cũ, lập bước chuyển dữ liệu và ánh xạ UUID trước; migration schema không tự chuyển dữ liệu giữa các DB.

Cấu hình khóa image PostgreSQL 17 và `PGDATA=/var/lib/postgresql/data/pgdata17`. Railway có thể khởi tạo thư mục mặc định bằng PostgreSQL 18 trước khi áp image tùy chọn; cluster 17 dùng thư mục riêng trên volume để tránh lỗi khác phiên bản. Không đổi PGDATA của một DB đã có dữ liệu để xử lý nâng cấp: phải sao lưu và có quy trình chuyển dữ liệu phù hợp.

Không tự seed tài khoản demo lên production. Với môi trường demo riêng, có thể chạy `dist/be/src/integration/seed-web-demo.js` trong container Owner sau khi đặt rõ `OWNER_ALLOW_DEMO_FIXTURE=1` và mật khẩu demo riêng trong môi trường chạy job.

Upload ảnh cần `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` trên Owner. Email cần `RESEND_API_KEY`, `EMAIL_FROM`. Chưa cấu hình thì upload ảnh báo chưa sẵn sàng, email tắt; không coi hai tích hợp ngoài này đã được nghiệm thu. Không đưa các khóa này sang frontend.

## Vercel

Import repo, chọn nhánh `codex/gateway-web-deploy`, **Root Directory là thư mục gốc repo `.`**, Framework Preset Other. `vercel.json` gốc cài/build `fe`, xuất `fe/dist`, đồng thời đóng gói `api/[...path].js` thành Node Function. Không chọn riêng `fe`, vì sẽ bỏ mất proxy API.

Đặt biến server-only `GATEWAY_URL=https://<public-domain-gateway>` cho đúng environment Vercel rồi deploy. Không thêm `/api/v1` vào giá trị. Frontend gọi cùng origin `/api/v1`, proxy chuyển nguyên body/query/bearer tới Gateway cố định, không cache. Proxy giới hạn body 4 MiB; file ảnh và multipart overhead phải nằm trong giới hạn này. Xem [Node.js Functions](https://vercel.com/docs/functions/runtimes/node-js) cho runtime.

Sau khi có domain Vercel, cập nhật `FRONTEND_ORIGIN` Railway và redeploy Owner/Gateway nếu giá trị đổi. Kiểm tra đăng ký/đăng nhập, danh mục/lịch sân, giữ-xác nhận-hủy, Owner duyệt/từ chối/hoàn tất, dashboard, review và complaint bằng tài khoản thử riêng trên bản cloud. Health nội bộ chỉ là điều kiện cần; không thay cho kiểm tra qua Vercel.

## Kiểm chứng và trạng thái triển khai

Kết quả đã thực hiện được ghi tại [QA tích hợp](qa/gateway-web-verification.md). Báo cáo QA phân biệt test đơn vị, HTTP trên hai DB thật và test giao diện, cùng các giới hạn chưa kiểm tra.

Railway đã triển khai tại [project SportGround](https://railway.com/project/d1bf8ca1-3cdd-45c9-ae7b-4a96de932527), environment `production`, trong workspace `tuyennq277's Projects`. Gateway: [gateway-production-3152fd7b.up.railway.app](https://gateway-production-3152fd7b.up.railway.app/health). Owner, Booking, Gateway và hai DB đều SUCCESS; health của hai dịch vụ qua Gateway trả 200. Hai DB chạy PostgreSQL 17.12. Owner/Booking không có public domain, DB không có public TCP proxy.

Giao diện đã chạy tại [sport-ground-six.vercel.app](https://sport-ground-six.vercel.app). Đã kéo và merge fast-forward commit `0dbfde8` sửa định tuyến `/api/v1/*` vào proxy Vercel. Shared `FRONTEND_ORIGIN` Railway là `https://sport-ground-six.vercel.app`; Owner/Gateway đã redeploy và CORS trả đúng origin này.

Theo yêu cầu hoàn tất demo, cloud đã có một cụm sân và sân Bóng đá 5 tại Hà Nội, mở 06:00–22:00 cả tuần, giá 120.000đ/giờ. Có `owner@sportground.test`, `customer@sportground.test`, `customer2@sportground.test`, `admin@sportground.test`. Mật khẩu ngẫu nhiên được lưu trong tệp riêng trên máy triển khai, không nằm trong Git. Chưa chuyển dữ liệu monolith/Neon cũ.

Seed chạy một lần bằng job pre-deploy riêng, sau khi các migration đã có sẵn. Sau khi nạp thành công, đã khôi phục pre-deploy về Prisma migrate và bỏ hai biến seed tạm khỏi Owner. Không bật seed trong cấu hình triển khai thường xuyên. Không dùng chuỗi ghép lệnh làm bằng chứng job seed đã chạy: kiểm tra log seed và đăng nhập tài khoản demo thực tế.

Đã đạt 25 bước smoke: health qua Gateway, các API nghiệp vụ qua Vercel; thêm bài kiểm tra hai khách tranh cùng giờ trả 201/409. Kiểm thử trình duyệt trên domain Vercel: đăng ký khách, xem sân, giữ 5 phút, xác nhận đơn 120.000đ; Owner duyệt đơn qua API và khách thấy trạng thái xác nhận. Xem chi tiết tại QA. CLI Railway đã được người dùng cho phép trong đúng workspace; không cần gửi token/mật khẩu vào hội thoại.
