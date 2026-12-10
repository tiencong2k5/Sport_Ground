# Báo cáo rà soát tiêu chí kỹ thuật

Ngày rà soát: 10/12/2026. Frontend là React/Vite, backend là NestJS, Prisma và PostgreSQL (Neon). Đây không phải ứng dụng Next.js.

## Kết quả hiện tại

| Nhóm | Kết quả | Ghi chú |
|---|---|---|
| TypeScript | Đạt, có ngoại lệ được ghi rõ | `strict: true` ở frontend và backend. Backend tắt riêng `strictPropertyInitialization` vì DTO được `class-transformer` khởi tạo lúc nhận request. Không dùng `any` trong mã ứng dụng `fe/src` và `be/src`. |
| Generic, utility type, type guard, chia sẻ kiểu | Đạt | Có generic hooks `useAsync<T, K>` và `useAsyncData<T>`, generic store Zustand, `Pick`/`Omit`/`Record`, type guard cho trạng thái booking và form giá. Kiểu `PriceRuleForm` nằm trong `shared/` và được import ở cả frontend/backend. |
| Cấu trúc feature và React pattern | Đạt | Mã chia theo feature. `ScheduleGrid` nhận hàm render ô theo render-props; dùng lại trong lịch trống khách hàng và chế độ lưới ở lịch chủ sân. Pattern này giữ phần bố cục lưới dùng chung trong khi mỗi vai trò kiểm soát nội dung và hành động riêng của ô. |
| State toàn cục | Đạt | Dùng Zustand cho phiên bản trạng thái đăng nhập dùng chung qua các route. Dữ liệu từ server vẫn nằm trong hook/cache của feature để không biến store toàn cục thành nơi chứa bản sao dữ liệu API. Chưa thêm Context cho theme/ngôn ngữ vì app hiện không có state giao diện ít thay đổi này. |
| Hiệu năng | Đạt một phần | Có lazy route/chunk, `useMemo`, `useCallback`; đổi lịch chỉ cập nhật khu vực trang lịch. Danh sách chính dùng phân trang hoặc giới hạn truy vấn. Build production hiện tạo entry JS 224.52 kB (gzip 70.55 kB). Chưa có ảnh Lighthouse/React Profiler trước và sau, nên mục đo lường bằng ảnh chưa đạt. |
| Kiểm thử | Đạt ngưỡng số lượng và coverage logic đã chọn | Vitest + React Testing Library: 17 test frontend, bao gồm luật chọn giờ, click component, hook với API giả lập. Coverage `slot-selection.ts`: 100% statements/lines, 96.77% branches. Backend: 16 test cho chính sách booking, chuyển trạng thái, giá và quy tắc giá. Chưa đo coverage toàn bộ thư mục nghiệp vụ backend. |
| Xác thực/RBAC | Đạt theo cấu trúc hiện có | Có đăng ký/đăng nhập, vai trò CUSTOMER/OWNER/ADMIN, guard/role guard ở route và kiểm tra quyền sở hữu ở service. |
| Backend/API | Đạt | NestJS module/controller/service và DI; DTO + `ValidationPipe`; exception filter thống nhất định dạng lỗi; interceptor ghi thời gian phản hồi. HTTP exception giữ đúng status 400/401/403/404; xung đột booking trả 409. |
| Render/SEO | Đạt theo kiến trúc SPA | Route lazy được tải động, có trang 404 và title theo trang/tab. Không áp dụng yêu cầu Next.js về `loading.tsx`, Metadata API, sitemap/robots hay JSON-LD. SEO của trang giới thiệu vẫn dựa trên HTML SPA hiện tại, chưa có SSR/SSG. |

## Chống đặt trùng

Migration `database/migrations/005_add_constraints_indexes.sql` đặt exclusion constraint PostgreSQL `Booking_no_overlap` trên `fieldId` và khoảng `tstzrange(startAt, endAt, '[)')`. Ràng buộc áp dụng cho PENDING, CONFIRMED và COMPLETED, do đó hai transaction đồng thời không thể lưu hai booking chồng giờ trên cùng sân. Transaction serializable cũng được dùng trong các thao tác đặt/giữ chỗ. Backend chuyển serialization conflict (`P2034`) và lỗi ràng buộc overlap (`P2004` chứa tên constraint/SQLSTATE `23P01`) thành HTTP 409.

### Cách thử thủ công với hai request đồng thời

1. Chọn một sân đang hoạt động và một khoảng thời gian còn trống.
2. Chuẩn bị hai request đã đăng nhập bằng hai tài khoản khách hàng khác nhau, cùng `fieldId`, `startAt`, `endAt`.
3. Gửi hai request gần như cùng thời điểm (Postman Runner, k6 hoặc hai tiến trình `curl`).
4. Xác nhận chỉ một request tạo booking; request còn lại nhận HTTP 409. Sau đó truy vấn `Booking` để xác nhận chỉ có một bản ghi chồng khoảng giờ.
5. Lặp lại với khoảng liền kề để xác nhận `[)` cho phép booking kết thúc đúng lúc booking kế tiếp bắt đầu.

Đây là hướng dẫn thử nghiệm; trong lượt rà soát này chưa chạy hai request đồng thời trên Neon production.

## Lệnh kiểm tra đã chạy

- `cd fe && npm run build` — thành công.
- `cd fe && npm run test:coverage` — 17/17 test pass; coverage module luật chọn giờ đạt trên 50%.
- `cd be && npm run build` — thành công.
- `cd be && npm run test:booking` — 16/16 test pass.
- `cd be && npm run lint` và `cd fe && npm run lint` — thành công.

## Việc còn lại để đạt đủ tiêu chí tuyệt đối

1. Chụp và lưu ảnh Lighthouse hoặc React Profiler so sánh trước/sau tối ưu. Không thể tạo ảnh “trước” đáng tin cậy vì chưa có baseline được lưu.
2. Nếu muốn coverage ≥50% cho toàn bộ thư mục nghiệp vụ thay vì module logic chọn giờ, cần thêm instrument và test cho các module dịch vụ còn lại.
3. Có thể bật lại `strictPropertyInitialization` sau khi DTO được chuyển sang kiểu khởi tạo tương thích với decorator validation (ví dụ constructor/factory hoặc property initializer), rồi xử lý các lỗi strict phát sinh.
