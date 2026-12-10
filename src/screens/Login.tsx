import { useState, type FormEvent } from 'react'
import { redirectUrl, supabase } from '../lib/supabase'

const EMAIL_KEY = 'wardrobe:last-email'

export function Login() {
  const [email, setEmail] = useState(() => localStorage.getItem(EMAIL_KEY) ?? '')
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const send = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    localStorage.setItem(EMAIL_KEY, email.trim())
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      // Single-user app: never create accounts from the login screen.
      options: { emailRedirectTo: redirectUrl(), shouldCreateUser: false },
    })
    setBusy(false)
    if (error) setError(error.message)
    else setSent(true)
  }

  const verify = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' })
    setBusy(false)
    if (error) setError(error.message)
  }

  return (
    <main className="login">
      <h1>Wardrobe</h1>
      {!sent ? (
        <form onSubmit={send} className="stack">
          <label className="field">
            <span>Email</span>
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button className="btn btn--primary" disabled={busy}>
            {busy ? 'Sending…' : 'Email me a sign-in link'}
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="stack">
          <p>
            Check <b>{email}</b> and tap the link. Open it on this device, in this browser.
          </p>
          <p className="muted">If the email shows a code instead, enter it here:</p>
          <label className="field">
            <span>Code</span>
            <input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <button className="btn btn--primary" disabled={busy || !code.trim()}>
            Sign in with code
          </button>
          <button type="button" className="btn" onClick={() => setSent(false)}>
            Use a different email
          </button>
        </form>
      )}
      {error && <p className="error">{error}</p>}
    </main>
  )
}
