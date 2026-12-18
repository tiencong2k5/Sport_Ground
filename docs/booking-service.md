# Dịch vụ Đặt sân, API Gateway và Docker Compose (phần của Long)

## 1. Phạm vi

| Thành phần | Thư mục | Trách nhiệm |
|---|---|---|
| **Dịch vụ Đặt sân** | `services/booking-service` | Giữ chỗ 5 phút, xác nhận đơn, lịch sử, hủy đơn, chủ sân duyệt/từ chối. **Chịu trách nhiệm kiểm tra trùng giờ và vòng đời (trạng thái) đơn.** |
| **API Gateway** | `services/gateway` | Điểm vào duy nhất (cổng 8080). Chỉ định tuyến và áp chính sách chung, không chứa luật nghiệp vụ. |
| **Docker Compose** | `docker-compose.yml` | Chạy cả hệ thống bằng một lệnh: Gateway, Đặt sân + DB, Chủ sân + DB, dữ liệu mẫu. |

Dịch vụ Chủ sân (cụm sân, sân, giờ mở cửa, giá, khóa bảo trì) là phần của Tuyến: `be/src/owner/standalone`, xem `docs/owner-service.md`.

### Sơ đồ

```
                 Khách / Chủ sân (Postman, giao diện web)
                               │
                               ▼
                 ┌───────────────────────────┐
                 │   API Gateway  :8080      │  JWT, giới hạn tần suất, CORS,
                 │   (services/gateway)      │  X-Request-Id, timeout 8s
                 └─────┬───────────────┬─────┘
   /api/v1/bookings/** │               │ /api/v1/owner/** (trừ owner/bookings)
   /api/v1/owner/bookings/**           │
                       ▼               ▼
        ┌──────────────────────┐   ┌──────────────────────┐
        │ Đặt sân  :3013       │──▶│ Chủ sân  :3012       │
        │ (Long)               │HTTP│ (Tuyến)              │
        │ timeout 1,5s, thử lại │   │ /internal/... (không │
        │ 2 lần, circuit breaker│   │  mở qua Gateway)     │
        └──────────┬───────────┘   └──────────┬───────────┘
                   ▼                          ▼
          booking-db (riêng)          owner-db (riêng)
```

### Vì sao chia như vậy

- **Đặt sân** thay đổi liên tục (mỗi lượt giữ chỗ, mỗi đơn) và cần chống trùng chặt chẽ bằng transaction. **Chủ sân** là dữ liệu cấu hình, ít thay đổi (sân, giờ, giá).
- Hai phần do hai người khác nhau phát triển. Tách ra thì mỗi người sở hữu mã nguồn và DB của mình.
- Ranh giới rõ: Đặt sân **không đọc DB Chủ sân**. Nó chỉ hỏi qua API "sân có phục vụ khung giờ này không, giá bao nhiêu" và "người này có sở hữu sân không".

## 2. Dữ liệu riêng của Đặt sân

DB `sport_ground_booking` (PostgreSQL). Bảng được tạo tự động khi dịch vụ khởi động (`src/sql/001_init.sql`):

| Bảng | Nội dung |
|---|---|
| `bookings` | Đơn và lượt giữ chỗ: sân, giờ, trạng thái, giá (lấy từ Chủ sân), thông tin liên hệ |
| `booking_status_history` | Mỗi lần đổi trạng thái: từ, sang, ai đổi, lý do |

Không có bảng người dùng, sân hay giá: người dùng lấy từ JWT (`sub`), sân và giá lấy từ dịch vụ Chủ sân.

Vòng đời đơn:

```
HOLD ──gửi form──▶ PENDING ──chủ sân duyệt──▶ CONFIRMED ──khách hủy (≥2h)──▶ CANCELLED
 │                   │ └──chủ sân từ chối──▶ REJECTED
 │                   └──khách hủy──▶ CANCELLED
 ├──hết 5 phút──▶ EXPIRED
 └──bỏ giữ / chọn khung khác / hoàn tác──▶ RELEASED
```

## 3. Quy tắc nghiệp vụ

| # | Quy tắc | Ở đâu | Lỗi trả về |
|---|---|---|---|
| QT1 | Mỗi đơn tối đa 4 khung giờ liên tiếp | `policy.js` `assertSlotCount` | 422 `TOO_MANY_SLOTS` |
| QT2 | Giữ chỗ 5 phút; quá hạn thì không gửi form được | `booking-service.js` `confirmHold` | 410 `HOLD_EXPIRED` |
| QT3 | Một sân không có 2 đơn trùng giờ (2 lớp: kiểm tra trong transaction SERIALIZABLE + exclusion constraint `bookings_no_overlap`) | `hold`, `001_init.sql` | 409 `SLOT_TAKEN` |
| QT4 | Khách hủy: đơn PENDING trước giờ chơi; đơn CONFIRMED trước ít nhất 2 giờ | `policy.js` `cancelBlockedReason` | 422 `CANCEL_NOT_ALLOWED` |
| QT5 | Chỉ chủ của sân mới duyệt/từ chối, và chỉ đơn PENDING chưa quá giờ | `ownerDecide` + hỏi Chủ sân | 404 / 409 `INVALID_STATUS` |
| QT6 | Không đặt giờ đã qua | `policy.js` `parseHoldInput` | 422 `PAST_SLOT` |
| QT7 | Mỗi khách chỉ giữ 1 chỗ tại một thời điểm | đầu hàm `hold` | (chỗ cũ tự trả) |
| QT8 | Sân phải mở cửa, đúng khung, không bảo trì (Chủ sân quyết định) | Chủ sân `operational-quote` | 409 `FIELD_UNAVAILABLE` |

## 4. API (tất cả dưới `/api/v1`, đặc tả đầy đủ trong `services/booking-service/openapi.json`)

| Method | Đường dẫn | Ai gọi | Thành công |
|---|---|---|---|
| GET | `/health` | Vận hành | 200 / 503 |
| GET | `/openapi.json` | Vận hành | 200 |
| POST | `/bookings/holds` | Khách | 201 HOLD |
| POST | `/bookings/holds/{id}/confirm` | Khách | 200 PENDING |
| DELETE | `/bookings/holds/{id}` | Khách | 204 |
| GET | `/bookings?scope=&status=&page=&limit=` | Khách | 200 |
| GET | `/bookings/{id}` | Khách | 200 (kèm lịch sử trạng thái) |
| PATCH | `/bookings/{id}/cancel` | Khách | 200 CANCELLED |
| GET | `/owner/bookings` | Giao diện chủ sân | 200 |
| PATCH | `/owner/bookings/{id}/confirm` | Giao diện chủ sân | 200 CONFIRMED |
| PATCH | `/owner/bookings/{id}/reject` | Giao diện chủ sân | 200 REJECTED |

**Bàn giao cho Tuyến (giao diện chủ sân):** khi bấm duyệt hoặc từ chối, giao diện gọi `PATCH /api/v1/owner/bookings/{id}/confirm|reject` **qua Gateway** với token của chủ sân. Đặt sân tự hỏi dịch vụ Chủ sân để kiểm tra quyền sở hữu sân; giao diện không ghi trực tiếp vào dữ liệu đơn.

### Hợp đồng giữa Đặt sân và Chủ sân (đã chốt theo `docs/owner-service.md`)

| Đặt sân gọi | Mục đích | Xử lý kết quả |
|---|---|---|
| `GET /internal/owner/fields/{fieldId}/operational-quote?startAt&endAt` + header `X-Owner-Service-Token` | Sân có phục vụ khung giờ không, khung bao nhiêu phút, giá bao nhiêu | 200 → dùng giá; 404 → 404; 409 → 409 `FIELD_UNAVAILABLE`; 401 → 502 (sai cấu hình token) |
| `GET /owner/fields/{fieldId}` + token chủ sân | Người gọi có sở hữu sân không | 200 → được; 404 → coi như không có đơn; 403 → 403 |
| `GET /owner/venues` + token chủ sân | Danh sách sân của chủ (để liệt kê đơn) | |

## 5. Giao tiếp tin cậy và xử lý lỗi

| Yêu cầu của đề | Cách làm | Mã |
|---|---|---|
| Timeout mọi lời gọi | Mỗi lần gọi Chủ sân tối đa `OWNER_TIMEOUT_MS` (1500 ms). Gateway chờ dịch vụ tối đa 8000 ms | `owner-client.js`, `gateway/src/app.js` |
| Quy tắc thử lại | Chỉ thử lại lời gọi **GET** (đọc, an toàn khi lặp), tối đa 2 lần, chờ 200 rồi 400 ms, **chỉ khi lỗi hạ tầng** (mất kết nối, timeout, 502/503/504). **Không** thử lại lỗi 4xx và **không** thử lại thao tác ghi | `owner-client.js` |
| Phân biệt lỗi | 4xx = lỗi nghiệp vụ (giữ nguyên ý nghĩa); 503 = không kết nối được; 504 = quá thời gian; 502 = bên kia lỗi nội bộ hoặc sai token | `owner-client.js` |
| Địa chỉ từ biến môi trường | `OWNER_SERVICE_URL`, `BOOKING_SERVICE_URL`, `BOOKING_DATABASE_URL` | `config.js`, `docker-compose.yml` |
| `/health` | Gateway `/health`; Đặt sân `/api/v1/health` (kiểm tra DB, kèm trạng thái circuit breaker) | |
| Circuit breaker (điểm cộng) | Sau 5 lỗi hạ tầng liên tiếp thì mở mạch 10 giây: trả 503 ngay, không gọi sang. Sau đó cho 1 lời gọi thử | `circuit-breaker.js` |
| JWT tại Gateway (điểm cộng) | Gateway kiểm tra chữ ký và hạn token trước khi chuyển tiếp | `gateway/src/app.js` |

### Luồng nhiều bước có hoàn tác: giữ chỗ (`hold`)

1. **Đặt sân** giữ khung giờ trong DB của mình (trạng thái HOLD). Chống trùng diễn ra ở bước này.
2. **Chủ sân** kiểm tra sân mở cửa, không bảo trì, rồi tính giá.
3. **Đặt sân** ghi giá vào chỗ giữ → trả 201.

Nếu bước 2 lỗi (Chủ sân tắt, chậm, hoặc từ chối), Đặt sân **hoàn tác bước 1** (chuyển chỗ giữ sang RELEASED) rồi trả lỗi tương ứng. Nhờ vậy không còn chỗ giữ "mồ côi" chặn khung giờ của người khác. Nếu chính bước hoàn tác cũng lỗi, chỗ giữ vẫn tự hết hạn sau 5 phút (lưới an toàn cuối).

Khi **gửi form** (`confirm`), Đặt sân hỏi lại Chủ sân, vì trong 5 phút chủ sân có thể vừa khóa bảo trì. Nếu Chủ sân không khả dụng thì **không đổi gì**: giữ nguyên HOLD, trả 503 để khách thử lại khi còn hạn.

## 6. Chạy hệ thống

Cần Docker Desktop.

```powershell
docker compose up --build
```

- Gateway: <http://localhost:8080/health>
- Health từng dịch vụ qua Gateway: `/services/booking/health`, `/services/owner/health`
- OpenAPI qua Gateway: `/services/booking/openapi.json`, `/services/owner/openapi.json`
- Service `owner-seed` tự tạo dữ liệu mẫu: chủ sân `a0000000-...-0001`, sân `a0000000-...-0007` mở 06:00–22:00, giá 120.000 đ/giờ.

Lệnh dừng: `docker compose down` (giữ dữ liệu) hoặc `docker compose down -v` (xóa dữ liệu).

### Postman

Nhập `postman/booking-service.postman_collection.json`, rồi bấm **Run collection**. Token khách và chủ sân được tạo tự động từ biến `jwtSecret` (trùng `JWT_SECRET` trong compose). Mọi yêu cầu đều đi qua Gateway.

- **5 yêu cầu chính của Long:** L1 health, L2 giữ chỗ (luồng Đặt sân → Chủ sân), L3 giữ trùng → 409, L4 gửi form → PENDING, L5 chủ sân duyệt → CONFIRMED.
- **Bổ sung:** L6 quá 4 khung → 422, L7 ngoài giờ → 409, L8 không token → 401 tại Gateway, L9 lịch sử, L10 hủy, L11 hủy lại → 409.

Chạy bằng dòng lệnh:

```powershell
npx newman run postman/booking-service.postman_collection.json
```

## 7. Thử nghiệm lỗi: dịch vụ Chủ sân ngừng chạy

Script: `services/booking-service/scripts/experiment-owner-down.js`. Script gửi 20 yêu cầu giữ chỗ qua Gateway (20 khung giờ khác nhau) trong lúc Chủ sân tắt. Sau đó đo mã trả về, thời gian, số chỗ giữ mồ côi còn trong DB, và sau khi Chủ sân chạy lại thì có khung nào bị khóa oan không.

So sánh 2 chế độ bằng biến `BOOKING_RESILIENCE_MODE`:
- `naive` = **trước** khi xử lý: không timeout, không thử lại, không hoàn tác, không phân loại lỗi.
- `safe` = **sau** khi xử lý.

```powershell
# Trước khi xử lý
$env:BOOKING_RESILIENCE_MODE="naive"; docker compose up -d --build
docker compose stop owner-service
docker compose exec -e BASE_URL=http://gateway:8080 booking-service node scripts/experiment-owner-down.js
docker compose start owner-service
docker compose exec -e BASE_URL=http://gateway:8080 -e PHASE=verify booking-service node scripts/experiment-owner-down.js

# Sau khi xử lý
$env:BOOKING_RESILIENCE_MODE="safe"; docker compose up -d
# ...lặp lại 4 lệnh trên
```

### Kết quả đo (18/12/2026)

Đo trên laptop **chạy trực tiếp bằng Node, chưa qua Docker**. Đi qua Gateway, Chủ sân và Đặt sân dùng PostgreSQL 17 cục bộ, 20 yêu cầu mỗi lần. Khi demo, cần chạy lại bằng Docker theo các lệnh trên và cập nhật số liệu.

| Chỉ số | Trước (`naive`) | Sau (`safe`) |
|---|---|---|
| Mã trả về khi Chủ sân tắt | 20 × **500** (lỗi khó hiểu) | 20 × **503** `OWNER_UNAVAILABLE` |
| Thời gian phản hồi trung bình / lớn nhất | 19 ms / 118 ms | 173 ms / 747 ms (5 yêu cầu đầu có thử lại; từ yêu cầu thứ 6 circuit breaker mở nên trả ngay) |
| Chỗ giữ mồ côi còn trong DB | **20** | **0** |
| Sau khi Chủ sân chạy lại: khung đặt được / bị khóa oan | 0 / **20** (bị khóa tới 5 phút) | **20** / 0 |
| Chủ sân bấm duyệt đơn khi Chủ sân tắt | — | 503 sau 0,6 s, đơn **giữ nguyên PENDING** |

Kết luận: khi Chủ sân ngừng chạy, hệ thống **không tạo đơn hay chỗ giữ lỗi**. Khách nhận lỗi 503 rõ ràng, và Chủ sân chạy lại là đặt được ngay.

## 8. Kiểm thử tự động

```powershell
cd services/booking-service; npm install; npm test   # 22 ca: quy tắc nghiệp vụ, timeout/retry/breaker
cd services/gateway; npm install; npm test           # 7 ca: định tuyến, 401, chặn /internal, 503, 504
```

## 9. Hạn chế

- Token demo được tạo bằng `scripts/demo-tokens.js` hoặc script trong Postman. Hệ thống tách ra chưa có dịch vụ đăng nhập riêng; JWT dùng chung bí mật `JWT_SECRET` với Gateway và Chủ sân.
- Thao tác ghi (tạo giữ chỗ) không thử lại vì chưa có idempotency key.
- Giới hạn tần suất của Gateway lưu trong bộ nhớ, chỉ đúng khi chạy 1 bản Gateway.
- Ứng dụng web cũ (`be/`, `fe/`) vẫn còn API đặt sân cũ. Giao diện khách chưa chuyển sang gọi qua Gateway.
