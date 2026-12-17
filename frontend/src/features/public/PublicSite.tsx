import { useEffect, useState } from 'react'
import { ThemeToggle } from '../theme/Theme'

const TECHNOLOGIES = ['React', 'TypeScript', 'React Three Fiber', 'Three.js', 'Vite', 'CSS']

const USE_CASES = [
  {
    number: '01',
    title: 'Monitor every station',
    description: 'See machine status, simulated sensor values and production counts across four dedicated factory rooms.',
    tone: 'violet',
  },
  {
    number: '02',
    title: 'Respond to machine alerts',
    description: 'Spot warning, critical and offline conditions, inspect the affected station and review its production line.',
    tone: 'cyan',
  },
  {
    number: '03',
    title: 'Explore the digital twin',
    description: 'Orbit the 3D floor, select a machine and run or pause the in-browser factory simulation.',
    tone: 'orange',
  },
]

export function PublicSite() {
  const [sessionStatus, setSessionStatus] = useState<'checking' | 'authenticated' | 'anonymous' | 'unavailable' | 'error'>('checking')
  const [logoutError, setLogoutError] = useState('')

  useEffect(() => {
    let active = true
    fetch('/api/auth/session', { credentials: 'same-origin' })
      .then(async (response) => {
        if (response.status === 503) {
          if (active) setSessionStatus('unavailable')
          return
        }
        if (!response.ok) throw new Error('Session verification failed')
        const result = await response.json()
        if (active) setSessionStatus(result.authenticated ? 'authenticated' : 'anonymous')
      })
      .catch(() => {
        if (active) setSessionStatus('error')
      })
    return () => { active = false }
  }, [])

  async function logout() {
    setLogoutError('')
    try {
      const response = await fetch('/api/auth/session', { method: 'DELETE', credentials: 'same-origin' })
      if (!response.ok) throw new Error('Sign out failed')
      window.location.replace('/')
    } catch {
      setLogoutError('Could not sign out. Please try again.')
    }
  }

  return (
    <div className="public-site">
      <header className="public-header">
        <a className="public-brand" href="/" aria-label="GenTwin Vision home">
          <span className="public-brand-mark"><i /><i /><i /></span>
          <span><strong>GENTWIN</strong><small>FACTORY INTELLIGENCE</small></span>
        </a>
        <nav className="public-nav" aria-label="Public site navigation">
          <a href="#platform">Platform</a>
          <a href="#use-cases">Use cases</a>
          <a href="#technology">Technology</a>
        </nav>
        <ThemeToggle className="public-theme-toggle" />
        <div className="public-session-actions">
          {sessionStatus === 'authenticated' ? (
            <>
              <a className="public-console-link" href="/app/overview">Open console</a>
              <button className="public-login-link" onClick={logout} type="button">Log out <span aria-hidden="true">↗</span></button>
            </>
          ) : (
            <a className="public-login-link" href="/login">Admin login <span aria-hidden="true">↗</span></a>
          )}
        </div>
        {logoutError && <span className="public-logout-error" role="alert">{logoutError}</span>}
      </header>

      <main>
        <section className="public-hero" id="platform">
          <div className="hero-copy">
            <div className="hero-eyebrow"><span /> DIGITAL FACTORY / LIVE SIMULATION</div>
            <h1>See your factory<br /><span>come together.</span></h1>
            <p className="hero-description">
              A 3D smart-factory twin for exploring production rooms, machine health and operating alerts in one place.
            </p>
            <div className="hero-actions">
              <a className="hero-primary" href="/login">Open factory console <span aria-hidden="true">→</span></a>
              <a className="hero-secondary" href="#use-cases">Explore the platform</a>
            </div>
            <div className="hero-footnote"><span className="status-pulse" /> SIMULATED DATA <i /> NO HARDWARE CONNECTED</div>
          </div>

          <div className="hero-visual" aria-label="Illustration of the four-room digital factory">
            <div className="visual-orbit orbit-one" />
            <div className="visual-orbit orbit-two" />
            <div className="visual-glow glow-violet" />
            <div className="visual-glow glow-cyan" />
            <div className="visual-caption"><span>GEN TWIN VISION</span><b>FACTORY FLOOR / 3D</b></div>
            <div className="factory-preview">
              <div className="preview-aisle" />
              {[
                ['FABRICATION', 'LINE FAB-01', 'violet'],
                ['ASSEMBLY', 'LINE ASM-02', 'orange'],
                ['INSPECTION', 'QUALITY GATE', 'cyan'],
                ['PACKAGING', 'LINE PKG-04', 'pink'],
              ].map(([room, detail, tone], index) => (
                <div className={`preview-room preview-room-${index + 1}`} key={room}>
                  <span className={`preview-status status-${tone}`} />
                  <strong>{room}</strong>
                  <small>{detail}</small>
                  <div className="preview-machines">
                    <i /><i /><i />
                  </div>
                </div>
              ))}
            </div>
            <div className="preview-readout readout-machines"><span>CONNECTED IN TWIN</span><strong>12 <small>machines</small></strong></div>
            <div className="preview-readout readout-alerts"><span>ACTIVE CONDITIONS</span><strong><i /> 04 <small>simulated</small></strong></div>
            <div className="preview-orbit-dot dot-one" />
            <div className="preview-orbit-dot dot-two" />
          </div>
        </section>

        <section className="public-stats" aria-label="Factory model summary">
          <div><strong>04</strong><span>SEPARATE PRODUCTION ROOMS</span></div>
          <div><strong>12</strong><span>INDIVIDUAL MACHINE MODELS</span></div>
          <div><strong>01</strong><span>UNIFIED DIGITAL FLOOR</span></div>
          <div><strong>RUN</strong><span>PAUSE / RESET CONTROLS</span></div>
        </section>

        <section className="public-use-cases" id="use-cases">
          <div className="section-intro">
            <div className="public-section-kicker">BUILT FOR THE FACTORY FLOOR</div>
            <h2>One view. More ways to understand your operation.</h2>
            <p>Explore the operating picture without mistaking a simulation for connected plant equipment.</p>
          </div>
          <div className="use-case-grid">
            {USE_CASES.map((item) => (
              <article className={`use-case-card tone-${item.tone}`} key={item.number}>
                <div className="use-case-top"><span>{item.number}</span><i /></div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="public-technology" id="technology">
          <div className="technology-copy">
            <div className="public-section-kicker">THE PLATFORM</div>
            <h2>Industrial context,<br />made explorable.</h2>
            <p>Use the twin to tour production areas, inspect individual machine models, compare line status, and triage simulated alerts. All machine telemetry shown in this public demo is simulated.</p>
            <a className="technology-link" href="/login">Enter the monitoring console <span aria-hidden="true">→</span></a>
          </div>
          <div className="technology-panel">
            <div className="technology-panel-heading"><span>FRONTEND TECHNOLOGY</span><i>01 / 06</i></div>
            <div className="technology-chips">
              {TECHNOLOGIES.map((technology, index) => <span className={`tech-chip tech-chip-${index + 1}`} key={technology}>{technology}</span>)}
            </div>
            <div className="technology-note">
              <span className="note-icon">i</span>
              <p>3D monitoring and simulation are available in this build. Hardware, backend and live computer-vision services are not connected.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="public-footer">
        <a className="public-brand" href="/">
          <span className="public-brand-mark"><i /><i /><i /></span>
          <span><strong>GENTWIN</strong><small>FACTORY INTELLIGENCE</small></span>
        </a>
        <span>SMART FACTORY DIGITAL TWIN <i /> SIMULATION ONLY</span>
        <a href="/login">Administrator access</a>
      </footer>
    </div>
  )
}
