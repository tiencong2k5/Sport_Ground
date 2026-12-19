# Phân tích và kiểm thử hộp trắng các hàm nghiệp vụ

## Kết quả thực hiện

Đã phân tích các hàm được yêu cầu, bổ sung test cho nhánh/biên còn thiếu và tạo CFG bằng ảnh SVG. Sau khi chuyển các spec policy/pricing sang Jest, `npm run test:booking` chạy thành công: **29 test pass, 0 fail**; TypeScript compile thành công.

## File, hàm và độ phức tạp

| File | Hàm | Luồng điều khiển/CC |
|---|---|---|
| `be/src/bookings/booking-policy.ts` | `isValidBookingSlotCount` | 3 điều kiện short-circuit: integer, `>=1`, `<=4`; **CC=4**. |
| `be/src/bookings/booking-policy.ts` | `canCancelBooking` | pending? → pending time > 0; nếu không, confirmed? → thời gian còn ít nhất 2 giờ; **CC=5** (4 predicate). |
| `be/src/bookings/booking-policy.ts` | `canReviewBooking` | completed OR confirmed, sau đó endAt ≤ now; **CC=4** (3 predicate). |
| `be/src/owner/pricing/price-calculator.ts` | `calculatePrice` | invalid range, `while(true)`, ternary last-day, đoạn có thời lượng, break khi last-day; **CC cú pháp=6**. Nhánh thoát `while(true)` là bất khả thi; vòng thực tế kết thúc bằng `break`. |
| `be/src/owner/pricing/price-calculator.ts` | `priceDay` | lọc rule; tạo cut ở đầu/cuối; duyệt segment; tìm rule; lỗi nếu thiếu; gộp hoặc thêm segment. **CC xấp xỉ=22** khi tính predicate short-circuit trong hai callback `filter` và comparator `sort` nhưng không tính vòng nội bộ của JavaScript built-in. Cách đếm được nêu rõ vì callback/array built-in có thể được tính khác giữa công cụ. |
| `be/src/owner/pricing/price-calculator.ts` | `findPriceRuleError` | vòng validate, các phép OR/AND, vòng lặp cặp rule, điều kiện ngày hiệu lực và overlap. **CC=24**, tính từng điều kiện boolean short-circuit là decision; toàn bộ 24 đường độc lập không khả thi/không kinh tế do ràng buộc dữ liệu, nên ưu tiên condition/decision và loop-boundary coverage. |
| `be/src/owner/common/vn-time.ts` | `toVnParts` | Chuyển UTC+7 và trích ngày/thứ/phút, không rẽ nhánh; **CC=1**. |
| `be/src/owner/common/vn-time.ts` | `vnDateMinuteToInstant` | Parse ngày, chuẩn hóa bằng `Date.UTC`, trừ offset; không rẽ nhánh; **CC=1**. |
| `be/src/owner/common/vn-time.ts` | `isValidDateString` | Regex đúng mẫu? rồi so year/month/day bằng `&&`; **CC=5** (4 decision). |

CC tính bằng `E − N + 2P` (P=1), tương đương số decision node + 1 theo CFG. Với `calculatePrice`, CC cú pháp bao gồm cạnh false của `while(true)` dù không thể đi qua; do đó không tuyên bố bao phủ đường cơ sở hoàn toàn cho nhánh bất khả thi. `priceDay` có callback và `findPriceRuleError` có compound predicate, nên các CC này dùng quy ước đếm predicate đã ghi ở bảng, không thay thế CC của công cụ phân tích cụ thể.

## Sơ đồ luồng điều khiển (CFG)

**Hàm chính sách đặt sân**

![CFG isValidBookingSlotCount](./CFG_isValidBookingSlotCount.svg)

![CFG canCancelBooking](./CFG_canCancelBooking.svg)

![CFG canReviewBooking](./CFG_canReviewBooking.svg)

**Tính giá và xác thực bảng giá**

![CFG calculatePrice](./CFG_calculatePrice.svg)

![CFG priceDay](./CFG_priceDay.svg)

![CFG findPriceRuleError](./CFG_findPriceRuleError.svg)

**Chuyển đổi và kiểm tra ngày**

![CFG toVnParts](./CFG_toVnParts.svg)

![CFG vnDateMinuteToInstant](./CFG_vnDateMinuteToInstant.svg)

![CFG isValidDateString](./CFG_isValidDateString.svg)

## Kỹ thuật và thiết kế ca kiểm thử

Áp dụng **statement/decision/condition coverage**, **basis paths** cho hàm nhỏ có nhánh, và **boundary-value testing** cho ngưỡng thời gian/giá. Các ca được hiện thực trong `be/src/bookings/booking-policy.spec.ts` và `be/src/owner/pricing/price-calculator.spec.ts`.

| Hàm | Điều kiện/đường cần bao phủ | Ca kiểm thử đã thêm hoặc đang có |
|---|---|---|
| `isValidBookingSlotCount` | C1 integer true/false; C2 ≥1 true/false; C3 ≤4 true/false; đường hợp lệ và từng đường từ chối | 2.5, NaN; 0 và -1; 1; 4; 5. |
| `canCancelBooking` | PENDING trước/đúng/sau giờ; CONFIRMED dưới/đúng/trên mốc 2h; status khác | PENDING +1ms, đúng giờ; CONFIRMED 2h−1ms, 2h, 2h+1ms; CANCELLED. |
| `canReviewBooking` | COMPLETED/CONFIRMED; ended/đúng mốc/future; status không đủ điều kiện | COMPLETED trước/đúng/sau end; CONFIRMED đúng end; PENDING đúng end. |
| `calculatePrice` | Khoảng rỗng/ngược; range thường; thay đổi rule; cắt cả start/end; phút lẻ; thứ riêng; cùng priority; qua ngày/kết thúc đúng nửa đêm/nhiều ngày; thiếu rule | 10–10, 10–09; 16–18, 16–22; 17–17:30; thứ Bảy; cùng priority theo thứ; qua nửa đêm; kết thúc 00:00; 26 giờ; rule inactive/expired; không rule. |
| `priceDay` | Rule ACTIVE và ngày hiệu lực; cut point đầu/cuối; tìm được/không tìm được rule; gộp segment cùng rule; chọn ưu tiên/thứ cụ thể | Các ca `calculatePrice` được chọn tạo ra nhánh này; giá 16–22 xác nhận phân đoạn `[16,17]`, `[17,21]`, `[21,22]`; giá 2.400.000đ. Ca thiếu rule xác nhận ném `BadRequestException`. |
| `findPriceRuleError` | Mỗi lỗi validate; valid/null; overlap true; overlap false do khác priority/ngày/giáp giờ; vòng lặp 0/1/n rules | start/end không integer, âm/quá ngày/lệch 30 phút; end ≤ start; giá âm; day −1/7; rule hợp lệ; overlap ngày hiệu lực; khác priority/date; giờ tiếp giáp. |
| `toVnParts` | UTC instant ngay trước/sau nửa đêm VN; weekday và minute chính xác | `16:59Z` → 23:59 cùng ngày; `17:00Z` → 00:00 ngày hôm sau; test UTC+7 hiện có. |
| `vnDateMinuteToInstant` | phút 0, 1439, 1440 và −1 để kiểm tra chuẩn hóa qua ngày | 0 → ngày UTC trước 17:00Z; 1439 → 16:59Z; 1440 → 17:00Z ngày sau; −1 → 16:59Z ngày trước. |
| `isValidDateString` | Regex sai; ngày thật/sai; leap year; tháng/ngày ở biên | `2026-02-28`, `2024-02-29`, `2025-02-29`, ngày 30/2, tháng 00/13, ngày 00/32, sai độ dài năm. |

## Thay đổi test và kết quả thực tế

- Dùng Jest 30.5.2 cài tại package gốc; backend biên dịch TypeScript test sang `be/dist/test` rồi Jest chạy JavaScript đã biên dịch. Cấu hình ở `be/jest.config.cjs`; script `test:booking` và `test:owner` gọi Jest.
- Mở rộng `booking-policy.spec.ts` và `price-calculator.spec.ts` để bao phủ giá trị biên số slot, mốc hủy 2 giờ, policy review, giờ vàng, cùng priority, gộp đoạn giá, khoảng nhiều ngày, phút 0/1439/1440, ngày nhuận và rule lỗi.
- Lệnh chạy: `npm run test:booking` tại thư mục `be`.
- Kết quả: **2 test suites, 29 tests pass, 0 fail**.
- Jest coverage trên ba module đã chọn (`booking-policy.ts`, `price-calculator.ts`, `vn-time.ts`): **Statements 100%, Branches 100%, Functions 100%, Lines 100%**.
- `npm run test:owner` cũng chạy thành công: 1 suite, 25 test pass.
- Test review hiện khớp với source: booking `CONFIRMED` đã kết thúc được phép đánh giá; nếu nghiệp vụ muốn bắt buộc trạng thái `COMPLETED`, cần đổi policy và expected tương ứng.

## Giới hạn bao phủ và nguy cơ

- Coverage 100% chỉ áp dụng cho ba file logic đã chọn và các test Jest này; không đại diện toàn backend/frontend. Unit test không xác nhận `BookingsService.assertBookableRange` tích hợp với availability/database, giá trị `slotDuration` lỗi, hoặc transaction rollback.
- `calculatePrice`/`priceDay` chưa kiểm thử toàn bộ tổ hợp rule chồng lấn, tất cả priority ties, effectiveFrom/effectiveTo ở mọi ranh giới, dữ liệu NaN/Infinity và thời điểm invalid Date.
- `vnDateMinuteToInstant` không gọi `isValidDateString`; ngày sai có thể được `Date.UTC` chuẩn hóa sang ngày khác. Hàm cũng chuẩn hóa minute ngoài [0,1440] thay vì từ chối; hiện test ghi nhận hành vi này, không khẳng định đó là validation mong muốn.
- `findPriceRuleError` có thể không từ chối NaN cho `pricePerHour` vì điều kiện chỉ kiểm tra `< 0`; DTO/form validation ở tầng khác cần đảm bảo số hữu hạn.
- CC lớn của `priceDay` và `findPriceRuleError` phản ánh nhiều predicate, vòng lặp và callback; đạt branch coverage không đảm bảo mọi kết hợp dữ liệu hoặc mọi đường lặp đã thử. Nên bổ sung property-based/fuzz testing và integration test cho tổ hợp rules phức tạp.
