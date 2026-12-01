import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  RiCalendarCheckLine,
  RiLockLine,
  RiTeamLine,
  RiUserHeartLine,
  RiShieldCheckLine,
} from 'react-icons/ri'
import { useSession } from '../../stores/session'
import { postLoginPath } from '../../lib/auth'
import Button from '../../components/ui/Button'
import { FormField, Input } from '../../components/ui/FormField'
import { PasswordField } from '../../components/ui/PasswordField'
import ThemedLogo from '../../components/ui/ThemedLogo'
import ThemeToggle from '../../components/ui/ThemeToggle'
import { FieldError } from '../../components/ui/States'
import './LoginPage.css'

const portalAreas = [
  { icon: RiCalendarCheckLine, label: 'Appointments & schedules' },
  { icon: RiUserHeartLine, label: 'Client care & records' },
  { icon: RiTeamLine, label: 'Team operations' },
]

export default function LoginPage() {
  const { login } = useSession()
  const navigate = useNavigate()
  const location = useLocation()
  const fromPath = location.state?.from?.pathname
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (!email.trim()) {
      setError('Enter the email on your account.')
      return
    }
    if (!password) {
      setError('Enter your password.')
      return
    }

    setError('')
    setSubmitting(true)
    try {
      const result = await login(email, password)
      if (result?.mfaRequired) {
        navigate('/mfa', { replace: true, state: { from: location.state?.from } })
        return
      }
      navigate(postLoginPath(result, fromPath), { replace: true })
    } catch (err) {
      setError(err.message ?? 'Could not sign you in. Check your email and password.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <header className="login-topbar">
        <div className="login-brand-mark"><ThemedLogo /></div>
        <ThemeToggle className="login-theme-toggle" />
      </header>

      <div className="login-layout">
        <section className="login-story" aria-labelledby="login-story-title">
          <p className="login-eyebrow">THE BEAUTY HOUSE PORTAL</p>
          <h1 id="login-story-title">Care for your business, with room to breathe.</h1>
          <p className="login-story-copy">
            A thoughtful workspace for the people who make every visit feel special.
          </p>
          <ul className="login-areas">
            {portalAreas.map(({ icon: Icon, label }) => (
              <li key={label}>
                <span className="login-area-icon"><Icon aria-hidden="true" /></span>
                <span>{label}</span>
              </li>
            ))}
          </ul>
          <div className="login-story-note">
            <span className="login-note-rule" aria-hidden="true" />
            <p>Good care starts with the details.</p>
          </div>
        </section>

        <section className="login-panel" aria-labelledby="login-title">
          <div className="login-card">
            <div className="login-card-kicker">
              <RiLockLine aria-hidden="true" />
              <span>SECURE TEAM ACCESS</span>
            </div>
            <h2 id="login-title">Welcome back</h2>
            <p className="login-card-lede">Sign in with your work account to continue.</p>

            <form onSubmit={handleSubmit} className="login-form">
              <FormField label="Work email" required>
                <Input
                  type="email"
                  name="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  required
                />
              </FormField>

              <FormField label="Password" required>
                <PasswordField
                  name="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  required
                />
              </FormField>

              <div className="login-forgot-row">
                <Link to="/forgot-password">Forgot password?</Link>
              </div>

              <div className="login-error"><FieldError message={error} /></div>

              <Button
                type="submit"
                loading={submitting}
                loadingText="Signing in…"
                className="login-submit"
                size="lg"
              >
                Sign in
              </Button>
            </form>
          </div>

          <p className="login-security-note">
            <RiShieldCheckLine aria-hidden="true" />
            For authorized salon staff and administrators only.
          </p>
        </section>
      </div>

      <footer className="login-footer">BEAUTY HOUSE <span aria-hidden="true">·</span> MANAGEMENT PORTAL</footer>
    </main>
  )
}
