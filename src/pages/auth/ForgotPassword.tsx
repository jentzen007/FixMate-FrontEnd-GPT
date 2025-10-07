import { useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'

const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

export default function ForgotPassword() {
  const [username, setUsername] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!username.trim()) return
    setSubmitting(true); setMsg(null)
    try {
      // Backend: POST /user/forgetPassword?username=
      await axios.post(`${API}/user/forgetPassword`, null, { params: { username } })
    } catch {
      // ignore error to prevent user enumeration
    } finally {
      setMsg('If that account exists, a reset link has been emailed.')
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-md mx-auto">
      <div className="card p-6">
        <h1 className="text-xl font-semibold text-ink">Forgot your password?</h1>
        <p className="text-sm text-muted mt-1">Enter your username and we’ll email a reset link.</p>

        <form onSubmit={submit} className="mt-4 space-y-3">
          <div>
            <label className="label">Username</label>
            <input
              className="input"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="your_username"
              autoFocus
            />
          </div>

          <button type="submit" className="btn btn-primary w-full" disabled={submitting}>
            {submitting ? 'Sending…' : 'Send reset link'}
          </button>

          {msg && <div className="rounded-xl bg-surface-2 p-3 text-sm text-ink/80">{msg}</div>}

          <div className="text-center text-sm mt-2">
            <Link to="/login" className="text-ink hover:underline">Back to login</Link>
          </div>
        </form>
      </div>
    </div>
  )
}