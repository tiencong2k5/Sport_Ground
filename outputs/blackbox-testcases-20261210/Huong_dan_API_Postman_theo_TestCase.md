# Hướng dẫn kiểm thử API bằng Postman theo Test Case

Tài liệu đối chiếu 48 test case trong workbook với route hiện có và ID trong `database/seeds/neon_seed_sport_booking.sql`. Chỉ chạy trên local/QA, không gửi request ghi dữ liệu lên production.

## 1. Environment Postman

Tạo biến: `baseUrl=http://localhost:3000/api/v1`, `customerToken`, `customer2Token`, `ownerToken`, `owner2Token`, `adminToken`. Request cần đăng nhập đặt header `Authorization: Bearer {{customerToken}}` (đổi token theo vai trò) và `Content-Type: application/json` cho JSON. Prefix `/api/v1` được đặt trong `be/src/main.ts`.

ID seed:

| Biến | ID và mô tả |
|---|---|
| `venue1` | `50000000-0000-4000-8000-000000000001` An Sport Center, Owner1 APPROVED |
| `venue2` | `50000000-0000-4000-8000-000000000002` Binh Minh Pickleball, Owner2 PENDING |
| `field1` | `60000000-0000-4000-8000-000000000001` Bóng đá 1, venue1 |
| `field2` | `60000000-0000-4000-8000-000000000002` Bóng đá 2, venue1 |
| `field3` | `60000000-0000-4000-8000-000000000003` Cầu lông 1, venue1 |
| `field4` | `60000000-0000-4000-8000-000000000004` Pickleball, venue2 PENDING |
| `booking1` | `a0000000-0000-4000-8000-000000000001` COMPLETED, đã có review |
| `booking2` | `a0000000-0000-4000-8000-000000000002` CONFIRMED, field1 ngày +1, 17:00–19:00 |
| `booking3` | `a0000000-0000-4000-8000-000000000003` PENDING, field3 ngày +2, 09:00–10:00 |
| `booking4` | `a0000000-0000-4000-8000-000000000004` CANCELLED, field4 |
| `hold1` | `b0000000-0000-4000-8000-000000000001` ACTIVE field2 ngày +4, 13:00–14:00; hết hạn 5 phút sau seed |

**Lưu ý quan trọng:** passwordHash của toàn bộ tài khoản seed là literal `REPLACE_WITH_BCRYPT_HASH`, nên không thể đăng nhập bằng email seed cho tới khi thay bằng bcrypt hash hợp lệ trong DB QA. Tạo Customer bằng API đăng ký để lấy token; Owner/Admin cần credential hợp lệ và role/application tương ứng. Không ghi token thật vào tài liệu.

Ngày booking seed tính từ `CURRENT_TIMESTAMP` lúc chạy SQL, vì vậy chạy seed gần thời điểm test, dùng múi giờ Việt Nam `+07:00`. Sân mở 06:00–23:00 cả tuần; field1 giá 300.000đ/giờ 06–17h và 450.000đ 17–23h; field2 500.000đ, field3 100.000đ, field4 180.000đ. CourtBlock seed nằm ở field2 ngày +3, 08:00–10:00. Field4 không được public do venue đang PENDING.

## 2. Auth – AUTH-01…AUTH-06

| TC | Request | Body/thao tác và expected |
|---|---|---|
| AUTH-01 | `POST {{baseUrl}}/auth/register` | `{"email":"qa-<duynhat>@example.test","name":"QA Customer","phone":"0912345678","password":"TestPass123"}`. Email mới; mong đợi 201, session/token. Lưu accessToken thành `customerToken`. |
| AUTH-02 | `POST /auth/register` | Thử riêng từng body: bỏ email; hoặc phone `123`; hoặc password `abc`. Mong đợi 400, không tạo user. |
| AUTH-03 | `POST /auth/register` | Gửi lại email AUTH-01. Mong đợi 409. |
| AUTH-04 | `POST /auth/login` | `{"email":"<email AUTH-01>","password":"TestPass123"}`. Code hiện tại trả 201 với accessToken/refreshToken/user/roles. |
| AUTH-05 | `POST /auth/login` | Email tồn tại, password sai. Mong đợi 401 và không có token. |
| AUTH-06 | `GET /auth/me` hoặc `GET /bookings` | Không gửi Authorization. Mong đợi 401. |

## 3. Danh sách/tìm sân – FIELD-01…FIELD-04

| TC | Request | Điều kiện/expected |
|---|---|---|
| FIELD-01 | `GET {{baseUrl}}/fields` | Public. Mong đợi 200 và các sân thuộc cụm ACTIVE (seed thường có field1–3). |
| FIELD-02 | `GET {{baseUrl}}/fields/search?sportType=Bong%20da%20mini&area=Cau%20Giay` | Public. Mong đợi 200, sân khớp môn và khu vực. Seed tên môn là `Bong da mini`; khi chạy có thể URL-encode ký tự tiếng Việt chính xác. |
| FIELD-03 | `GET {{baseUrl}}/fields/search?date=2026-13-40&startTime=18:00&endTime=19:00` | Public. Mong đợi 400 validate ngày. |
| FIELD-04 | `GET {{baseUrl}}/fields/{{field1}}/availability?from={{YYYY-MM-DD}}&days=1` | `from` là ngày tương lai. Mong đợi 200, trả grid/status/giá; dùng slot available làm input booking. |

## 4. Booking/hold/hủy – BOOK-01…BOOK-20

Request chuẩn `POST {{baseUrl}}/bookings`, với Customer token và body:

```json
{
  "fieldId": "{{field1}}",
  "startAt": "2026-12-20T10:00:00+07:00",
  "endAt": "2026-12-20T11:00:00+07:00",
  "customerName": "QA Customer",
  "customerPhone": "0912345678",
  "customerEmail": "qa@example.test",
  "note": "Kiểm thử Postman"
}
```

Thay thời gian bằng slot trống lấy từ FIELD-04; ví dụ trên chỉ minh họa định dạng.

| TC | Request | Thao tác/expected |
|---|---|---|
| BOOK-01 | `POST /bookings` | Body chuẩn, slot tương lai trống trong giờ hoạt động. Mong đợi 201, booking PENDING; lưu ID trả về. |
| BOOK-02 | `POST /bookings` | `endAt=startAt`. Mong đợi 400, không tạo booking. |
| BOOK-03 | `POST /bookings` | `endAt<startAt`. Mong đợi 400. |
| BOOK-04 | `POST /bookings` | startAt trước hiện tại. Mong đợi 400. |
| BOOK-05 | `POST /bookings` | Field slot 60 phút, gửi 5 giờ liên tục (ví dụ 08:00–13:00 tương lai). Mong đợi 400 giới hạn tối đa 4 khung. |
| BOOK-06 | `POST /bookings` | 4 khung liên tục trống, ví dụ 08:00–12:00. Mong đợi 201. |
| BOOK-07 | `POST /bookings` | Giờ trước 06:00 hoặc kết thúc sau 23:00. Mong đợi 400. |
| BOOK-20 | `POST /bookings` | Start ngày D 23:00, end ngày D+1 01:00. Backend hiện chặn khoảng này, expected 400. Nếu yêu cầu sản phẩm hỗ trợ qua nửa đêm thì cần đổi implementation/expected. |
| BOOK-08 | `POST /bookings` | Chọn ngày `isClosed=true`. Seed hiện mở mọi ngày nên trước tiên cấu hình giờ nghỉ trên venue thử nghiệm. Expected 400. |
| BOOK-09 | `POST /bookings` | Field2 ngày +3 08:00–10:00 trùng CourtBlock seed. Expected API chặn do bảo trì (kiểm tra status thực tế vì implementation có thể trả 400 hoặc 409). |
| BOOK-10 | `POST /bookings` | Trùng field1 ngày +1 17:00–19:00 (booking2) hoặc field3 ngày +2 09:00–10:00 (booking3). Expected 409. |
| BOOK-11 | `POST /bookings` | Trùng field2 ngày +4 13:00–14:00 trước khi `hold1.expiresAt`. Expected 409. Nếu hold seed đã hết hạn, tạo hold mới bằng BOOK-13. |
| BOOK-12 | Hai lần `POST /bookings` song song | Hai Customer token, cùng field/slot trống, gửi thật sự đồng thời bằng Postman Runner/Newman hoặc hai client. Expected một request thành công, request kia 409. Kiểm tra DB chỉ có một booking active overlap. |
| BOOK-13 | `POST /bookings/holds` | Body booking chuẩn với slot trống. Expected 201, hold ACTIVE, `expiresAt` khoảng +5 phút; lưu id làm `holdId`. |
| BOOK-14 | `POST /bookings/holds/{{holdId}}/confirm` | Cùng Customer, JSON `{"note":"Xác nhận giữ chỗ"}`. Expected 201, booking PENDING. |
| BOOK-15 | `POST /bookings/holds/{{holdId}}/confirm` | Dùng hold quá hạn; đợi trên 5 phút sau BOOK-13 hoặc dùng hold expired `b0000000-0000-4000-8000-000000000002` cùng token chủ sở hữu. Expected 409. |
| BOOK-16 | `PATCH /bookings/{{bookingId}}/cancel` | Customer hủy booking PENDING của chính mình trước giờ, body `{"reason":"Thay đổi kế hoạch"}`. Expected 200/CANCELLED; nên dùng booking mới từ BOOK-01. |
| BOOK-17 | `PATCH /bookings/{{bookingId}}/cancel` | Booking CONFIRMED của khách, startAt còn đúng 2 giờ. Expected chấp nhận theo policy; chuẩn bị sát thời điểm để tránh thời gian request làm lệch biên. |
| BOOK-18 | `PATCH /bookings/{{bookingId}}/cancel` | CONFIRMED còn dưới 2 giờ. Expected 409, trạng thái không đổi. |
| BOOK-19 | `GET /bookings?page=1&limit=10&scope=upcoming` | Customer token. Expected 200, chỉ booking của user, tối đa 10 mục. Có thể lọc thêm `status=PENDING`. |

## 5. Owner – OWNER-01…OWNER-13

| TC | Request | Thao tác/expected |
|---|---|---|
| OWNER-01 | `POST {{baseUrl}}/owner/register` | Owner application riêng, không phải `/auth/register`. Gửi body theo DTO/flow đăng ký Owner hiện tại; email mới. Mong đợi 201, application PENDING. |
| OWNER-02 | `POST {{baseUrl}}/owner/venues` | Owner APPROVED token; Body `form-data`: `name=QA Venue`, `address=Duong Tran Thai Tong, Ha Noi`, `district=Cau Giay`, `city=Ha Noi`, `latitude=21.0368`, `longitude=105.7823`, `phone=02430000003`, `description=QA`, `image` là file. Cloudinary phải cấu hình. Expected 201, lưu venue ID. |
| OWNER-03 | `POST /owner/venues` | Như OWNER-02 nhưng bỏ file `image`. Expected 400 `Cần đính kèm ảnh cơ sở`. |
| OWNER-04 | `POST /owner/venues/{{venueId}}/fields` | multipart field theo `be/src/owner/fields/owner-field.dto.ts`, kèm `image`; venue thuộc owner, sport type ACTIVE, Cloudinary cấu hình. Expected 201. |
| OWNER-05 | `POST /owner/venues/{{venueId}}/fields` | Tạo field tên trùng trong cùng cụm, form-data hợp lệ. Expected 409. |
| OWNER-06 | `GET /owner/bookings` hoặc `POST /owner/venues` | Owner token có application PENDING (seed owner2). Expected 403. Venue2 cũng PENDING nên không dùng làm fixture ACTIVE. |
| OWNER-07 | `PATCH /owner/bookings/{{booking3}}/confirm` | Dùng Customer token. Expected 403, booking vẫn PENDING. |
| OWNER-08 | `PUT /owner/venues/{{venue1}}/hours` | Owner APPROVED; gửi ít hơn 7 ngày hoặc lặp dayOfWeek. Expected 400, không cập nhật một phần. Schema cần `days:[{dayOfWeek:0,openMinute:360,closeMinute:1380,isClosed:false},...]`; phải đủ 7 ngày duy nhất. |
| OWNER-09 | `PATCH /owner/bookings/{{booking3}}/confirm` | Owner1 token, chỉ khi booking3 vẫn PENDING và chưa tới giờ. Expected 200, CONFIRMED + history/notification. Không chạy lại trên booking đã xử lý. |
| OWNER-10 | `PATCH /owner/bookings/{{bookingId}}/reject` | JSON `{"reason":"  "}` hoặc `{"reason":"no"}`. Expected 400; reason tối thiểu 3 ký tự. |
| OWNER-11 | `PATCH /owner/bookings/{{booking3}}/confirm` | Owner2 token gọi booking của Owner1. Expected 404. Owner2 cần token hợp lệ dù application đang PENDING. |
| OWNER-12 | `PATCH /owner/bookings/{{bookingId}}/complete` | Booking CONFIRMED nhưng endAt còn ở tương lai. Expected 400. Tạo booking mới rồi owner xác nhận trước. |
| OWNER-13 | `POST /owner/fields/{{field3}}/blocks` | Owner1 token, body `{"startAt":"<thời gian giao booking3>","endAt":"<thời gian giao booking3>","reason":"Bao tri QA","rejectConflicting":false}`. Expected 409 và thông tin booking conflict; không tạo block. |

Với `PUT /owner/venues/:venueId/hours`, openMinute/closeMinute là số phút trong ngày, không phải chuỗi `08:00`. DTO tạo sân con cũng cần xem trực tiếp ở `be/src/owner/fields/owner-field.dto.ts` để gửi đúng tên trường multipart.

## 6. Review và Admin – REVIEW-01…03, ADMIN-01…02

| TC | Request | Body/thao tác/expected |
|---|---|---|
| REVIEW-01 | `POST {{baseUrl}}/reviews` | Customer sở hữu booking COMPLETED chưa review: `{"bookingId":"<id>","rating":5,"comment":"San sach, ho tro tot"}`. Expected 201. Không dùng booking1 vì đã có review seed. |
| REVIEW-02 | `POST /reviews` | Booking hợp lệ chưa review; gửi `rating:0` rồi `rating:6`. Expected 400 cho mỗi request. |
| REVIEW-03 | `POST /reviews` | Booking của khách chưa kết thúc, rating 1–5. Expected bị từ chối; không tạo review. |
| REVIEW đọc | `GET {{baseUrl}}/fields/{{field1}}/reviews?page=1&limit=5` | Public; 200. `GET /fields/{{field1}}` trả rating average/count của cụm. |
| ADMIN-01 | `GET {{baseUrl}}/admin/dashboard` | Customer token. Expected 403. |
| ADMIN-02 | `GET {{baseUrl}}/admin/dashboard` | Admin token hợp lệ. Expected 200. |

## 7. Trình tự chạy an toàn và ghi kết quả

1. Chạy backend và migrations trên DB QA; nạp seed. Ghi lại ngày giờ seed vì booking/hold/block dùng ngày tương đối.
2. Tạo hai Customer bằng AUTH-01, login lấy hai token. Chuẩn bị riêng token Owner APPROVED và Admin; seed hiện không có password sử dụng được.
3. Chạy FIELD-01/FIELD-04 trước; dùng availability tìm slot trống cho các test tạo booking.
4. Ghi ID phản hồi của BOOK-01/13 vào biến Postman. Các request confirm/reject/cancel/block làm đổi dữ liệu, do đó không chạy lặp cùng fixture; tạo fixture mới hoặc reset DB QA.
5. BOOK-12 cần hai request song song thật sự; gửi nối tiếp không kiểm chứng được race condition. BOOK-17 cần chuẩn bị sát ranh giới 2 giờ.
6. Lưu request/response, status HTTP, thời điểm, environment và phiên bản commit; sau khi test mới cập nhật “Kết quả thực tế” và “Trạng thái” trong workbook.

Các test case trong workbook hiện đều là **Chưa thực thi**. Hướng dẫn này chỉ cung cấp request và dữ liệu tham chiếu, không khẳng định test đã chạy. Để tra DTO: `be/src/auth`, `be/src/fields`, `be/src/bookings`, `be/src/owner`, `be/src/reviews`, `be/src/admin`; seed ID nằm ở `database/seeds/neon_seed_sport_booking.sql`.
