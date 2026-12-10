import '../auth/portal.css'

export default function NotFoundPage() {
  return <main className="not-found-page">
    <p>404</p>
    <h1>Không tìm thấy trang</h1>
    <span>Địa chỉ có thể đã thay đổi hoặc không tồn tại.</span>
    <a href="/">Về trang chủ</a>
  </main>
}
