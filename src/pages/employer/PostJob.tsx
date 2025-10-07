// src/pages/employer/PostJob.tsx
import { useState } from 'react'
import axios from 'axios'
import { Link, useNavigate } from 'react-router-dom'
import DurationWheel from '../../components/DurationWheel'   // ← wheel component

const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

type Skill = 'LOW' | 'MEDIUM' | 'HIGH' | 'DANGEROUS'
const pad2 = (n: number) => String(Math.max(0, n)).padStart(2, '0')
const buildDuration = (d: number, h: number, m: number) => `${pad2(d)}:${pad2(h)}:${pad2(m)}`
function getUser() { try { return JSON.parse(localStorage.getItem('fixmate_user') || 'null') } catch { return null } }

export default function PostJob() {
  const me = getUser()
  const nav = useNavigate()

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [address, setAddress] = useState('')
  const [skill, setSkill] = useState<Skill>('LOW')
  const [fare, setFare] = useState<number | ''>('')

  // duration state (DD:HH:MM)
  const [days, setDays] = useState(0)
  const [hours, setHours] = useState(0)
  const [minutes, setMinutes] = useState(0)
  const [duration, setDuration] = useState(() => buildDuration(0, 0, 0))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!me?.id) return alert('Please log in as an employer.')
    if (!title.trim()) return alert('Title is required')
    if (!address.trim()) return alert('Address is required')

    try {
      await axios.post(
        `${API}/jobs/addJob`,
        {
          title: title.trim(),
          description: description.trim(),
          address: address.trim(),
          skill,
          fare: fare === '' ? undefined : Number(fare),
          employerId: me.id,
        },
        { params: { time: duration } } // ← DD:HH:MM
      )
      alert('Job posted!')
      nav('/employer', { replace: true })
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || 'Failed to post job')
    }
  }

  function clearForm() {
    setTitle(''); setDescription(''); setAddress(''); setSkill('LOW'); setFare('')
    setDays(0); setHours(0); setMinutes(0); setDuration(buildDuration(0, 0, 0))
  }

  if (!me?.id) {
    return (
      <div className="card p-6">
        <h1 className="text-lg font-semibold text-ink">Post a Job</h1>
        <p className="text-sm text-muted mt-2">You’re not logged in.</p>
        <div className="mt-4 flex gap-2">
          <Link to="/login" className="btn btn-primary">Login</Link>
          <Link to="/register" className="btn">Sign up</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Post a Job</h1>
          <p className="text-sm text-muted">Describe the work, set an expected duration, and publish.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/employer" className="btn">Back to dashboard</Link>
        </div>
      </section>

      <form onSubmit={submit} className="card p-6 space-y-5">
        <div className="grid md:grid-cols-2 gap-3">
          <div>
            <label className="label">Title</label>
            <input
              className="input"
              value={title}
              onChange={e=>setTitle(e.target.value)}
              placeholder="e.g., Electrician needed"
            />
          </div>

          <div>
            <label className="label">Skill level</label>
            <select
              className="input"
              value={skill}
              onChange={e=>setSkill(e.target.value as Skill)}
            >
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="DANGEROUS">DANGEROUS</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="label">Address / Location</label>
            <input
              className="input"
              value={address}
              onChange={e=>setAddress(e.target.value)}
              placeholder="Full address or landmark"
            />
          </div>

          <div className="md:col-span-2">
            <label className="label">Description</label>
            <textarea
              className="input"
              rows={4}
              value={description}
              onChange={e=>setDescription(e.target.value)}
              placeholder="Briefly describe the task, tools, timing, etc."
            />
          </div>

          <div>
            <label className="label">Offered fare (₹)</label>
            <input
              className="input"
              inputMode="numeric"
              pattern="[0-9]*"
              value={fare}
              onChange={e=>setFare(e.target.value === '' ? '' : Number(e.target.value))}
              placeholder="Optional"
            />
          </div>
        </div>

        {/* Duration wheel – no number inputs */}
        <div>
          <label className="label">Expected Duration (DD:HH:MM)</label>
          <DurationWheel
            days={days}
            hours={hours}
            minutes={minutes}
            onChange={(d, h, m, formatted) => {
              setDays(d); setHours(h); setMinutes(m); setDuration(formatted)
            }}
          />
          <p className="text-xs text-muted mt-2">
            Will be sent as <code>time={duration}</code> to <code>/jobs/addJob</code>.
          </p>
        </div>

        <div className="pt-2 flex gap-2">
          <button className="btn btn-primary btn-lg" type="submit">Publish job</button>
          <button className="btn btn-lg" type="button" onClick={clearForm}>Clear</button>
        </div>
      </form>
    </div>
  )
}
