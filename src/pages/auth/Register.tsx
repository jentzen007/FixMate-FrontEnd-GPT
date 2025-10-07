// pages/auth/Register.tsx
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import axios from 'axios'
import { Link } from 'react-router-dom'
import { SKILLS, ALL_SKILLS } from '../../data/skills'

const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

// Schema: role normalized to lowercase for the UI, validated as 'employer' | 'employee'
const schema = z.object({
  name: z.string().min(2, 'Name is required'),
  username: z.string().min(3, 'Username is required'),
  emailId: z.string().email('Valid email required'),
  password: z.string().min(6, 'Min 6 characters'),
  role: z.preprocess(
    (v) => String(v ?? '').toLowerCase(),
    z.enum(['employer', 'employee'], { required_error: 'Pick a role' })
  ),
  skills: z.array(z.string()).optional(),
  addressLine1: z.string().min(5, 'Address line is required'),
  addressLine2: z.string().optional(),
  city: z.string().min(2, 'City is required'),
  state: z.string().min(2, 'State is required'),
  pincode: z.string().min(3, 'PIN/ZIP is required'),
  country: z.string().min(2, 'Country is required')
})
type FormData = z.infer<typeof schema>

type Level = 'ALL' | 'LOW' | 'MEDIUM' | 'HIGH' | 'DANGEROUS'

export default function Register() {
  const [err, setErr] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [level, setLevel] = useState<Level>('ALL')
  const [showPass, setShowPass] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting }
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      skills: [],
      country: 'India'
    }
  })

  const role = watch('role') // 'employer' | 'employee'
  const password = watch('password') || ''
  const selectedSkills = watch('skills') || []

  // ---------- Password strength ----------
  const pass = useMemo(() => analyzePassword(password), [password])

  // ---------- Skills filtering ----------
  const filteredNames = useMemo(() => {
    const q = query.trim().toLowerCase()
    return SKILLS.filter(s => {
      if (level !== 'ALL' && s.level !== level) return false
      if (!q) return true
      return s.name.toLowerCase().includes(q)
    }).map(s => s.name)
  }, [query, level])

  function toggleSkill(name: string) {
    const next = new Set(selectedSkills)
    if (next.has(name)) next.delete(name)
    else next.add(name)
    setValue('skills', Array.from(next))
  }

  function composeLocation(d: FormData) {
    const parts = [
      d.addressLine1,
      d.addressLine2 && d.addressLine2.trim() ? d.addressLine2 : undefined,
      d.city,
      d.state,
      d.pincode,
      d.country
    ].filter(Boolean)
    return parts.join(', ')
  }

  async function onSubmit(data: FormData) {
    setErr(null); setOk(null)

    if (data.role === 'employee' && (!data.skills || data.skills.length === 0)) {
      setErr('Please pick at least one skill for Employee accounts.')
      return
    }

    const cleanSkills = (data.skills || []).filter(n => ALL_SKILLS.includes(n))
    const location = composeLocation(data)

    // Send LOWERCASE role to backend (employer | employee)
    const payload: any = {
      name: data.name,
      username: data.username,
      password: data.password,
      emailId: data.emailId,
      role: data.role,        // <- lowercase all the way
      location
    }
    if (data.role === 'employee' && cleanSkills.length) {
      payload.skills = cleanSkills
    }

    try {
      await axios.post(`${API}/user/addUser`, payload)
      setOk('Account created! We emailed a verification link. Please verify before logging in.')
      localStorage.removeItem('fixmate_pending_address')
    } catch (e: any) {
      setErr(e?.response?.data?.message || e?.message || 'Sign up failed')
    }
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="card p-6">
        <h2 className="text-xl font-semibold text-ink">Create your account</h2>
        <p className="text-sm text-ink/70 mt-1">
          Choose your role, enter your address (we’ll store it as <code>location</code>), and verify your email to log in.
        </p>

        {err && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {err}
          </div>
        )}
        {ok && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            {ok}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 mt-4">
          {/* Basic info */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Full Name</label>
              <input className="input" placeholder="e.g., John Doe" {...register('name')} />
              {errors.name && <p className="text-red-600 text-sm mt-1">{errors.name.message}</p>}
            </div>

            <div>
              <label className="label">Username</label>
              <input className="input" placeholder="e.g., john@fixmate.com" {...register('username')} />
              {errors.username && <p className="text-red-600 text-sm mt-1">{errors.username.message}</p>}
            </div>

            <div>
              <label className="label">Email</label>
              <input className="input" type="email" placeholder="johndoe@gmail.com" {...register('emailId')} />
              {errors.emailId && <p className="text-red-600 text-sm mt-1">{errors.emailId.message}</p>}
            </div>

            <div className="relative">
              <label className="label">Password</label>
              <input
                className="input pr-20"
                type={showPass ? 'text' : 'password'}
                placeholder="At least 6 characters"
                {...register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPass(v => !v)}
                className="absolute right-2 top-[34px] text-sm px-2 py-1 rounded-lg hover:bg-black/[0.05]"
                aria-label={showPass ? 'Hide password' : 'Show password'}
              >
                {showPass ? 'Hide' : 'Show'}
              </button>
              {/* Strength meter */}
              <div className="mt-2">
                <div className="h-2 w-full rounded-full bg-black/[0.06] overflow-hidden">
                  <div
                    className={`h-2 ${pass.color}`}
                    style={{ width: `${pass.percent}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs text-muted mt-1">
                  <span>Password strength: <b className="text-ink/80">{pass.label}</b></span>
                  <span>{pass.hints}</span>
                </div>
              </div>
              {errors.password && <p className="text-red-600 text-sm mt-1">{errors.password.message}</p>}
            </div>
          </div>

          {/* Role Selector — modern cards */}
          <div>
            <label className="label">Select Role</label>
            <div className="grid sm:grid-cols-2 gap-3">
              <RoleCard
                label="Employer"
                active={role === 'employer'}
                onClick={() => setValue('role', 'employer', { shouldValidate: true })}
                description="Post jobs, manage work, set fares"
              />
              <RoleCard
                label="Employee"
                active={role === 'employee'}
                onClick={() => setValue('role', 'employee', { shouldValidate: true })}
                description="Find gigs by skills and location"
              />
            </div>
            {errors.role && <p className="text-red-600 text-sm mt-1">{errors.role.message}</p>}
          </div>

          {/* Address (detailed; will be composed to `location`) */}
          <div>
            <label className="label">Address</label>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <input className="input" placeholder="Address line 1" {...register('addressLine1')} />
                {errors.addressLine1 && <p className="text-red-600 text-sm mt-1">{errors.addressLine1.message}</p>}
              </div>
              <div className="sm:col-span-2">
                <input className="input" placeholder="Address line 2 (optional)" {...register('addressLine2')} />
              </div>
              <div>
                <input className="input" placeholder="City" {...register('city')} />
                {errors.city && <p className="text-red-600 text-sm mt-1">{errors.city.message}</p>}
              </div>
              <div>
                <input className="input" placeholder="State" {...register('state')} />
                {errors.state && <p className="text-red-600 text-sm mt-1">{errors.state.message}</p>}
              </div>
              <div>
                <input className="input" placeholder="PIN / ZIP" {...register('pincode')} />
                {errors.pincode && <p className="text-red-600 text-sm mt-1">{errors.pincode.message}</p>}
              </div>
              <div>
                <input className="input" placeholder="Country" {...register('country')} />
                {errors.country && <p className="text-red-600 text-sm mt-1">{errors.country.message}</p>}
              </div>
            </div>
          </div>

          {/* Skills (visible once a role is chosen; required if Employee) */}
          {role && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="label">
                  Skills {role === 'employee' && <span className="text-xs text-red-600">(required)</span>}
                </label>
                <span className="text-xs text-muted">{selectedSkills.length} selected</span>
              </div>

              {/* Level filter (pills) + search */}
              <div className="flex flex-wrap items-center gap-2">
                <LevelPill value="ALL" current={level} onSelect={setLevel} />
                <LevelPill value="LOW" current={level} onSelect={setLevel} />
                <LevelPill value="MEDIUM" current={level} onSelect={setLevel} />
                <LevelPill value="HIGH" current={level} onSelect={setLevel} />
                <LevelPill value="DANGEROUS" current={level} onSelect={setLevel} />
                <div className="ml-auto w-full sm:w-64">
                  <input
                    className="input"
                    placeholder="Search skills…"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                  />
                </div>
              </div>

              {/* Grid */}
              <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-72 overflow-auto pr-1">
                {filteredNames.map(name => {
                  const active = selectedSkills.includes(name)
                  const lvl = SKILLS.find(s => s.name === name)?.level || 'LOW'
                  const badge =
                    lvl === 'DANGEROUS' ? 'bg-red-100 text-red-700 border-red-200' :
                    lvl === 'HIGH' ? 'bg-orange-100 text-orange-700 border-orange-200' :
                    lvl === 'MEDIUM' ? 'bg-yellow-100 text-yellow-700 border-yellow-200' :
                    'bg-emerald-100 text-emerald-700 border-emerald-200'
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => toggleSkill(name)}
                      className={[
                        'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm',
                        active ? 'border-teal bg-teal/10 text-ink' : 'border-gray-300 hover:bg-black/[0.03] text-ink/80'
                      ].join(' ')}
                      title={name}
                    >
                      <span className="truncate">{name}</span>
                      <span className={`ml-2 shrink-0 rounded-lg border px-2 py-0.5 text-[10px] ${badge}`}>
                        {lvl}
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* Selected chips */}
              {selectedSkills.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {selectedSkills.map(s => (
                    <span key={s} className="inline-flex items-center gap-1 rounded-full bg-black/[0.06] px-3 py-1 text-xs">
                      {s}
                      <button type="button" className="opacity-60 hover:opacity-100" onClick={() => toggleSkill(s)} aria-label={`Remove ${s}`}>
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <button className="btn btn-primary w-full" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Creating…' : 'Sign up'}
          </button>

          <div className="text-sm text-ink/70 text-center">
            Already verified your email? <Link to="/login" className="link">Log in</Link>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ------------ UI helpers ------------ */

function RoleCard({
  label, active, onClick, description
}: { label: 'Employer' | 'Employee'; active: boolean; onClick: () => void; description: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'w-full text-left rounded-2xl border px-4 py-3 transition',
        active ? 'border-teal bg-teal/10' : 'border-gray-300 hover:bg-black/[0.03]'
      ].join(' ')}
      aria-pressed={active}
    >
      <div className="flex items-center justify-between">
        <div>
          <div className="font-medium text-ink">{label}</div>
          <div className="text-xs text-muted">{description}</div>
        </div>
        <div className={[
          'ml-3 inline-flex h-6 w-6 items-center justify-center rounded-full border',
          active ? 'border-teal bg-teal/20' : 'border-gray-300'
        ].join(' ')}>
          {active ? '✓' : ''}
        </div>
      </div>
    </button>
  )
}

function LevelPill({
  value, current, onSelect
}: { value: Level; current: Level; onSelect: (v: Level) => void }) {
  const isActive = current === value
  const base = 'px-3 py-1.5 rounded-full text-xs border transition'
  const active = 'bg-ink text-white border-ink'
  const idle = 'text-ink/80 border-gray-300 hover:bg-black/[0.04]'
  return (
    <button type="button" className={`${base} ${isActive ? active : idle}`} onClick={() => onSelect(value)}>
      {value[0] + value.slice(1).toLowerCase()}
    </button>
  )
}

function analyzePassword(pw: string): { percent: number; label: string; color: string; hints: string } {
  if (!pw) return { percent: 0, label: 'Empty', color: 'bg-gray-300', hints: '' }
  let score = 0
  const hasLower = /[a-z]/.test(pw)
  const hasUpper = /[A-Z]/.test(pw)
  const hasNumber = /\d/.test(pw)
  const hasSymbol = /[^A-Za-z0-9]/.test(pw)
  const length = pw.length

  if (length >= 6) score += 1
  if (length >= 10) score += 1
  const variety = [hasLower, hasUpper, hasNumber, hasSymbol].filter(Boolean).length
  if (variety >= 2) score += 1
  if (variety >= 3) score += 1
  if (length >= 14 && variety === 4) score += 1

  const percent = Math.min(100, (score / 5) * 100)
  const label = score <= 1 ? 'Weak' : score === 2 ? 'Fair' : score === 3 ? 'Good' : 'Strong'
  const color = score <= 1 ? 'bg-red-400' : score === 2 ? 'bg-yellow-400' : score === 3 ? 'bg-emerald-500' : 'bg-emerald-600'
  const hints = !hasNumber ? 'add a number' : !hasUpper ? 'add uppercase' : !hasSymbol ? 'add a symbol' : length < 12 ? 'use 12+ chars' : 'nice!'
  return { percent, label, color, hints }
}