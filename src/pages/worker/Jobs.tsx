import { useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

type Job = {
  id: string
  title?: string
  description?: string
  address?: string
  fare?: number
  status?: string
  skill?: string
  accepted?: boolean
  employerId?: string
  employerName?: string
  employeeId?: string
  expectedDuration?: number // minutes (set by backend from time=DD:HH:MM)
  startTime?: string | null
  endTime?: string | null
}

const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

function getUser() {
  try { return JSON.parse(localStorage.getItem('fixmate_user') || 'null') } catch { return null }
}

/* ---------------- helpers ---------------- */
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
  try { return new Date(iso).toLocaleString() } catch { return '' }
}

/* ======================= Page ======================= */
export default function WorkerJobs() {
  const qc = useQueryClient()
  const me = getUser()
  const empId = me?.id as string | undefined

  const [tab, setTab] = useState<'available' | 'accepted' | 'active' | 'completed'>('available')

  // Estimates cache (per jobId)
  const [estimates, setEstimates] = useState<Record<string, number | 'loading' | 'error' | undefined>>({})

  // ------- Queries (enabled per tab) -------
  const availableQ = useQuery({
    queryKey: ['worker', 'available', empId],
    queryFn: async () => (await axios.get<Job[]>(`${API}/jobs/getAllAvailableJobs/${empId}`)).data ?? [],
    enabled: !!empId && tab === 'available'
  })

  const acceptedQ = useQuery({
    queryKey: ['worker', 'accepted', empId],
    queryFn: async () => (await axios.get<Job[]>(`${API}/jobs/acceptedJobs/${empId}`)).data ?? [],
    enabled: !!empId && tab === 'accepted'
  })

  const activeQ = useQuery({
    queryKey: ['worker', 'active', empId],
    queryFn: async () => (await axios.get<Job[]>(`${API}/jobs/getActiveJobsForEmployee/${empId}`)).data ?? [],
    enabled: !!empId && tab === 'active'
  })

  const completedQ = useQuery({
    queryKey: ['worker', 'completed', empId],
    queryFn: async () => (await axios.get<Job[]>(`${API}/jobs/getCompletedJobsForEmployee/${empId}`)).data ?? [],
    enabled: !!empId && tab === 'completed'
  })

  // ------- Actions -------
  async function estimate(jobId: string) {
    if (!empId) return
    setEstimates(prev => ({ ...prev, [jobId]: 'loading' }))
    try {
      const { data } = await axios.get<number>(`${API}/jobs/getJobFare`, { params: { id: jobId, empId } })
      setEstimates(prev => ({ ...prev, [jobId]: data }))
    } catch {
      setEstimates(prev => ({ ...prev, [jobId]: 'error' }))
    }
  }

  async function accept(jobId: string) {
    if (!empId) return
    try {
      await axios.post(`${API}/jobs/acceptJob`, null, { params: { jobId, empId } })
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['worker', 'available', empId] }),
        qc.invalidateQueries({ queryKey: ['worker', 'accepted', empId] }),
      ])
      setTab('accepted')
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || 'Failed to accept job')
    }
  }

  async function start(jobId: string) {
    try {
      await axios.post(`${API}/jobs/startJob/${jobId}`)
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['worker', 'accepted', empId] }),
        qc.invalidateQueries({ queryKey: ['worker', 'active', empId] }),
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
        qc.invalidateQueries({ queryKey: ['worker', 'active', empId] }),
        qc.invalidateQueries({ queryKey: ['worker', 'completed', empId] }),
      ])
      setTab('completed')
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || 'Failed to end job')
    }
  }

  async function cancel(jobId: string) {
    if (!confirm('Cancel this job?')) return
    try {
      await axios.post(`${API}/jobs/cancelJob/${jobId}`)
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['worker', 'accepted', empId] }),
        qc.invalidateQueries({ queryKey: ['worker', 'available', empId] }),
      ])
      setTab('available')
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || 'Failed to cancel job')
    }
  }

  // ------- quick filters -------
  const [qAvail, setQAvail] = useState('')
  const [qAccepted, setQAccepted] = useState('')
  const [qActive, setQActive] = useState('')
  const [qCompleted, setQCompleted] = useState('')

  const filtAvail = useQuickFilter(availableQ.data || [], qAvail)
  const filtAccepted = useQuickFilter(acceptedQ.data || [], qAccepted)
  const filtActive = useQuickFilter(activeQ.data || [], qActive)
  const filtCompleted = useQuickFilter(completedQ.data || [], qCompleted)

  return (
    <div className="space-y-6">
      <section className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 reveal-y">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Jobs for you</h1>
          <p className="text-sm text-muted">Browse work near you, view estimated pay, and track progress.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/" className="btn">Home</Link>
        </div>
      </section>

      {/* Tabs */}
      <nav className="card p-2 flex flex-wrap gap-2 reveal-y" role="tablist" aria-label="Worker job sections">
        <Tab label="Available" active={tab==='available'} onClick={() => setTab('available')} />
        <Tab label="Accepted"  active={tab==='accepted'}  onClick={() => setTab('accepted')} />
        <Tab label="Active"    active={tab==='active'}    onClick={() => setTab('active')} />
        <Tab label="Completed" active={tab==='completed'} onClick={() => setTab('completed')} />
      </nav>

      {/* Available */}
      {tab === 'available' && (
        <section className="space-y-3">
          <SearchBox value={qAvail} onChange={setQAvail} />
          <ListSection
            loading={availableQ.isLoading}
            empty="No matching jobs right now. Check back soon."
            jobs={filtAvail}
            render={(j) => (
              <JobCard j={j}>
                <div className="flex flex-wrap gap-2 items-center">
                  {typeof estimates[j.id] === 'number' && (
                    <span className="badge badge-medium">Est. ₹{estimates[j.id]}</span>
                  )}
                  {estimates[j.id] === 'loading' && <span className="badge badge-low">Estimating…</span>}
                  {estimates[j.id] === 'error' && <span className="badge badge-danger">Estimate failed</span>}
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={(e) => { e.stopPropagation(); estimate(j.id) }}
                  >
                    View estimate
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={(e) => { e.stopPropagation(); accept(j.id) }}
                  >
                    Accept
                  </button>
                </div>
              </JobCard>
            )}
          />
        </section>
      )}

      {/* Accepted */}
      {tab === 'accepted' && (
        <section className="space-y-3">
          <SearchBox value={qAccepted} onChange={setQAccepted} />
          <ListSection
            loading={acceptedQ.isLoading}
            empty="No accepted jobs."
            jobs={filtAccepted}
            render={(j) => (
              <JobCard j={j}>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={(e) => { e.stopPropagation(); cancel(j.id) }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={(e) => { e.stopPropagation(); start(j.id) }}
                  >
                    Start
                  </button>
                </div>
              </JobCard>
            )}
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
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={(e) => { e.stopPropagation(); end(j.id) }}
                  >
                    End
                  </button>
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
                  {typeof j.fare === 'number' ? (
                    <span className="badge badge-high">Paid: ₹{j.fare}</span>
                  ) : (
                    <span className="badge badge-low">Awaiting payment</span>
                  )}
                </div>
              </JobCard>
            )}
          />
        </section>
      )}
    </div>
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
      j.address?.toLowerCase().includes(query) ||
      j.employerName?.toLowerCase().includes(query) ||
      j.id?.toLowerCase().includes(query)
    )
  }, [list, query])
}

function SearchBox({ value, onChange }:{ value: string; onChange: (s: string)=>void }) {
  return (
    <div className="card p-3 reveal-y">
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
  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="skeleton" style={{height: 96}} />
        <div className="skeleton" style={{height: 96}} />
        <div className="skeleton" style={{height: 96}} />
      </div>
    )
  }
  if (!jobs || jobs.length === 0) return <Empty>{empty}</Empty>
  return (
    <div className="space-y-3">
      {jobs.map(j => (
        <div key={j.id} className="reveal-y">
          {render(j)}
        </div>
      ))}
    </div>
  )
}

function JobCard({ j, children }: { j: Job; children?: React.ReactNode }) {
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
        "rounded-2xl border bg-surface p-4 transition reveal-y",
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
          {j.employerName && <div className="text-xs text-muted mt-1">Posted by: <b className="text-ink">{j.employerName}</b></div>}
          {j.description && <p className="text-sm text-ink/80 mt-1 line-clamp-2">{j.description}</p>}
          <div className="text-xs text-muted mt-1">
            {expected ? `Expected: ${expected}` : ''}
            {j.fare ? ` • Fare: ₹${j.fare}` : ''}
            {j.status ? ` • Status: ${j.status}` : ''}
          </div>
          {j.address && <div className="text-xs text-muted mt-1">Location: {j.address}</div>}
        </div>
        <div className="shrink-0">
          {children}
        </div>
      </div>

      {open && (
        <div className="mt-3 text-sm text-ink/80">
          <div className="grid sm:grid-cols-2 gap-2 text-xs text-muted">
            <div><b>ID:</b> {j.id}</div>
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
  return <div className="rounded-xl bg-surface-2 p-4 text-muted text-sm reveal-y">{children}</div>
}

function Tab({
  label,
  active,
  onClick,
}: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className={`pill ${active ? 'is-active' : ''}`}
      aria-pressed={active}
      role="tab"
      aria-selected={active}
      onClick={onClick}
    >
      {label}
    </button>
  )
}