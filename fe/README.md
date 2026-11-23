# Sport Ground frontend

SPA dùng React, TypeScript và Vite. Cấu hình chạy toàn hệ thống nằm trong
[README ở thư mục gốc](../README.md).

## Chạy riêng frontend

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

Trong môi trường phát triển, Vite proxy các request `/api` sang
`http://localhost:3000`. Cập nhật `VITE_API_URL` trong `.env` nếu API được
host ở địa chỉ khác.

## Cấu trúc source

- `src/features/auth`: API đăng ký/đăng nhập và quản lý token phiên.
- `src/features/fields`: kiểu dữ liệu và API danh sách sân.
- `src/features/bookings`: kiểu dữ liệu và API đặt lịch.
- `src/lib`: API client và các tiện ích dùng chung.
