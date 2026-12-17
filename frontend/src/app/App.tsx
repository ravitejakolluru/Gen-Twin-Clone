import { LoginPage, ProtectedApp } from '../features/auth/AuthPages'
import { PublicSite } from '../features/public/PublicSite'
import { ThemeProvider } from '../features/theme/Theme'

export function App() {
  return (
    <ThemeProvider>
      <AppRoutes />
    </ThemeProvider>
  )
}

function AppRoutes() {
  const path = window.location.pathname
  if (path === '/login') return <LoginPage />
  if (path === '/app' || path.startsWith('/app/')) return <ProtectedApp />
  if (path === '/') return <PublicSite />
  return <PublicSite />
}
