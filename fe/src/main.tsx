import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

const root = createRoot(document.getElementById('root')!)

const path = window.location.pathname
const validPath = path === '/' || path === '/index.html' || path === '/login' || path === '/owner' || path === '/admin' || path === '/customer' || path === '/realtime-demo' || /^\/fields\/[^/]+\/?$/.test(path)
if (!validPath) document.title = 'Không tìm thấy trang | SportBooking.vn'
else document.title = path.startsWith('/owner') ? 'Cổng chủ sân | SportBooking.vn' : path.startsWith('/admin') ? 'Quản trị | SportBooking.vn' : path.startsWith('/customer') ? 'Khách hàng | SportBooking.vn' : path.startsWith('/login') ? 'Đăng nhập | SportBooking.vn' : 'Đặt sân thể thao | SportBooking.vn'
const route =
  path.startsWith('/realtime-demo')
    ? import('./features/realtime/RealtimeDemoApp.tsx').then(({ default: Page }) => Page)
    : path.startsWith('/owner')
    ? import('./features/owner/OwnerApp.tsx').then(({ default: Page }) => Page)
    : path.startsWith('/admin')
      ? import('./features/admin/AdminApp.tsx').then(({ default: Page }) => Page)
      : path.startsWith('/customer')
        ? import('./features/auth/CustomerApp.tsx').then(({ default: Page }) => Page)
        : path.startsWith('/login')
          ? import('./features/auth/RoleLoginPage.tsx').then(({ RoleLoginPage: Page }) => Page)
          : validPath
            ? import('./App.tsx').then(({ default: Page }) => Page)
            : import('./features/routing/NotFoundPage.tsx').then(({ default: Page }) => Page)

void route.then((Page) =>
  root.render(
    <StrictMode>
      <Page />
    </StrictMode>,
  ),
)
