import { useMemo, useState } from 'react'
import axios from 'axios'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

type User = {
  id: string
  name?: string
  username?: string
  emailId?: string
  role?: string // 'employer' | 'employee'
}

type Job = {
  id: string
  title: string
  description?: string
  address?: string
  fare?: number
  status?: string
  hours?: number
  expectedDuration?: number
  employeeId?: string
  employerId?: string
}

const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

// accepted (employer) path — try new, fallback to old once for compatibility
const ACCEPTED_EMPLOYER_NEW = '/jobs/acceptedJobsForEmployers'
const ACCEPTED_EMPLOYER_OLD = '/jobs/accpetedJobsForEmployers'

function getUser() {
  try { return JSON.parse(localStorage.getItem('fixmate_user') || 'null') } catch { return null }
}

type TopTab = 'users' | 'jobs'
type JobsMode = 'byEmployer' | 'all'

export default function AdminPanel() {
  const qc = useQueryClient()
  const me = getUser()

  const [tab, setTab] = useState<TopTab>('users')
  const [jobsMode, setJobsMode] = useState<JobsMode>('byEmployer')

  /* -------------------- USERS TAB -------------------- */
  const allUsersQ = useQuery({
    queryKey: ['admin','users','all'],
    queryFn: async () => (await axios.get<User[]>(`${API}/user/getAllUsers`)).data ?? [],
    enabled: tab === 'users'
  })
  const employeesQ = useQuery({
    queryKey: ['admin','users','employees'],
    queryFn: async () => (await axios.get<User[]>(`${API}/user/getAllEmployees`)).data ?? [],
    enabled: tab === 'users'
  })
  const employersQ = useQuery({
    queryKey: ['admin','users','employers'],
    queryFn: async () => (await axios.get<User[]>(`${API}/user/getAllEmployers`)).data ?? [],
    enabled: tab === 'users'
  })
  const adminsQ = useQuery({
    queryKey: ['admin','users','admins'],
    queryFn: async () => (await axios.get<User[]>(`${API}/user/getAllAdmins`)).data ?? [],
    enabled: tab === 'users'
  })

  // credentials used for grant/revoke — not persisted
  const [adminUser, setAdminUser] = useState<string>(me?.username || '')
  const [adminPass, setAdminPass] = useState<string>('') // ask explicitly each time (safer)

  async function grantAdmin(targetUserId: string) {
    if (!adminUser || !adminPass) return alert('Enter your admin username & password first.')
    try {
      await axios.put(`${API}/user/grantAdminPrivilege`, {
        username: adminUser, password: adminPass, userId: targetUserId
      })
      alert('Granted admin.')
      await qc.invalidateQueries({ queryKey: ['admin','users','admins'] })
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || 'Grant failed')
    }
  }

  async function revokeAdmin(targetUserId: string) {
    if (!adminUser || !adminPass) return alert('Enter your admin username & password first.')
    try {
      await axios.put(`${API}/user/revokeAdminPrivilege`, {
        username: adminUser, password: adminPass, userId: targetUserId
      })
      alert('Revoked admin.')
      await qc.invalidateQueries({ queryKey: ['admin','users','admins'] })
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || 'Revoke failed')
    }
  }

  // quick filters
  const [qAll, setQAll] = useState('')
  const [qEmplyees, setQEmplyees] = useState('')
  const [qEmployers, setQEmployers] = useState('')
  const [qAdmins, setQAdmins] = useState('')
  const filtAll = useUserFilter(allUsersQ.data || [], qAll)
  const filtEmployees = useUserFilter(employeesQ.data || [], qEmplyees)
  const filtEmployers = useUserFilter(employersQ.data || [], qEmployers)
  const filtAdmins = useUserFilter(adminsQ.data || [], qAdmins)

  /* -------------------- JOBS TAB -------------------- */

  // —— Mode A: By Employer ——————————
  const [employerId, setEmployerId] = useState('')
  const [jobId, setJobId] = useState('')

  const unacceptedQ = useQuery({
    queryKey: ['admin','jobs','unaccepted', employerId],
    queryFn: async () => (await axios.get<Job[]>(`${API}/jobs/getPostedUnAcceptedJobsForEmployer/${employerId}`)).data ?? [],
    enabled: tab === 'jobs' && jobsMode === 'byEmployer' && !!employerId
  })
  const acceptedQ = useQuery({
    queryKey: ['admin','jobs','accepted', employerId],
    queryFn: async () => {
      try {
        const r = await axios.get<Job[]>(`${API}${ACCEPTED_EMPLOYER_NEW}/${employerId}`); return r.data ?? []
      } catch {
        const r2 = await axios.get<Job[]>(`${API}${ACCEPTED_EMPLOYER_OLD}/${employerId}`); return r2.data ?? []
      }
    },
    enabled: tab === 'jobs' && jobsMode === 'byEmployer' && !!employerId
  })
  const activeQ = useQuery({
    queryKey: ['admin','jobs','active', employerId],
    queryFn: async () => (await axios.get<Job[]>(`${API}/jobs/getActiveJobsForEmployer/${employerId}`)).data ?? [],
    enabled: tab === 'jobs' && jobsMode === 'byEmployer' && !!employerId
  })
  const completedQ = useQuery({
    queryKey: ['admin','jobs','completed', employerId],
    queryFn: async () => (await axios.get<Job[]>(`${API}/jobs/getCompletedJobsForEmployer/${employerId}`)).data ?? [],
    enabled: tab === 'jobs' && jobsMode === 'byEmployer' && !!employerId
  })

  async function jobStart()   { await postJobAction('startJob') }
  async function jobEnd()     { await postJobAction('endJob') }
  async function jobCancel()  { if (confirm('Cancel this job?')) await postJobAction('cancelJob') }
  async function jobSoftDel() { if (confirm('Soft delete this job?')) await delJobAction('deleteJob') }
  async function jobHardDel() { if (confirm('HARD delete this job? This cannot be undone.')) await delJobAction('hardDeleteJob') }

  async function postJobAction(kind: 'startJob'|'endJob'|'cancelJob') {
    if (!jobId) return alert('Enter a Job ID first.')
    try {
      await axios.post(`${API}/jobs/${kind}/${jobId}`)
      await refetchAllJobLists()
      alert(`${kind} OK`)
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || `${kind} failed`)
    }
  }
  async function delJobAction(kind: 'deleteJob'|'hardDeleteJob') {
    if (!jobId) return alert('Enter a Job ID first.')
    try {
      await axios.delete(`${API}/jobs/${kind}/${jobId}`)
      await refetchAllJobLists()
      alert(`${kind} OK`)
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || `${kind} failed`)
    }
  }
  async function refetchAllJobLists() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['admin','jobs','unaccepted', employerId] }),
      qc.invalidateQueries({ queryKey: ['admin','jobs','accepted', employerId] }),
      qc.invalidateQueries({ queryKey: ['admin','jobs','active', employerId] }),
      qc.invalidateQueries({ queryKey: ['admin','jobs','completed', employerId] }),

      // also refresh global lists if the admin was viewing them
      qc.invalidateQueries({ queryKey: ['admin','jobs','all','unaccepted'] }),
      qc.invalidateQueries({ queryKey: ['admin','jobs','all','accepted'] }),
      qc.invalidateQueries({ queryKey: ['admin','jobs','all','active'] }),
      qc.invalidateQueries({ queryKey: ['admin','jobs','all','completed'] }),
    ])
  }

  // —— Mode B: All Jobs (ADMIN endpoints) ————————
  const allUnacceptedQ = useQuery({
    queryKey: ['admin','jobs','all','unaccepted'],
    queryFn: async () => (await axios.get<Job[]>(`${API}/jobs/admin/getAllUnacceptedJobs`)).data ?? [],
    enabled: tab === 'jobs' && jobsMode === 'all'
  })
  const allAcceptedQ = useQuery({
    queryKey: ['admin','jobs','all','accepted'],
    queryFn: async () => (await axios.get<Job[]>(`${API}/jobs/admin/getAllAcceptedJobs`)).data ?? [],
    enabled: tab === 'jobs' && jobsMode === 'all'
  })
  const allActiveQ = useQuery({
    queryKey: ['admin','jobs','all','active'],
    queryFn: async () => (await axios.get<Job[]>(`${API}/jobs/admin/getAllActiveJobs`)).data ?? [],
    enabled: tab === 'jobs' && jobsMode === 'all'
  })
  const allCompletedQ = useQuery({
    queryKey: ['admin','jobs','all','completed'],
    queryFn: async () => (await axios.get<Job[]>(`${API}/jobs/admin/getAllCompletedJobs`)).data ?? [],
    enabled: tab === 'jobs' && jobsMode === 'all'
  })

  return (
    <div className="space-y-6">
      {/* header */}
      <section className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 reveal-y">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Admin Panel</h1>
          <p className="text-sm text-muted">Manage users and moderate jobs.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/" className="btn">Home</Link>
        </div>
      </section>

      {/* tabs */}
      <nav className="pills reveal-y" role="tablist" aria-label="Admin sections">
        <Tab label="Users" active={tab==='users'} onClick={()=>setTab('users')} />
        <Tab label="Jobs"  active={tab==='jobs'}  onClick={()=>setTab('jobs')} />
      </nav>

      {/* USERS */}
      {tab === 'users' && (
        <section className="space-y-4">
          {/* admin creds */}
          <div className="card p-4 reveal-y">
            <div className="grid md:grid-cols-3 gap-3">
              <div>
                <label className="label">Your admin username</label>
                <input className="input" value={adminUser} onChange={e=>setAdminUser(e.target.value)} placeholder="admin username"/>
              </div>
              <div>
                <label className="label">Your admin password</label>
                <input className="input" type="password" value={adminPass} onChange={e=>setAdminPass(e.target.value)} placeholder="password"/>
              </div>
              <div className="text-xs text-muted md:self-end">
                Used only for grant/revoke calls. Not stored.
              </div>
            </div>
          </div>

          <UserSection
            title="All users"
            q={qAll} onQ={setQAll}
            loading={allUsersQ.isLoading}
            users={filtAll}
            actions={(u)=>(
              <div className="flex gap-2">
                <button className="btn btn-sm" onClick={()=>grantAdmin(u.id)}>Grant admin</button>
                <button className="btn btn-sm" onClick={()=>revokeAdmin(u.id)}>Revoke admin</button>
              </div>
            )}
          />

          <UserSection
            title="Employees"
            q={qEmplyees} onQ={setQEmplyees}
            loading={employeesQ.isLoading}
            users={filtEmployees}
            actions={(u)=>(
              <div className="flex gap-2">
                <button className="btn btn-sm" onClick={()=>grantAdmin(u.id)}>Grant admin</button>
                <button className="btn btn-sm" onClick={()=>revokeAdmin(u.id)}>Revoke admin</button>
              </div>
            )}
          />

          <UserSection
            title="Employers"
            q={qEmployers} onQ={setQEmployers}
            loading={employersQ.isLoading}
            users={filtEmployers}
            actions={(u)=>(
              <div className="flex gap-2">
                <button className="btn btn-sm" onClick={()=>grantAdmin(u.id)}>Grant admin</button>
                <button className="btn btn-sm" onClick={()=>revokeAdmin(u.id)}>Revoke admin</button>
              </div>
            )}
          />

          <UserSection
            title="Admins"
            q={qAdmins} onQ={setQAdmins}
            loading={adminsQ.isLoading}
            users={filtAdmins}
            actions={(u)=>(
              <div className="flex gap-2">
                <button className="btn btn-sm" onClick={()=>revokeAdmin(u.id)}>Revoke admin</button>
              </div>
            )}
          />
        </section>
      )}

      {/* JOBS */}
      {tab === 'jobs' && (
        <section className="space-y-5">
          {/* jobs mode switch */}
          <div className="card p-2 reveal-y">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={['pill', jobsMode==='byEmployer' ? 'is-active' : ''].join(' ')}
                onClick={() => setJobsMode('byEmployer')}
              >
                By employer
              </button>
              <button
                type="button"
                className={['pill', jobsMode==='all' ? 'is-active' : ''].join(' ')}
                onClick={() => setJobsMode('all')}
              >
                All jobs (admin)
              </button>
            </div>
          </div>

          {/* Mode A: BY EMPLOYER */}
          {jobsMode === 'byEmployer' && (
            <>
              {/* employer lookup */}
              <div className="card p-4 reveal-y">
                <div className="grid md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <label className="label">Employer ID</label>
                    <input className="input" value={employerId} onChange={e=>setEmployerId(e.target.value)} placeholder="enter employer userId" />
                  </div>
                  <div className="text-xs text-muted md:self-end">
                    View all jobs associated with a specific employer.
                  </div>
                </div>
              </div>

              <JobsBlock title="Unaccepted" loading={unacceptedQ.isLoading} jobs={unacceptedQ.data || []} />
              <JobsBlock title="Accepted"   loading={acceptedQ.isLoading}   jobs={acceptedQ.data || []} />
              <JobsBlock title="Active"     loading={activeQ.isLoading}     jobs={activeQ.data || []} />
              <JobsBlock title="Completed"  loading={completedQ.isLoading}  jobs={completedQ.data || []} />

              {/* job id actions */}
              <div className="card p-4 space-y-3 reveal-y">
                <div className="grid md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <label className="label">Job ID (for direct actions)</label>
                    <input className="input" value={jobId} onChange={e=>setJobId(e.target.value)} placeholder="enter job id" />
                  </div>
                  <div className="text-xs text-muted md:self-end">
                    Start/End/Cancel or Delete by job id.
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button className="btn btn-sm" onClick={jobStart}>Start</button>
                  <button className="btn btn-sm" onClick={jobEnd}>End</button>
                  <button className="btn btn-sm" onClick={jobCancel}>Cancel</button>
                  <button className="btn btn-sm" onClick={jobSoftDel}>Soft Delete</button>
                  <button className="btn btn-sm" onClick={jobHardDel}>Hard Delete</button>
                </div>
              </div>
            </>
          )}

          {/* Mode B: ALL JOBS (ADMIN) */}
          {jobsMode === 'all' && (
            <>
              <JobsBlock title="Unaccepted (all)" loading={allUnacceptedQ.isLoading} jobs={allUnacceptedQ.data || []} />
              <JobsBlock title="Accepted (all)"   loading={allAcceptedQ.isLoading}   jobs={allAcceptedQ.data || []} />
              <JobsBlock title="Active (all)"     loading={allActiveQ.isLoading}     jobs={allActiveQ.data || []} />
              <JobsBlock title="Completed (all)"  loading={allCompletedQ.isLoading}  jobs={allCompletedQ.data || []} />
            </>
          )}
        </section>
      )}
    </div>
  )
}

/* ----------------- helpers & tiny UI ----------------- */

function useUserFilter(list: User[], q: string) {
  const query = q.trim().toLowerCase()
  return useMemo(() => {
    if (!query) return list
    return list.filter(u =>
      u.name?.toLowerCase().includes(query) ||
      u.username?.toLowerCase().includes(query) ||
      u.emailId?.toLowerCase().includes(query) ||
      u.id?.toLowerCase().includes(query)
    )
  }, [list, query])
}

function Tab({
  label, active, onClick
}: {
  label: string; active: boolean; onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`pill ${active ? 'is-active' : ''}`}
      aria-pressed={active}
      role="tab"
      aria-selected={active}
    >
      {label}
    </button>
  )
}

function UserSection({
  title, q, onQ, loading, users, actions
}:{
  title: string
  q: string
  onQ: (s: string)=>void
  loading: boolean
  users: User[]
  actions: (u: User) => React.ReactNode
}) {
  const hasNone = !loading && users.length === 0
  return (
    <section className="space-y-2 reveal-y">
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-ink font-medium">{title}</h2>
        <div className="w-72">
          <input className="input" placeholder="Search…" value={q} onChange={e=>onQ(e.target.value)} />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          <div className="skeleton" style={{height:96}} />
          <div className="skeleton" style={{height:96}} />
          <div className="skeleton" style={{height:96}} />
        </div>
      ) : hasNone ? (
        <Empty>No users.</Empty>
      ) : (
        <div className="grid gap-2 md:grid-cols-2">
          {users.map(u => (
            <div key={u.id} className="rounded-2xl border border-line bg-surface p-4 shadow-soft reveal-y">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-medium text-ink">{u.name || u.username || '(no name)'}</div>
                  <div className="text-xs text-muted mt-1">{u.emailId || '—'}</div>
                  <div className="text-xs text-muted mt-1">ID: {u.id}</div>
                  {u.role && <div className="text-xs text-muted mt-1">Role: {u.role}</div>}
                </div>
                <div className="shrink-0 flex flex-wrap gap-2">{actions(u)}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function JobsBlock({ title, loading, jobs }:{
  title: string
  loading: boolean
  jobs: Job[]
}) {
  const [q, setQ] = useState('')
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return jobs
    return jobs.filter(j =>
      j.id?.toLowerCase().includes(t) ||
      j.title?.toLowerCase().includes(t) ||
      j.address?.toLowerCase().includes(t) ||
      j.description?.toLowerCase().includes(t)
    )
  }, [q, jobs])

  const hasNone = !loading && filtered.length === 0

  return (
    <section className="space-y-2 reveal-y">
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-ink font-medium">{title}</h2>
        <div className="w-72">
          <input className="input" placeholder="Search jobs…" value={q} onChange={e=>setQ(e.target.value)} />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          <div className="skeleton" style={{height:96}} />
          <div className="skeleton" style={{height:96}} />
          <div className="skeleton" style={{height:96}} />
        </div>
      ) : hasNone ? (
        <Empty>No jobs.</Empty>
      ) : (
        <div className="space-y-2">
          {filtered.map(j => (
            <div key={j.id} className="rounded-2xl border border-line bg-surface p-4 shadow-soft reveal-y">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div>
                  <div className="font-medium text-ink">{j.title}</div>
                  {j.address && <div className="text-xs text-muted mt-1">{j.address}</div>}
                  {j.description && <p className="text-sm text-muted mt-2">{j.description}</p>}
                  <div className="text-xs text-muted mt-1">
                    {typeof j.expectedDuration === 'number'
                      ? `Expected: ${j.expectedDuration}h`
                      : (typeof j.hours === 'number' ? `Expected: ${j.hours}h` : '')}
                    {j.fare ? ` • Fare: ₹${j.fare}` : ''}
                    {j.status ? ` • Status: ${j.status}` : ''}
                    {j.employerId ? ` • Employer: ${j.employerId}` : ''}
                    {j.employeeId ? ` • Employee: ${j.employeeId}` : ''}
                  </div>
                </div>
                <div className="text-xs text-muted">
                  ID: {j.id}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl bg-surface-2 p-4 text-muted text-sm">{children}</div>
}