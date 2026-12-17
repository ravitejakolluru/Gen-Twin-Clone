import { LoginPage, ProtectedApp } from '../features/auth/AuthPages'
import { PublicSite } from '../features/public/PublicSite'

export function App() {
  const path = window.location.pathname
  if (path === '/login') return <LoginPage />
  if (path === '/app' || path.startsWith('/app/')) return <ProtectedApp />
  if (path === '/') return <PublicSite />
  return <PublicSite />
}
