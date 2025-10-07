import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ALL_SKILLS } from '../../data/skills' // <- adjust path if your skills file is elsewhere

type User = {
  id: string
  name?: string
  username?: string
  emailId?: string
  role?: 'employer' | 'employee' | 'admin'
  location?: string
  skills?: string[]
  password?: string
}

const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

function getLocalUser(): User | null {
  try { return JSON.parse(localStorage.getItem('fixmate_user') || 'null') } catch { return null }
}

export default function Profile() {
  const me = getLocalUser()
  const userId = me?.id

  const { data: serverUser, isLoading, refetch } = useQuery({
    queryKey: ['profile', userId],
    queryFn: async (): Promise<User> => {
      const { data } = await axios.get<User>(`${API}/user/getUser/${userId}`)
      return data
    },
    enabled: !!userId
  })

  // ---- form state ----
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [emailId, setEmailId] = useState('')
  const [role, setRole] = useState<User['role']>('employee')
  const [location, setLocation] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [selectedSkills, setSelectedSkills] = useState<string[]>([])
  const [skillQuery, setSkillQuery] = useState('')
  const [saving, setSaving] = useState(false)

  // hydrate form when user loads
  useEffect(() => {
    if (!serverUser) return
    setName(serverUser.name || '')
    setUsername(serverUser.username || '')
    setEmailId(serverUser.emailId || '')
    setRole((serverUser.role as any) || 'employee')
    setLocation(serverUser.location || '')
    setSelectedSkills([...new Set(serverUser.skills || [])])
  }, [serverUser])

  const isEmployee = role === 'employee'

  const filteredSkillOptions = useMemo(() => {
    const q = skillQuery.trim().toLowerCase()
    const picked = new Set(selectedSkills)
    return (ALL_SKILLS || [])
      .filter(s => !picked.has(s))
      .filter(s => (q ? s.toLowerCase().includes(q) : true))
      .slice(0, 50) // keep it snappy
  }, [skillQuery, selectedSkills])

  function addSkill(s: string) {
    setSelectedSkills(prev => [...new Set([...prev, s])])
    setSkillQuery('')
  }
  function removeSkill(s: string) {
    setSelectedSkills(prev => prev.filter(x => x !== s))
  }

  async function save() {
    if (!userId) return
    if (!serverUser) return alert('Profile is still loading. Please try again in a moment.')
    if (!name.trim()) return alert('Name is required')
    if (!username.trim()) return alert('Username is required')
    if (!location.trim()) return alert('Location is required')

    const trimmedPassword = newPassword.trim()
    const existingPassword = serverUser.password || me?.password || ''
    const passwordToPersist = trimmedPassword || existingPassword
    if (!passwordToPersist) {
      return alert('Please enter your password to save changes.')
    }

    setSaving(true)
    try {

      const body: Partial<User> = {
        name: name.trim(),
        username: username.trim(),
        emailId,           // keep existing email
        role,              // role isn’t changed here, but we send it back as part of the user
        location: location.trim(),
        skills: isEmployee ? selectedSkills : undefined,
      }

      if (passwordToPersist) body.password = trimmedPassword || passwordToPersist

      const { data: updated } = await axios.put<User>(`${API}/user/updateUser/${userId}`, body)

      // keep local session in sync with latest fields from server
      const storedUser = passwordToPersist ? { ...updated, password: passwordToPersist } : updated
      localStorage.setItem('fixmate_user', JSON.stringify(storedUser))
      alert('Profile updated!')
      setNewPassword('')
      await refetch()
    } catch (e: any) {
      alert(e?.response?.data?.message || e?.message || 'Failed to update profile')
    } finally {
      setSaving(false)
    }
  }

  if (!userId) {
    return (
      <div className="card p-6">
        <h1 className="text-lg font-semibold text-ink">Profile</h1>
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
          <h1 className="text-2xl font-semibold text-ink">My Profile</h1>
          <p className="text-sm text-muted">Keep your info current so employers/workers can find you easily.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/" className="btn">Home</Link>
        </div>
      </section>

      <section className="card p-5 space-y-5">
        {isLoading ? (
          <div className="text-sm text-muted">Loading profile…</div>
        ) : (
          <>
            {/* Basic info */}
            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <label className="label">Name</label>
                <input className="input" value={name} onChange={e => setName(e.target.value)} placeholder="Your full name" />
              </div>
              <div>
                <label className="label">Username</label>
                <input className="input" value={username} onChange={e => setUsername(e.target.value)} placeholder="Choose a username" />
              </div>

              <div>
                <label className="label">Email</label>
                <input className="input opacity-70 cursor-not-allowed" value={emailId} readOnly />
                <p className="text-xs text-muted mt-1">Email changes are disabled here.</p>
              </div>

              <div>
                <label className="label">Role</label>
                <input className="input opacity-70 cursor-not-allowed" value={role || ''} readOnly />
                <p className="text-xs text-muted mt-1">Role is set at registration. Admins must be granted manually.</p>
              </div>

              <div className="md:col-span-2">
                <label className="label">Location</label>
                <input
                  className="input"
                  value={location}
                  onChange={e => setLocation(e.target.value)}
                  placeholder="Address / landmark"
                />
              </div>
            </div>

            {/* Skills for employees */}
            {isEmployee && (
              <div className="space-y-2">
                <label className="label">Skills</label>
                <div className="flex flex-wrap gap-2">
                  {selectedSkills.length === 0 && (
                    <span className="text-sm text-muted">No skills chosen yet.</span>
                  )}
                  {selectedSkills.map(s => (
                    <button
                      type="button"
                      key={s}
                      onClick={() => removeSkill(s)}
                      className="badge badge-medium hover:opacity-80"
                      title="Remove"
                    >
                      {s} ×
                    </button>
                  ))}
                </div>

                <div className="mt-2 grid md:grid-cols-2 gap-2">
                  <input
                    className="input"
                    placeholder="Search skills to add…"
                    value={skillQuery}
                    onChange={e => setSkillQuery(e.target.value)}
                  />
                  <div className="rounded-xl border border-line bg-surface p-2 max-h-52 overflow-auto">
                    {filteredSkillOptions.length === 0 ? (
                      <div className="text-xs text-muted px-2 py-1">No matches.</div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {filteredSkillOptions.map(opt => (
                          <button
                            type="button"
                            key={opt}
                            onClick={() => addSkill(opt)}
                            className="badge hover:opacity-90"
                            title="Add"
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="md:col-span-2 flex gap-2">
                    <button type="button" className="btn" onClick={() => setSelectedSkills([])}>
                      Clear skills
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Password */}
            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <label className="label">New password (optional)</label>
                <input
                  className="input"
                  type="password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="Leave blank to keep current password"
                />
              </div>
            </div>

            <div className="pt-2 flex gap-2">
              <button className="btn btn-primary" onClick={save} disabled={saving}>
                {saving ? 'Saving…' : 'Save changes'}
              </button>
              <button
                className="btn"
                type="button"
                onClick={() => {
                  // reset to server state
                  if (!serverUser) return
                  setName(serverUser.name || '')
                  setUsername(serverUser.username || '')
                  setLocation(serverUser.location || '')
                  setSelectedSkills([...new Set(serverUser.skills || [])])
                  setNewPassword('')
                }}
              >
                Reset
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
