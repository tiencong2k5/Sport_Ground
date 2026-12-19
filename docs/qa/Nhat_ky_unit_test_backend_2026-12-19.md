# Nhật ký công việc: Unit test backend

**Ngày thực hiện:** 19/12/2026 (UTC)  
**Phạm vi:** hàm chính sách đặt/hủy/đánh giá, tính giá và quy tắc thời gian Việt Nam.

## Công việc đã thực hiện

1. Đọc lại mã nguồn và test liên quan trong `be/src/bookings/booking-policy.ts`, `be/src/owner/pricing/price-calculator.ts`, `be/src/owner/common/vn-time.ts` cùng các file `*.spec.ts` tương ứng.
2. Kiểm tra các test giá trị biên và nhánh: số khung 0, 1, 4, 5, số thập phân và NaN; hủy PENDING/CONFIRMED; mốc hủy chính xác hai giờ và lệch 1 ms; điều kiện review theo trạng thái và thời điểm kết thúc.
3. Kiểm tra tính giá theo giờ thường/giờ vàng, điểm cắt bắt đầu và kết thúc rule, giá nửa giờ, ngày trong tuần, qua nửa đêm và khoảng nhiều ngày; kiểm tra khoảng rỗng/ngược, rule không hoạt động/hết hiệu lực và không tìm thấy rule.
4. Kiểm tra rule lỗi: phút không nguyên, âm/vượt ngày, không theo bội số 30 phút, end không sau start, giá âm, dayOfWeek ngoài 0–6, rule chồng lấn và các trường hợp không chồng lấn do khác ưu tiên/ngày hiệu lực/giờ tiếp giáp.
5. Kiểm tra ngày nhuận/ngày không tồn tại, chuyển UTC↔giờ Việt Nam qua ranh giới ngày và phút 0, 1439, 1440, −1.
6. Cấu hình Jest 30.5.2 trong backend bằng `be/jest.config.cjs`. TypeScript được biên dịch sang `be/dist/test`, Jest chạy các JavaScript đã biên dịch. Cập nhật script `test:booking` và `test:owner`, đồng thời đổi hai spec policy/pricing sang API `describe`/`it` của Jest.
7. Chạy `npm run test:booking`, `npm run test:owner` và Jest với `--coverage` cho ba module logic được chọn.

## Kết quả thực tế

| Nhóm test | Số test | Kết quả |
|---|---:|---|
| Booking policy | 4 | Pass 4, Fail 0 |
| Thời gian Việt Nam | 5 | Pass 5, Fail 0 |
| Tính giá | 14 | Pass 14, Fail 0 |
| Kiểm tra quy tắc giá | 6 | Pass 6, Fail 0 |
| **Tổng** | **29** | **Pass 29, Fail 0** |

TypeScript compile thành công. Jest báo 2 suites pass, 29 tests pass. Coverage cho `booking-policy.ts`, `price-calculator.ts`, `vn-time.ts`: statements 100%, branches 100%, functions 100%, lines 100%. Lệnh `npm run test:owner` chạy thêm riêng pricing/time: 25 tests pass.

Test review được thống nhất theo implementation/comment hiện tại: booking `CONFIRMED` đã kết thúc được phép đánh giá. Đây là xác nhận hành vi hiện tại trong unit test; nhóm vẫn cần chốt nếu chính sách sản phẩm muốn yêu cầu trạng thái `COMPLETED`.

## Giới hạn

Đây là unit test trên các hàm nghiệp vụ thuần. Coverage 100% chỉ áp dụng cho ba module được chọn, không phải toàn backend. Chưa chạy integration/API với PostgreSQL, kiểm thử hai request đặt cùng khung đồng thời, giao diện, dịch vụ Cloudinary/email hoặc kiểm thử tải; kết quả này không chứng minh chống đặt trùng ở môi trường database.
