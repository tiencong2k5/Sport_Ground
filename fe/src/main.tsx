import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

const root = createRoot(document.getElementById('root')!)

const path = window.location.pathname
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
          : Promise.resolve(App)

void route.then((Page) =>
  root.render(
    <StrictMode>
      <Page />
    </StrictMode>,
  ),
)
