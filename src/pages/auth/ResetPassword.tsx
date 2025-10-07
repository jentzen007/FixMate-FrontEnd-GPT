// src/pages/auth/ResetPassword.tsx
import { useEffect, useState } from 'react'
import { useSearchParams, Link, useNavigate } from 'react-router-dom'
import axios from 'axios'

const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

export default function ResetPassword() {
  const [params] = useSearchParams()
  const nav = useNavigate()

  // from the link: /reset-password?tokenId=...&userId=...
  const tokenId = params.get('tokenId') || ''
  const userId  = params.get('userId')  || ''

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [show, setShow] = useState(false)

  useEffect(() => {
    if (!tokenId || !userId) {
      setError('Invalid or incomplete reset link.')
    }
  }, [tokenId, userId])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!tokenId || !userId) return
    if (!password.trim()) return setError('Please enter a new password.')
    if (password.length < 6) return setError('Password must be at least 6 characters.')
    if (password !== confirm) return setError('Passwords do not match.')

    setSubmitting(true); setError(null); setMsg(null)
    try {
      // Backend expects: PUT /user/resetPassword?tokenId=...
      // Body is a User JSON with id + password
      await axios.put(
        `${API}/user/resetPassword`,
        { id: userId, password },
        { params: { tokenId } }
      )
      setMsg('Password reset successful. Redirecting to login…')
      setTimeout(() => nav('/login', { replace: true }), 900)
    } catch (e: any) {
      const m = e?.response?.data || e?.message || 'Reset failed'
      setError(String(m))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-md mx-auto">
      <div className="card p-6">
        <h1 className="text-xl font-semibold text-ink">Reset Password</h1>
        <p className="text-sm text-muted mt-1">Set a new password for your account.</p>

        <form onSubmit={submit} className="mt-4 space-y-3">
          <div>
            <label className="label">New password</label>
            <div className="relative">
              <input
                className="input pr-16"
                type={show ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
              />
              <button
                type="button"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-sm text-muted hover:text-ink"
                onClick={() => setShow(s => !s)}
              >
                {show ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <div>
            <label className="label">Confirm password</label>
            <input
              className="input"
              type={show ? 'text' : 'password'}
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
              placeholder="Repeat password"
              autoComplete="new-password"
            />
          </div>

          {error && (
            <div className="rounded-2xl border border-red-200 bg-red-50 text-red-700 text-sm p-3">
              {error}
            </div>
          )}
          {msg && (
            <div className="rounded-2xl bg-surface-2 text-ink/80 text-sm p-3">
              {msg}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary w-full"
            disabled={submitting || !tokenId || !userId}
          >
            {submitting ? 'Resetting…' : 'Reset password'}
          </button>

          <div className="text-center text-sm mt-2">
            <Link to="/login" className="text-ink hover:underline">Back to login</Link>
          </div>
        </form>
      </div>
    </div>
  )
}