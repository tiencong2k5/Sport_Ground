# Phân tích và kiểm thử hộp trắng: giới hạn số khung đặt sân

## 1. Phạm vi và kết quả

Đối tượng được chọn là hàm thuần `isValidBookingSlotCount` trong `be/src/bookings/booking-policy.ts`. Hàm được gọi bởi `BookingsService.assertBookableRange` trước khi tạo booking/hold để giới hạn mỗi lần đặt tối đa 4 khung giờ nguyên. Đây là một hàm nghiệp vụ nhỏ, có ba điều kiện nối bằng `&&`, phù hợp với kiểm thử đường cơ sở và bao phủ điều kiện.

Đã bổ sung các trường hợp thiếu vào unit test hiện có tại `be/src/bookings/booking-policy.spec.ts`, sau đó chạy riêng test này và chạy lại bộ `npm run test:booking`. Test mục tiêu pass; suite liên quan có 15/16 test pass, 1 test fail do assertion review mâu thuẫn với implementation. Chi tiết ở mục 8.

## 2. Mã nguồn được phân tích

| Thành phần | Nội dung |
|---|---|
| File | `be/src/bookings/booking-policy.ts` |
| Hàm | `isValidBookingSlotCount(slotCount: number): boolean` |
| Lớp | Không có; đây là hàm thuần cấp module |
| Mã cần kiểm thử | `return Number.isInteger(slotCount) && slotCount >= 1 && slotCount <= MAX_BOOKING_SLOTS;` với `MAX_BOOKING_SLOTS = 4` |
| Điểm gọi nghiệp vụ | `BookingsService.assertBookableRange` trong `be/src/bookings/bookings.service.ts`; tính số slot từ thời lượng / slotDuration rồi ném `BadRequestException` nếu hàm trả false |
| Test | `be/src/bookings/booking-policy.spec.ts` – Node test runner, `node:assert/strict` |

## 3. Phân tích luồng điều khiển

JavaScript/TypeScript đánh giá toán tử `&&` từ trái sang phải và dừng ngay khi có điều kiện false. Ba predicate cần phân tích:

1. C1: `Number.isInteger(slotCount)` — số khung phải là số nguyên.
2. C2: `slotCount >= 1` — số khung ít nhất là 1.
3. C3: `slotCount <= 4` — số khung không vượt giới hạn 4.

Nếu một predicate sai, biểu thức trả `false`; chỉ khi cả ba đúng hàm mới trả `true`. Các giá trị `NaN`, `Infinity`, số âm, 0 và số thập phân bị loại bởi C1 hoặc C2; 5 trở lên bị loại bởi C3.

![Sơ đồ CFG cho isValidBookingSlotCount](./CFG_booking_slot_count.svg)

## 4. Độ phức tạp chu trình (Cyclomatic Complexity)

CFG triển khai short-circuit thành ba nút quyết định C1, C2, C3. Các đường độc lập cơ sở:

- P1: C1=false → false.
- P2: C1=true, C2=false → false.
- P3: C1=true, C2=true, C3=false → false.
- P4: C1=true, C2=true, C3=true → true.

Với công thức `CC = E − N + 2P`, P=1, E=9, N=7 nên `CC = 9 − 7 + 2 = 4`. Kết quả cũng bằng số predicate quyết định + 1 = 3 + 1 = 4. Do đó cần tối thiểu 4 đường kiểm thử độc lập để bao phủ đường cơ sở.

## 5. Kỹ thuật áp dụng

- **Kiểm thử đường cơ sở (Basis Path):** chọn đầu vào đại diện cho cả bốn đường P1–P4.
- **Bao phủ nhánh/điều kiện (Branch/Condition Coverage):** ép từng predicate C1, C2, C3 nhận cả true và false. Các case 2.5, 0, 5, 4 bao phủ đủ hai giá trị của từng điều kiện.
- **Giá trị biên:** kiểm tra giới hạn hợp lệ 1 và 4, ngoài giới hạn 0 và 5.

## 6. Test case thiết kế

| ID | Đầu vào | Đường/điều kiện | Kết quả mong đợi | Mục tiêu |
|---|---:|---|---|---|
| WB-SLOT-01 | `2.5` | C1=false → P1 | `false` | Phát hiện số slot lẻ không nguyên; short-circuit trước C2/C3 |
| WB-SLOT-02 | `0` | C1=true, C2=false → P2 | `false` | Kiểm tra biên dưới loại trừ |
| WB-SLOT-03 | `1` | C1=true, C2=true, C3=true → P4 | `true` | Kiểm tra biên dưới hợp lệ |
| WB-SLOT-04 | `4` | C1=true, C2=true, C3=true → P4 | `true` | Kiểm tra biên trên hợp lệ |
| WB-SLOT-05 | `5` | C1=true, C2=true, C3=false → P3 | `false` | Kiểm tra biên trên loại trừ |
| WB-SLOT-06 | `-1` | C1=true, C2=false → P2 | `false` | Kiểm tra giá trị nguyên âm ngoài miền |
| WB-SLOT-07 | `NaN` | C1=false → P1 | `false` | Kiểm tra giá trị số không hữu hạn/không hợp lệ |

## 7. Thực thi và kết quả thực tế

Đã mở rộng test `limits one booking to four whole slots` trong `booking-policy.spec.ts` để kiểm tra 0, -1, 1, 4, 5, 2.5 và `NaN`. Đã biên dịch TypeScript bằng `npx tsc -p tsconfig.json --outDir dist/test --incremental false` và chạy riêng test bằng:

```powershell
node --test --test-name-pattern="limits one booking to four whole slots" dist/test/bookings/booking-policy.spec.js
```

**Kết quả thực tế:** biên dịch pass; test mục tiêu pass (1 test, 0 fail). Các assertion xác nhận: 0/−1/5/2.5/NaN trả false, 1/4 trả true.

## 8. Kết quả chạy suite liên quan và lỗi phát hiện

Đã chạy lại `npm run test:booking` sau khi thêm các case biên. TypeScript compile thành công. Tổng cộng 16 test: 15 pass, 1 fail. Test fail là `allows reviews only after a completed booking has ended` trong `booking-policy.spec.ts`: assertion kỳ vọng `canReviewBooking(CONFIRMED, endAt=now, now)` là `false`, nhưng implementation trả `true` vì:

```ts
(status === COMPLETED || status === CONFIRMED) && endAt <= now
```

Đây là bất nhất giữa test và policy hiện tại, không liên quan đến `isValidBookingSlotCount`. Cần nhóm xác nhận nghiệp vụ: booking CONFIRMED đã hết giờ có được review trước thao tác hoàn thành của Owner hay không. Chưa tự đổi rule vì cần quyết định nghiệp vụ.

Sau khi bổ sung case, test mục tiêu đã chạy lại độc lập và pass. Kết quả đó chỉ xác nhận hàm slot count; không khẳng định toàn bộ suite liên quan pass.

## 9. Mức bao phủ, giới hạn và rủi ro

Các bảy test case bao phủ cả bốn đường độc lập khả thi, cả true/false cho từng điều kiện và hai biên hợp lệ (1, 4) cùng hai phía ngoài biên (0, 5). Với riêng hàm thuần này, thiết kế đạt 100% statement/branch/condition/basis-path coverage theo CFG đã nêu; đây là nhận định từ tập test và cấu trúc hàm, không phải báo cáo coverage tool.

Chưa kiểm tra tại đây:

- Cách `assertBookableRange` tính `slotCount` với `slotDuration` lấy từ DB, hoặc trường hợp slotDuration bằng 0/không hợp lệ.
- Tác động của hàm trả false lên transaction, rollback, `BookingSlot`/`Booking` và HTTP 400 ở API tích hợp.
- Tính chất đồng thời/đặt trùng, giờ mở cửa, bảo trì, giá và giữ chỗ; các nhánh này nằm ngoài hàm đang chọn.
- Các giá trị đầu vào phi-number nếu lời gọi nội bộ bỏ qua type checking (HTTP DTO hiện nhận thời gian, không nhận trực tiếp slotCount).

Nguy cơ: helper kiểm tra số slot đúng nhưng sai lệch ở khâu tính duration/slotDuration vẫn có thể cho phép hoặc từ chối booking sai. Nên có thêm test tích hợp `POST /bookings` cho độ dài 1–4 slot và 5 slot, cùng kiểm tra không tạo dữ liệu khi bị từ chối.
