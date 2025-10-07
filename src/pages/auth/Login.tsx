import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import { useForm } from 'react-hook-form'

type FormValues = { username: string; password: string }
const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

function landingFor(user: any) {
  const raw = (user?.role ?? user?.userRole ?? user?.userType ?? '')
    .toString()
    .trim()
    .toLowerCase()

  // handle common variants safely
  const map: Record<string, string> = {
    employee: '/worker',
    emp: '/worker',
    employer: '/employer',
    admin: '/admin',
    superadmin: '/admin',
    'super-admin': '/admin',
    'super_admin': '/admin',
  }

  return map[raw] ?? '/'
}

export default function Login() {
  const nav = useNavigate()
  const [err, setErr] = useState<string | null>(null)

  const { register, handleSubmit, formState: { errors, isSubmitting } } =
    useForm<FormValues>({ defaultValues: { username: '', password: '' } })

  // If already logged in, redirect away from /login
  useEffect(() => {
    try {
      const existing = JSON.parse(localStorage.getItem('fixmate_user') || 'null')
      if (existing) nav(landingFor(existing), { replace: true })
    } catch {}
  }, [nav])

  async function onSubmit(values: FormValues) {
    setErr(null)
    try {
      const { data } = await axios.post(`${API}/user/login`, values)
      if (!data) return setErr('Invalid credentials')

      // Save + notify the app shell
      localStorage.setItem('fixmate_user', JSON.stringify(data))
      window.dispatchEvent(new Event('fixmate-auth'))

      nav(landingFor(data), { replace: true })
    } catch (e: any) {
      setErr(e?.response?.data?.message || e?.message || 'Login failed')
    }
  }

  return (
    <div className="max-w-md mx-auto mt-8 sm:mt-12">
      <div className="card p-6">
        <h2 className="text-xl font-semibold text-ink">Login</h2>
        <p className="text-sm text-ink/70 mt-1">Enter your credentials to continue.</p>

        {err && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {err}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 mt-4">
          <div>
            <label className="label">Username</label>
            <input className="input" {...register('username', { required: 'Username is required' })} />
            {errors.username && <p className="text-red-600 text-sm mt-1">{errors.username.message}</p>}
          </div>

          <div>
            <label className="label">Password</label>
            <input className="input" type="password" {...register('password', { required: 'Password is required' })} />
            {errors.password && <p className="text-red-600 text-sm mt-1">{errors.password.message}</p>}
          </div>

          <button className="btn btn-primary w-full" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Logging in…' : 'Login'}
          </button>
        </form>

        {/* actions footer — refined & aligned */}
        <div className="mt-6 border-t border-line pt-4">
          <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr_auto] items-center gap-3 text-sm text-muted">
            <Link to="/forgot" className="justify-self-start hover:text-ink hover:underline">
              Forgot password?
            </Link>
            <span className="justify-self-center text-center">Didn’t get the email?</span>
            <span className="justify-self-end">
              <span className="hover:text-ink hover:underline cursor-default">Check your spam</span>
            </span>
          </div>

          <div className="mt-3 text-center">
            <Link to="/register" className="link-cta text-sm">Create account</Link>
          </div>
        </div>
      </div>
    </div>
  )
}