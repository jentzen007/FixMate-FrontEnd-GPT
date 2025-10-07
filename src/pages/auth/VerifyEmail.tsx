import { useEffect, useState } from 'react'
import axios from 'axios'
import { Link, useSearchParams } from 'react-router-dom'

const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

export default function VerifyEmail() {
  const [sp] = useSearchParams()
  const [state, setState] = useState<'idle' | 'ok' | 'error'>('idle')
  const [msg, setMsg] = useState<string>('Verifying…')

  useEffect(() => {
    // Accept multiple possible param names from the email link
    const token = sp.get('token') || sp.get('tokenId');
    const userId = sp.get('userId') || sp.get('user') || sp.get('id');

    if (!token || !userId) {
      setState('error');
      setMsg('Invalid verification link: missing token or user id.');
      return;
    }

    (async () => {
      try {
        // If your backend expects tokenId + userId, rename here:
        await axios.get(`${API}/auth/verify`, {
          params: { token: token,userId: userId }   // ← change keys to match your API
        });
        setState('ok');
        setMsg('Your email is verified! You can log in now.');
      } catch (e: any) {
        setState('error');
        setMsg(e?.response?.data?.message || 'Verification failed. The link may be expired or already used.');
      }
    })();
  }, [sp]);

  return (
    <div className="max-w-md mx-auto">
      <div className="card p-6">
        <h2 className="text-xl font-semibold text-ink">Email verification</h2>
        <p className={`mt-3 text-sm ${state === 'error' ? 'text-red-700' : 'text-muted'}`}>
          {msg}
        </p>

        {state === 'ok' && (
          <div className="mt-4">
            <Link to="/login" className="btn btn-primary w-full">Go to Login</Link>
          </div>
        )}

        {state === 'error' && (
          <div className="mt-4 space-y-2">
            <Link to="/" className="btn w-full">Back to Home</Link>
            <Link to="/register" className="btn w-full">Create account</Link>
          </div>
        )}
      </div>
    </div>
  )
}