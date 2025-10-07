import { useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import DurationWheel from '../../components/DurationWheel'

type Job = {
  id: string
  title?: string
  description?: string
  location?: string   // ← backend field
  fare?: number
  status?: string
  skill?: string
  accepted?: boolean
  employeeId?: string
  employeeName?: string
  employerName?: string
  expectedDuration?: number // minutes (from backend)
  startTime?: string | null
  endTime?: string | null
}

type User = {
  id: string
  name?: string
  username?: string
  emailId?: string
  role?: string
}

const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

// accepted path (new first, fallback to legacy typo)
const ACCEPTED_FOR_EMPLOYER_NEW = '/jobs/acceptedJobsForEmployers'
const ACCEPTED_FOR_EMPLOYER_OLD = '/jobs/accpetedJobsForEmployers'

function getUser() {
  try { return JSON.parse(localStorage.getItem('fixmate_user') || 'null') } catch { return null }
}

/* ---------- helpers ---------- */
function pad2(n: number) { return String(Math.max(0, n)).padStart(2, '0') }
function buildDuration(d: number, h: number, m: number) {
  return `${pad2(d)}:${pad2(h)}:${pad2(m)}`
}
function clampNonNegInt(v: string, max?: number) {
  let n = Number(v)
  if (!Number.isFinite(n) || n < 0) n = 0
  n = Math.floor(n)
  if (typeof max === 'number' && n > max) n = max
  return n
}
function minutesToPretty(mins?: number) {
  if (mins == null) return ''
  const m = Math.max(0, Math.floor(mins))
  const h = Math.floor(m / 60)
  const r = m % 60
  if (h && r) return `${h}h ${r}m`
  if (h) return `${h}h`
  return `${r}m`
}
function isoToPretty(iso?: string | null) {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    return d.toLocaleString()
  } catch { return '' }
}

/* ---------- Pay helper (estimate → confirm → save) ---------- */
async function payFromEstimate(jobId: string, qc: ReturnType<typeof useQueryClient>, employerId?: string) {
  try {
    const { data: job } = await axios.get<Job>(`${API}/jobs/getJob/${jobId}`)
    const employeeId = job?.employeeId
    if (!employeeId) {
      alert('No worker assigned; cannot fetch estimate yet.')
      return
    }

    const { data: suggested } = await axios.get<number>(`${API}/jobs/getJobFare`, {
      params: { id: jobId, empId: employeeId }
    })

    const input = prompt(`Enter amount to pay (suggested: ₹${suggested ?? 0})`, String(suggested ?? ''))
    if (input == null) return
    const fare = Number(input)
    if (!isFinite(fare) || fare < 0) return alert('Please enter a valid number')

    await axios.post(`${API}/jobs/setJobFare`, null, { params: { id: jobId, fare } })

    await Promise.all([
      qc.invalidateQueries({ queryKey: ['employer', 'completed', employerId] }),
      qc.invalidateQueries({ queryKey: ['employer', 'active', employerId] }),
      qc.invalidateQueries({ queryKey: ['employer', 'accepted', employerId] }),
      qc.invalidateQueries({ queryKey: ['employer', 'unaccepted', employerId] }),
    ])

    alert('Payment recorded!')
  } catch (e: any) {
    alert(e?.response?.data?.message || e?.message || 'Failed to record payment')
  }
}

/* ---------- fetch one user name by id (cached) ---------- */
function useUserName(userId?: string) {
  const q = useQuery({
    queryKey: ['user', userId],
    queryFn: async (): Promise<User> => (await axios.get<User>(`${API}/user/getUser/${userId}`)).data,
    enabled: !!userId
  })
  const name = q.data?.name || q.data?.username
  return { name, loading: q.isLoading }
}

/* ======================= Page ======================= */
export default function EmployerDashboard() {
  const qc = useQueryClient()
  const user = getUser()
  const employerId = user?.id as string | undefined
  const employerName = (user?.name || user?.username || '').toString()

  const [tab, setTab] = useState<'post' | 'unaccepted' | 'accepted' | 'active' | 'completed'>('post')

  // --- post form ---
  const [location, setLocation] = useState<string>(user?.location || '') // ← use location
  const [description, setDescription] = useState('')
  const [durDays, setDurDays] = useState(0)
  const [durHours, setDurHours] = useState(0)
  const [durMins, setDurMins] = useState(0)
  const [duration, setDuration] = useState(() => buildDuration(0, 0, 0))
  const [posting, setPosting] = useState(false)

  // --- lists (enabled per tab) ---
  const unacceptedQ = useQuery({
    queryKey: ['employer', 'unaccepted', employerId],
    queryFn: async () => (await axios.get<Job[]>(`${API}/jobs/getPostedUnAcceptedJobsForEmployer/${employerId}`)).data ?? [],
    enabled: !!employerId && tab === 'unaccepted'
  })

  const acceptedQ = useQuery({
    queryKey: ['employer', 'accepted', employerId],
    queryFn: async () => {
      try {
        const r = await axios.get<Job[]>(`${API}${ACCEPTED_FOR_EMPLOYER_NEW}/${employerId}`)
        return r.data ?? []
      } catch {
        const r2 = await axios.get<Job[]>(`${API}${ACCEPTED_FOR_EMPLOYER_OLD}/${employerId}`)
        return r2.data ?? []
      }
    },
    enabled: !!employerId && tab === 'accepted'
  })

  const activeQ = useQuery({
    queryKey: ['employer', 'active', employerId],
    queryFn: async () => (await axios.get<Job[]>(`${API}/jobs/getActiveJobsForEmployer/${employerId}`)).data ?? [],
    enabled: !!employerId && tab === 'active'
  })

  const completedQ = useQuery({
    queryKey: ['employer', 'completed', employerId],
    queryFn: async () => (await axios.get<Job[]>(`${API}/jobs/getCompletedJobsForEmployer/${employerId}`)).data ?? [],
    enabled: !!employerId && tab === 'completed'
  })

  async function postJob() {
    if (!employerId) return alert('No employer session')
    if (!description.trim()) return alert('Please add a job description.')
    if (!location.trim()) return alert('Please enter an address/location.')
    if (durDays === 0 && durHours === 0 && durMins === 0) return alert('Please set an expected duration.')

    setPosting(true)
    try {
      // IMPORTANT: send `location`
      const body: Partial<Job> & { employerId: string; employerName: string } = {
        employerId,
        employerName,
        description: description.trim(),
        location: location.trim(),
      }

      // Backend requires time=DD:HH:MM. Use values as-is.
      const timeParam = duration

      await axios.post(`${API}/jobs/addJob`, body, { params: { time: timeParam } })

      // reset (keep location)
      setDescription('')
      setDurDays(0); setDurHours(0); setDurMins(0); setDuration(buildDuration(0, 0, 0))

      alert('Job posted!')
      setTab('unaccepted')
      await qc.invalidateQueries({ queryKey: ['employer', 'unaccepted', employerId] })
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || 'Failed to post job')
    } finally {
      setPosting(false)
    }
  }

  async function start(jobId: string) {
    try {
      await axios.post(`${API}/jobs/startJob/${jobId}`)
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['employer', 'accepted', employerId] }),
        qc.invalidateQueries({ queryKey: ['employer', 'active', employerId] }),
      ])
      setTab('active')
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || 'Failed to start job')
    }
  }

  async function end(jobId: string) {
    try {
      await axios.post(`${API}/jobs/endJob/${jobId}`)
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['employer', 'active', employerId] }),
        qc.invalidateQueries({ queryKey: ['employer', 'completed', employerId] }),
      ])
      setTab('completed')
      await payFromEstimate(jobId, qc, employerId)
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || 'Failed to end job')
    }
  }

  async function cancel(jobId: string) {
    if (!confirm('Cancel this job?')) return
    try {
      await axios.post(`${API}/jobs/cancelJob/${jobId}`)
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['employer', 'unaccepted', employerId] }),
        qc.invalidateQueries({ queryKey: ['employer', 'accepted', employerId] }),
        qc.invalidateQueries({ queryKey: ['employer', 'active', employerId] }),
      ])
      setTab('unaccepted')
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || 'Failed to cancel job')
    }
  }

  async function softDelete(jobId: string) {
    if (!confirm('Delete this job (soft delete)?')) return
    try {
      await axios.delete(`${API}/jobs/deleteJob/${jobId}`)
      await qc.invalidateQueries({ queryKey: ['employer', 'unaccepted', employerId] })
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || 'Failed to delete')
    }
  }

  function Tab({ label, active, onClick }:{
  label: string; active: boolean; onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`pill ${active ? 'is-active' : ''}`}
      aria-pressed={active}
    >
      {label}
    </button>
  )
}

  // filters
  const [qAccepted, setQAccepted] = useState('')
  const [qActive, setQActive] = useState('')
  const [qCompleted, setQCompleted] = useState('')

  const filtAccepted = useQuickFilter(acceptedQ.data || [], qAccepted)
  const filtActive = useQuickFilter(activeQ.data || [], qActive)
  const filtCompleted = useQuickFilter(completedQ.data || [], qCompleted)

  return (
    <div className="space-y-6">
      <section className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink">My Jobs (Employer)</h1>
          <p className="text-sm text-muted">Post work, manage lifecycle, and pay after completion.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/" className="btn">Home</Link>
        </div>
      </section>

      {/* Tabs */}
      <nav className="pills">
        <Tab label="Post Job" active={tab==='post'} onClick={() => setTab('post')} />
        <Tab label="Unaccepted" active={tab==='unaccepted'} onClick={() => setTab('unaccepted')} />
        <Tab label="Accepted" active={tab==='accepted'} onClick={() => setTab('accepted')} />
        <Tab label="Active" active={tab==='active'} onClick={() => setTab('active')} />
        <Tab label="Completed" active={tab==='completed'} onClick={() => setTab('completed')} />
      </nav>

      {/* Post Job */}
      {tab === 'post' && (
        <section className="card glass p-6 space-y-5 relative">
          <div className="grid md:grid-cols-2 gap-3">
            {/* Location editable */}
            <div className="md:col-span-2">
              <label className="label">Job Location</label>
              <input
                className="input"
                value={location}
                onChange={e => setLocation(e.target.value)}
                placeholder="Enter the exact address / landmark"
              />
            </div>

            <div className="md:col-span-2">
              <label className="label">Job Description</label>
              <textarea
                className="input" rows={3}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Describe what needs to be done…"
              />
              <p className="text-xs text-muted mt-1">
                We’ll auto-detect the skill from your description.
              </p>
            </div>

            {/* Expected duration DD:HH:MM */}
            <div className="md:col-span-2">
              <label className="label">Expected Duration (DD:HH:MM)</label>
              <DurationWheel
                days={durDays}
                hours={durHours}
                minutes={durMins}
                onChange={(d, h, m, formatted) => {
                  setDurDays(d); setDurHours(h); setDurMins(m); setDuration(formatted)
                }}
              />
              <p className="text-xs text-muted mt-1">
                Sent to <code>/jobs/addJob</code> as <code>time={duration}</code>.
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <button className="btn btn-cta" onClick={postJob} disabled={posting}>
              {posting ? 'Posting…' : 'Post job'}
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => {
                setDescription('')
                setDurDays(0); setDurHours(0); setDurMins(0); setDuration(buildDuration(0, 0, 0))
              }}
            >
              Clear
            </button>
          </div>

          <p className="text-xs text-muted">
            After posting, the job will appear in <b>Unaccepted</b>. Workers can view/accept it.
          </p>
        </section>
      )}

      {/* Unaccepted */}
      {tab === 'unaccepted' && (
        <ListSection
          loading={unacceptedQ.isLoading}
          empty="No unaccepted jobs."
          jobs={unacceptedQ.data || []}
          render={(j) => (
            <JobCard j={j}>
              <div className="flex flex-wrap gap-2">
                <button className="btn" onClick={() => cancel(j.id)}>Cancel</button>
                <button className="btn" onClick={() => softDelete(j.id)}>Delete</button>
              </div>
            </JobCard>
          )}
        />
      )}

      {/* Accepted (with employee name fetched by employeeId) */}
      {tab === 'accepted' && (
        <section className="space-y-3">
          <SearchBox value={qAccepted} onChange={setQAccepted} />
          <ListSection
            loading={acceptedQ.isLoading}
            empty="No accepted jobs."
            jobs={filtAccepted}
            render={(j) => <AcceptedRow j={j} onCancel={cancel} onStart={start} />}
          />
        </section>
      )}

      {/* Active */}
      {tab === 'active' && (
        <section className="space-y-3">
          <SearchBox value={qActive} onChange={setQActive} />
          <ListSection
            loading={activeQ.isLoading}
            empty="No active jobs."
            jobs={filtActive}
            render={(j) => (
              <JobCard j={j}>
                <div className="flex flex-wrap gap-2">
                  <button className="btn" onClick={() => cancel(j.id)}>Cancel</button>
                  <button className="btn btn-primary" onClick={() => end(j.id)}>End</button>
                </div>
              </JobCard>
            )}
          />
        </section>
      )}

      {/* Completed */}
      {tab === 'completed' && (
        <section className="space-y-3">
          <SearchBox value={qCompleted} onChange={setQCompleted} />
          <ListSection
            loading={completedQ.isLoading}
            empty="No completed jobs yet."
            jobs={filtCompleted}
            render={(j) => (
              <JobCard j={j}>
                <div className="flex flex-wrap gap-2">
                  <button className="btn btn-primary" onClick={() => payFromEstimate(j.id, qc, employerId)}>
                    Pay
                  </button>
                </div>
              </JobCard>
            )}
          />
        </section>
      )}
    </div>
  )
}

/* ---------- tiny component for Accepted row (does the user fetch) ---------- */
function AcceptedRow({ j, onCancel, onStart }:{
  j: Job
  onCancel: (id: string) => void
  onStart: (id: string) => void
}) {
  const { name, loading } = useUserName(j.employeeId)
  const acceptedBy = j.employeeName || name

  return (
    <JobCard j={j} acceptedBy={loading ? 'Fetching worker…' : acceptedBy}>
      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={() => onCancel(j.id)}>Cancel</button>
        <button className="btn btn-primary" onClick={() => onStart(j.id)}>Start</button>
      </div>
    </JobCard>
  )
}

/* --------------------- helpers / UI --------------------- */

function useQuickFilter(list: Job[], q: string) {
  const query = q.trim().toLowerCase()
  return useMemo(() => {
    if (!query) return list
    return list.filter(j =>
      j.title?.toLowerCase().includes(query) ||
      j.skill?.toLowerCase().includes(query) ||
      j.description?.toLowerCase().includes(query) ||
      j.location?.toLowerCase().includes(query) || // ← search by location
      j.id?.toLowerCase().includes(query)
    )
  }, [list, query])
}

function Tab({ label, active, onClick }:{
  label: string, active: boolean, onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'px-3 py-1.5 rounded-full text-sm border transition',
        active
          ? 'text-white border-[var(--ink)] bg-[var(--ink)]'
          : 'text-ink/80 border-line hover:bg-black/[0.05]'
      ].join(' ')}
      aria-pressed={active}
    >
      {label}
    </button>
  )
}

function SearchBox({ value, onChange }:{ value: string; onChange: (s: string)=>void }) {
  return (
    <div className="card p-3">
      <input className="input" placeholder="Search jobs…" value={value} onChange={e => onChange(e.target.value)} />
    </div>
  )
}

function ListSection({
  loading, empty, jobs, render
}:{
  loading: boolean
  empty: string
  jobs: Job[]
  render: (j: Job) => React.ReactNode
}) {
  if (loading) return <Empty>Loading…</Empty>
  if (!jobs || jobs.length === 0) return <Empty>{empty}</Empty>
  return (
    <div className="space-y-3">
      {jobs.map(j => (
        <div key={j.id}>
          {render(j)}
        </div>
      ))}
    </div>
  )
}

/* ------------ Expandable & focusable job card ------------ */
function JobCard({ j, acceptedBy, children }: { j: Job; acceptedBy?: string; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (open && ref.current) {
      ref.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [open])

  const expected = minutesToPretty(j.expectedDuration)
  const title = j.skill || j.title || 'Work request'

  return (
    <div
      ref={ref}
      className={[
        "rounded-2xl border bg-surface p-4 transition",
        open ? "border-[var(--ink)] ring-2 ring-[color:color-mix(in_oklab,var(--ink)_20%,transparent)]" : "border-line"
      ].join(" ")}
      role="button"
      tabIndex={0}
      onClick={() => setOpen(o => !o)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(o => !o) } }}
      aria-expanded={open}
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <div className="font-medium text-ink">{title}</div>
          {acceptedBy && <div className="text-xs text-muted mt-1">Accepted by: <b className="text-ink">{acceptedBy}</b></div>}
          {j.description && <p className="text-sm text-ink/80 mt-1 line-clamp-2">{j.description}</p>}
          <div className="text-xs text-muted mt-1">
            {expected ? `Expected: ${expected}` : ''}
            {j.fare ? ` • Fare: ₹${j.fare}` : ''}
            {typeof j.accepted === 'boolean' ? ` • ${j.accepted ? 'Accepted' : 'Not accepted'}` : ''}
            {j.status ? ` • Status: ${j.status}` : ''}
          </div>
          {j.location && <div className="text-xs text-muted mt-1">Location: {j.location}</div>}
        </div>
        <div className="shrink-0">
          {children}
        </div>
      </div>

      {open && (
        <div className="mt-3 text-sm text-ink/80">
          <div className="grid sm:grid-cols-2 gap-2 text-xs text-muted">
            <div><b>ID:</b> {j.id}</div>
            {j.employerName && <div><b>Employer:</b> {j.employerName}</div>}
            {j.employeeName && <div><b>Worker:</b> {j.employeeName}</div>}
            {j.startTime && <div><b>Started:</b> {isoToPretty(j.startTime)}</div>}
            {j.endTime && <div><b>Ended:</b> {isoToPretty(j.endTime)}</div>}
          </div>
          <div className="mt-3 text-xs text-muted">Tip: press Enter/Space to collapse.</div>
        </div>
      )}
    </div>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl bg-surface-2 p-4 text-muted text-sm">{children}</div>
}
