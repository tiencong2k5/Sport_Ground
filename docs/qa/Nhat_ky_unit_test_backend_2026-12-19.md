# Nhật ký công việc: Unit test backend

**Ngày thực hiện:** 19/12/2026 (UTC)  
**Phạm vi:** hàm chính sách đặt/hủy/đánh giá, tính giá và quy tắc thời gian Việt Nam.

## Công việc đã thực hiện

1. Đọc lại mã nguồn và test liên quan trong `be/src/bookings/booking-policy.ts`, `be/src/owner/pricing/price-calculator.ts`, `be/src/owner/common/vn-time.ts` cùng các file `*.spec.ts` tương ứng.
2. Kiểm tra các test giá trị biên và nhánh: số khung 0, 1, 4, 5, số thập phân và NaN; hủy PENDING/CONFIRMED; mốc hủy chính xác hai giờ và lệch 1 ms; điều kiện review theo trạng thái và thời điểm kết thúc.
3. Kiểm tra tính giá theo giờ thường/giờ vàng, điểm cắt bắt đầu và kết thúc rule, giá nửa giờ, ngày trong tuần, qua nửa đêm và khoảng nhiều ngày; kiểm tra khoảng rỗng/ngược, rule không hoạt động/hết hiệu lực và không tìm thấy rule.
4. Kiểm tra rule lỗi: phút không nguyên, âm/vượt ngày, không theo bội số 30 phút, end không sau start, giá âm, dayOfWeek ngoài 0–6, rule chồng lấn và các trường hợp không chồng lấn do khác ưu tiên/ngày hiệu lực/giờ tiếp giáp.
5. Kiểm tra ngày nhuận/ngày không tồn tại, chuyển UTC↔giờ Việt Nam qua ranh giới ngày và phút 0, 1439, 1440, −1.
6. Chạy `npm run test:booking` tại thư mục `be`. Script biên dịch TypeScript, sau đó chạy Node.js test runner cho booking policy và pricing/time.

## Kết quả thực tế

| Nhóm test | Số test | Kết quả |
|---|---:|---|
| Booking policy | 4 | Pass 4, Fail 0 |
| Thời gian Việt Nam | 4 | Pass 4, Fail 0 |
| Tính giá | 11 | Pass 11, Fail 0 |
| Kiểm tra quy tắc giá | 6 | Pass 6, Fail 0 |
| **Tổng** | **25** | **Pass 25, Fail 0** |

TypeScript compile thành công. Test review được thống nhất theo implementation/comment hiện tại: booking `CONFIRMED` đã kết thúc được phép đánh giá. Đây là xác nhận hành vi hiện tại trong unit test; nhóm vẫn cần chốt nếu chính sách sản phẩm muốn yêu cầu trạng thái `COMPLETED`.

## Giới hạn

Đây là unit test trên các hàm nghiệp vụ thuần. Chưa chạy integration/API với PostgreSQL, kiểm thử hai request đặt cùng khung đồng thời, giao diện, dịch vụ Cloudinary/email hoặc kiểm thử tải. Vì vậy kết quả 25/25 không đại diện cho độ bao phủ toàn backend và không chứng minh chống đặt trùng ở môi trường database.
