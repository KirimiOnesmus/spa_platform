import ThemeToggle from './ThemeToggle'
import ThemedLogo from './ThemedLogo'
import { RiCalendarCheckLine, RiTeamLine, RiUserHeartLine } from 'react-icons/ri'
import './AuthScreen.css'

export default function AuthScreen({ title, lede, icon: Icon, mark, children, footer }) {
  return (
    <main className="auth-page">
      <header className="auth-topbar">
        <ThemedLogo className="auth-logo" />
        <ThemeToggle className="auth-theme-toggle" />
      </header>
      <div className="auth-layout">
        <section className="auth-story" aria-label="Beauty House workspace">
          <p className="auth-eyebrow">THE BEAUTY HOUSE PORTAL</p>
          <h2>Care for your business, with room to breathe.</h2>
          <p className="auth-story-copy">A thoughtful workspace for the people who make every visit feel special.</p>
          <ul className="auth-highlights">
            <li><span><RiCalendarCheckLine aria-hidden="true" /></span>Appointments and schedules</li>
            <li><span><RiUserHeartLine aria-hidden="true" /></span>Client care and records</li>
            <li><span><RiTeamLine aria-hidden="true" /></span>Team operations</li>
          </ul>
          <p className="auth-story-note">Good care starts with the details.</p>
        </section>
        <section className="auth-panel" aria-labelledby="auth-title">
          <div className="auth-heading">
            {mark}
            {Icon ? <div className="auth-icon"><Icon aria-hidden="true" /></div> : null}
            <h1 id="auth-title">{title}</h1>
            {lede ? <p>{lede}</p> : null}
          </div>
          <div className="auth-card">{children}</div>
          {footer}
          <p className="auth-security-note">Secure access to your management workspace</p>
        </section>
      </div>
    </main>
  )
}
