import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

const root = createRoot(document.getElementById('root')!)

// Mục 2: cổng chủ sân tại /owner, tải riêng để không ảnh hưởng các trang khác.
if (window.location.pathname.startsWith('/owner')) {
  void import('./features/owner/OwnerApp.tsx').then(({ default: OwnerApp }) =>
    root.render(
      <StrictMode>
        <OwnerApp />
      </StrictMode>,
    ),
  )
} else {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
