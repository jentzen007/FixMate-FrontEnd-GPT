// src/pages/worker/Feed.tsx
import { useMemo, useState } from 'react'
import axios from 'axios'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

type Job = {
  id: string
  title?: string
  description?: string
  address?: string
  skill?: string        // backend sets this (often used as title)
  hours?: number
  fare?: number
  status?: string
  employerId?: string
}

const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

function getUser() {
  try { return JSON.parse(localStorage.getItem('fixmate_user') || 'null') } catch { return null }
}

// map skill text to badge tone heuristically
function skillBadgeTone(s?: string) {
  const v = (s || '').toUpperCase()
  if (v.includes('DANGEROUS')) return 'badge badge-high'
  if (v.includes('HIGH'))      return 'badge badge-high'
  if (v.includes('MEDIUM'))    return 'badge badge-medium'
  return 'badge badge-low'
}

export default function WorkerFeed() {
  const qc = useQueryClient()
  const user = getUser()
  const workerId = user?.id as string | undefined

  // local UI filters
  const [query, setQuery] = useState('')
  const [fareMap, setFareMap] = useState<Record<string, number | 'loading' | 'error' | undefined>>({})
  const [acceptingId, setAcceptingId] = useState<string | null>(null)

  const jobsQ = useQuery({
    queryKey: ['worker-available', workerId],
    queryFn: async () => {
      if (!workerId) return []
      // Try new path, fall back to older one
      try {
        const { data } = await axios.get<Job[]>(`${API}/jobs/getAllAvailableJobs/${workerId}`)
        return data ?? []
      } catch {
        const { data } = await axios.get<Job[]>(`${API}/jobs/getAllUnacceptedJobs/${workerId}`)
        return data ?? []
      }
    },
    enabled: !!workerId,
  })

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (jobsQ.data || []).filter(j =>
      !q ||
      j.title?.toLowerCase().includes(q) ||
      j.skill?.toLowerCase().includes(q) ||
      j.description?.toLowerCase().includes(q) ||
      j.address?.toLowerCase().includes(q)
    )
  }, [jobsQ.data, query])

  async function viewEstimate(jobId: string) {
    if (!workerId) return
    setFareMap(prev => ({ ...prev, [jobId]: 'loading' }))
    try {
      const { data } = await axios.get<number>(`${API}/jobs/getJobFare`, {
        params: { id: jobId, empId: workerId }
      })
      setFareMap(prev => ({ ...prev, [jobId]: data }))
    } catch (e: any) {
      setFareMap(prev => ({ ...prev, [jobId]: 'error' }))
    }
  }

  async function accept(jobId: string) {
    if (!workerId) return
    setAcceptingId(jobId)
    try {
      await axios.post(`${API}/jobs/acceptJob`, null, { params: { jobId, empId: workerId } })
      await qc.invalidateQueries({ queryKey: ['worker-available', workerId] })
      alert('Job accepted! You can see it in My Jobs.')
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || 'Failed to accept job')
    } finally {
      setAcceptingId(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 reveal-y">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Jobs for you</h1>
          <p className="text-sm text-muted">Browse work near you, view estimated pay, and track progress.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/" className="btn">Home</Link>
          <Link to="/worker" className="btn btn-primary">My Jobs</Link>
        </div>
      </section>

      {/* Filters */}
      <section className="card p-4 reveal-y">
        <div className="grid md:grid-cols-[1fr_auto_auto] gap-3 items-center">
          <input
            className="input"
            placeholder="Search by skill/title, description, or address…"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
          <button className="btn" type="button" onClick={() => setQuery('')}>
            Reset
          </button>
          <button className="btn" type="button" onClick={() => jobsQ.refetch()}>
            {jobsQ.isFetching ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </section>

      {/* List */}
      <section className="space-y-3">
        {jobsQ.isError ? (
          <Empty>Failed to load jobs. Try Refresh.</Empty>
        ) : jobsQ.isLoading ? (
          <Skel />
        ) : filtered.length === 0 ? (
          <Empty>No jobs match your search right now.</Empty>
        ) : (
          filtered.map(j => {
            const fare = fareMap[j.id]
            const title = j.title || j.skill || 'Work request'
            const tone = skillBadgeTone(j.skill)
            return (
              <div key={j.id} className="card p-4 reveal-y">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="font-medium text-ink truncate">{title}</div>

                    <div className="flex flex-wrap gap-2 mt-1">
                      {j.skill && <span className={tone}>{j.skill}</span>}
                      {typeof j.fare === 'number' && <span className="badge">Posted: ₹{j.fare}</span>}
                      {j.hours ? <span className="badge">Hours: {j.hours}</span> : null}
                    </div>

                    {j.address && <div className="text-xs text-muted mt-1">{j.address}</div>}
                    {j.description && <p className="text-sm text-ink/80 mt-2">{j.description}</p>}
                  </div>

                  <div className="flex flex-col gap-2 shrink-0 w-44">
                    <button
                      className="btn btn-sm"
                      onClick={() => viewEstimate(j.id)}
                      disabled={fare === 'loading'}
                      aria-busy={fare === 'loading'}
                    >
                      {fare === 'loading' ? 'Estimating…' : 'View estimate'}
                    </button>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => accept(j.id)}
                      disabled={acceptingId === j.id}
                      aria-busy={acceptingId === j.id}
                    >
                      {acceptingId === j.id ? 'Accepting…' : 'Accept job'}
                    </button>
                  </div>
                </div>

                {/* estimate strip */}
                {fare !== undefined && (
                  <div className="mt-3 rounded-xl bg-surface-2 px-3 py-2 text-sm">
                    {fare === 'error'
                      ? <span className="text-red-700">Couldn’t fetch your estimate. Try again.</span>
                      : <span className="text-ink/80">Your estimated fare: <b>₹{fare}</b></span>}
                  </div>
                )}
              </div>
            )
          })
        )}
      </section>
    </div>
  )
}

/* ---------- tiny pieces ---------- */

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl bg-surface-2 p-4 text-muted text-sm">{children}</div>
}

function Skel() {
  return (
    <div className="space-y-3">
      <div className="skeleton" style={{ height: 112 }} />
      <div className="skeleton" style={{ height: 112 }} />
      <div className="skeleton" style={{ height: 112 }} />
    </div>
  )
}