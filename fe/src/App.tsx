import { lazy, Suspense, useEffect } from 'react'
import { matchPath, useHashPath } from './lib/router'
import './App.css'

const FieldSearch = lazy(() => import('./features/fields/FieldSearch').then(({ FieldSearch: Page }) => ({ default: Page })))
const FieldDetailPage = lazy(() => import('./features/fields/FieldDetailPage').then(({ FieldDetailPage: Page }) => ({ default: Page })))

const sports = [
  { name: 'Sân bóng đá', detail: 'Sân 5, sân 7, sân 11', image: '/images/football-match.webp', icon: '⚽' },
  { name: 'Cầu lông', detail: 'Sân trong nhà, ánh sáng tốt', image: '/images/badminton-court.webp', icon: '🏸' },
  { name: 'Tennis', detail: 'Sân tiêu chuẩn, dễ đặt giờ', image: '/images/tennis-court.webp', icon: '🎾' },
  { name: 'Pickleball', detail: 'Sân mới gần bạn', image: '/images/tennis-court.webp', icon: '🏓' },
]

function App() {
  const path = useHashPath()
  const fieldRoute = matchPath('/fields/:id', path)
  const goToSearch = () => document.getElementById('search')?.scrollIntoView({ behavior: 'smooth' })

  useEffect(() => {
    document.title = fieldRoute ? 'Chi tiết sân | SportBooking.vn' : 'Đặt sân thể thao nhanh chóng | SportBooking.vn'
  }, [fieldRoute?.id])

  if (fieldRoute) {
    const query = new URLSearchParams(path.split('?')[1] ?? '')
    return <main className="landing-page landing-field-detail"><Suspense fallback={<RouteLoading />}><FieldDetailPage fieldId={fieldRoute.id} initialDate={query.get('date') ?? undefined} /></Suspense></main>
  }

  return (
    <main className="landing-page">
      <header className="landing-header">
        <a className="landing-brand" href="/" aria-label="Sport Ground trang chủ">
          <span className="landing-brand-icon" aria-hidden="true"><span /></span>
          <span>SportBooking<span className="landing-brand-domain">.vn</span></span>
        </a>
        <nav className="landing-nav" aria-label="Điều hướng chính">
          <a className="is-current" href="#home">Trang chủ</a>
          <a href="#search">Tìm sân</a>
          <a href="#sports">Giải đấu</a>
          <a href="#benefits">Khuyến mãi</a>
          <a href="#about">Về chúng tôi</a>
          <a href="#contact">Liên hệ</a>
        </nav>
        <div className="landing-auth">
          <a className="landing-login" href="/login">Đăng nhập</a>
          <a className="landing-register" href="/login?register=1">Đăng ký</a>
        </div>
      </header>

      <section className="landing-hero" id="home">
        <div className="hero-glow" aria-hidden="true" />
        <div className="landing-hero-inner">
          <div className="landing-copy">
            <div className="landing-kicker"><span>✓</span> HỆ THỐNG ĐẶT SÂN TRỰC TUYẾN 24/7</div>
            <h1>ĐẶT SÂN THỂ THAO <span>NHANH CHÓNG &amp; DỄ DÀNG</span></h1>
            <p className="landing-lead">
              Tìm và giữ chỗ sân bóng đá, cầu lông, tennis, bóng rổ, pickleball gần bạn chỉ trong vài phút.
              Lịch trống rõ ràng, đặt sân thuận tiện.
            </p>
            <div className="landing-actions">
              <button type="button" className="landing-primary-cta" onClick={goToSearch}>
                <span aria-hidden="true">⌕</span> Đặt sân ngay
              </button>
              <a className="landing-secondary-cta" href="#sports">Khám phá sân</a>
            </div>
            <div className="landing-stats" aria-label="Thông tin nền tảng">
              <div><strong>Đa dạng</strong><span>Môn thể thao</span></div>
              <div><strong>Linh hoạt</strong><span>Khung giờ đặt</span></div>
              <div><strong>Minh bạch</strong><span>Lịch sân trống</span></div>
            </div>
          </div>

          <div className="landing-gallery" aria-label="Hình ảnh sân thể thao">
            <img className="gallery-backdrop" src="/images/football-pitch.webp" alt="Sân bóng đá ngoài trời vào buổi tối" />
            <div className="gallery-accent" aria-hidden="true" />
            <figure className="gallery-main">
              <img src="/images/football-match.webp" alt="Các bạn trẻ chơi bóng đá trên sân cỏ" fetchPriority="high" />
              <figcaption><span className="live-dot" /> Sân bóng gần bạn <strong>Sẵn sàng đặt</strong></figcaption>
            </figure>
            <figure className="gallery-card gallery-badminton">
              <img src="/images/badminton-court.webp" alt="Sân cầu lông trong nhà" />
              <figcaption>🏸 <span>Cầu lông</span></figcaption>
            </figure>
            <figure className="gallery-card gallery-tennis">
              <img src="/images/tennis-court.webp" alt="Sân tennis ngoài trời" />
              <figcaption>🎾 <span>Tennis</span></figcaption>
            </figure>
            <div className="gallery-note"><span>✓</span><div><strong>Chọn giờ bạn muốn</strong><small>Xem lịch trống theo thời gian thực</small></div></div>
          </div>
        </div>
      </section>

      <div className="landing-search-wrap">
        <Suspense fallback={<RouteLoading />}><FieldSearch variant="landing" /></Suspense>
      </div>

      <section className="sports-section" id="sports">
        <div className="landing-section-heading">
          <div><span className="section-overline">CHỌN MÔN BẠN YÊU THÍCH</span><h2>Một nơi, nhiều cuộc chơi</h2></div>
          <a href="#search">Tìm tất cả sân <span aria-hidden="true">→</span></a>
        </div>
        <div className="sports-grid">
          {sports.map((sport) => (
            <a className="sport-tile" href="#search" key={sport.name}>
              <img src={sport.image} alt="" loading="lazy" />
              <span className="sport-tile-shade" />
              <span className="sport-tile-icon" aria-hidden="true">{sport.icon}</span>
              <span className="sport-tile-copy"><strong>{sport.name}</strong><small>{sport.detail}</small></span>
              <span className="sport-tile-arrow" aria-hidden="true">↗</span>
            </a>
          ))}
        </div>
      </section>

      <section className="landing-benefits" id="benefits">
        <div><span className="benefit-symbol">◷</span><strong>Chủ động chọn giờ</strong><p>Xem các khung giờ phù hợp trước khi đặt.</p></div>
        <div><span className="benefit-symbol">▦</span><strong>Lịch sân rõ ràng</strong><p>Thông tin sân và lịch đặt được hiển thị minh bạch.</p></div>
        <div><span className="benefit-symbol">♡</span><strong>Dễ dàng bắt đầu</strong><p>Tìm sân theo môn thể thao và khu vực của bạn.</p></div>
      </section>

      <footer className="landing-footer" id="contact">
        <div id="about"><a className="landing-brand" href="/" aria-label="Sport Ground trang chủ"><span className="landing-brand-icon" aria-hidden="true"><span /></span><span>SportBooking<span className="landing-brand-domain">.vn</span></span></a><p>Tìm sân phù hợp, sẵn sàng cho cuộc chơi tiếp theo.</p></div>
        <div className="footer-links"><a href="#search">Tìm sân</a><a href="/owner?register=1">Đăng sân của bạn</a><a href="/login">Tài khoản</a></div>
        <small>© {new Date().getFullYear()} SportBooking.vn</small>
      </footer>
    </main>
  )
}

function RouteLoading() {
  return <div role="status" className="landing-loading">Đang tải nội dung…</div>
}

export default App
