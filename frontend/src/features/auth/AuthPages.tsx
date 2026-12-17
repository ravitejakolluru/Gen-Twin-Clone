import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { ThemeToggle } from '../theme/Theme'

const FactoryApp = lazy(() => import('../factory/FactoryApp').then(({ FactoryApp: component }) => ({ default: component })))

type SessionState = 'checking' | 'authenticated' | 'unauthenticated' | 'unavailable' | 'error'

function safeNextPath() {
  const requested = new URLSearchParams(window.location.search).get('next')
  return requested && requested.startsWith('/app/') && !requested.startsWith('//')
    ? requested
    : '/app/overview'
}

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const response = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email, password }),
      })
      const result = await response.json()
      if (!response.ok) {
        setError(result.error || 'Unable to sign in. Please try again.')
        return
      }
      window.location.assign(safeNextPath())
    } catch {
      setError('The sign-in service could not be reached. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <a className="login-back-link" href="/">← Back to GenTwin Vision</a>
      <ThemeToggle className="login-theme-toggle" />
      <div className="login-decoration login-decoration-one" />
      <div className="login-decoration login-decoration-two" />
      <section className="login-card">
        <a className="public-brand" href="/" aria-label="GenTwin Vision home">
          <span className="public-brand-mark"><i /><i /><i /></span>
          <span><strong>GENTWIN</strong><small>FACTORY INTELLIGENCE</small></span>
        </a>
        <div className="login-eyebrow"><span /> SECURE ADMIN ACCESS</div>
        <h1>Welcome back.</h1>
        <p>Sign in to open the GenTwin Vision monitoring console.</p>
        <form className="login-form" onSubmit={submit}>
          <label htmlFor="login-email">Administrator email</label>
          <input
            autoComplete="username"
            id="login-email"
            name="email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@company.com"
            required
            type="email"
            value={email}
          />
          <label htmlFor="login-password">Password</label>
          <input
            autoComplete="current-password"
            id="login-password"
            name="password"
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
            required
            type="password"
            value={password}
          />
          {error && <div className="login-error" role="alert">{error}</div>}
          <button className="login-submit" disabled={submitting} type="submit">
            {submitting ? 'Signing in…' : 'Sign in to factory console'} <span aria-hidden="true">→</span>
          </button>
        </form>
        <div className="login-security-note"><span>●</span> Protected administrator session <i /> HttpOnly cookie</div>
      </section>
      <div className="login-page-footer">GEN TWIN VISION <i /> SIMULATED FACTORY DATA</div>
    </main>
  )
}

export function ProtectedApp() {
  const [session, setSession] = useState<SessionState>('checking')

  useEffect(() => {
    let active = true
    fetch('/api/auth/session', { credentials: 'same-origin' })
      .then(async (response) => {
        if (response.status === 503) {
          if (active) setSession('unavailable')
          return
        }
        if (!response.ok) throw new Error('Session verification failed')
        const result = await response.json()
        if (!active) return
        if (result.authenticated) setSession('authenticated')
        else {
          const next = `${window.location.pathname}${window.location.search}`
          window.location.replace(`/login?next=${encodeURIComponent(next)}`)
        }
      })
      .catch(() => {
        if (active) setSession('error')
      })
    return () => { active = false }
  }, [])

  async function logout() {
    try {
      const response = await fetch('/api/auth/session', { method: 'DELETE', credentials: 'same-origin' })
      if (!response.ok) throw new Error('Sign out failed')
      window.location.replace('/login')
    } catch {
      setSession('error')
    }
  }

  if (session === 'authenticated') {
    return (
      <Suspense fallback={<main className="auth-status-page"><div className="auth-status-card"><p>Loading factory floor…</p></div></main>}>
        <FactoryApp onLogout={logout} />
      </Suspense>
    )
  }

  const configurationIssue = session === 'unavailable'
  const message = session === 'checking'
    ? 'Verifying secure administrator session…'
    : configurationIssue
      ? 'Administrator sign-in is not configured. Set GEN_TWIN_ADMIN_EMAIL, GEN_TWIN_ADMIN_PASSWORD and GEN_TWIN_SESSION_SECRET in the server environment.'
      : 'The sign-in service could not be reached. Check the deployment configuration and try again.'

  return (
    <main className="auth-status-page">
      <div className="auth-status-card">
        <span className="auth-status-mark">GT</span>
        <p>{message}</p>
        {configurationIssue && <a className="auth-status-link" href="/login">Go to administrator sign in</a>}
        {session === 'error' && <button className="auth-status-link" onClick={() => window.location.reload()} type="button">Try again</button>}
      </div>
    </main>
  )
}
