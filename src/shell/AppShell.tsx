// src/AppShell.tsx
import { Outlet, NavLink, Link, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'

function getUser() {
  try { return JSON.parse(localStorage.getItem('fixmate_user') || 'null') } catch { return null }
}
type Role = '' | 'employee' | 'employer' | 'admin' | 'superadmin';

function normalizeRole(u: any): Role {
  const raw = (u?.role ?? u?.userRole ?? u?.userType ?? '')
    .toString()
    .trim()
    .toLowerCase();

  const map: Record<string, Role> = {
    employee: 'employee',
    emp: 'employee',
    employer: 'employer',
    admin: 'admin',
    superadmin: 'superadmin',
    'super-admin': 'superadmin',
    'super_admin': 'superadmin',
  };

  return map[raw] ?? '';
}

export default function AppShell() {
  const loc = useLocation()
  const nav = useNavigate()
  const [user, setUser] = useState<any>(getUser())
  const role = normalizeRole(user)

  useEffect(() => {
    const update = () => setUser(getUser())
    const onStorage = (e: StorageEvent) => { if (e.key === 'fixmate_user') update() }

    // sync on mount and on route changes
    update()
    // sync when Login writes to localStorage in the same tab
    window.addEventListener('fixmate-auth', update)
    // sync across tabs/windows
    window.addEventListener('storage', onStorage)

    return () => {
      window.removeEventListener('fixmate-auth', update)
      window.removeEventListener('storage', onStorage)
    }
  }, [loc])

  function logout() {
    localStorage.removeItem('fixmate_user')
    setUser(null)
    // notify other parts/tabs
    window.dispatchEvent(new Event('fixmate-auth'))
    nav('/login', { replace: true })
  }

  return (
    <div className="app-frame">
      {/* Top nav */}
      <header className="sticky top-0 z-40 app-nav">
        <div className="container-narrow flex h-14 items-center justify-between">
          <Link to="/" className="text-ink font-semibold tracking-tight">FixMate</Link>

          {/* Header pills */}
          <nav className="pills">
            <NavItem to="/" end>Home</NavItem>
            {user ? (
              <>
                {role === 'employee' && <NavItem to="/worker">My Jobs</NavItem>}
                {role === 'employer' && <NavItem to="/employer">My Jobs</NavItem>}
                {(role === 'admin' || role === 'superadmin') && <NavItem to="/admin">Admin</NavItem>}
                <NavItem to="/profile">Profile</NavItem>
                <button type="button" onClick={logout} className="pill">Logout</button>
              </>
            ) : (
              <>
                <NavItem to="/login">Login</NavItem>
                <NavItem to="/register">Sign up</NavItem>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Page content */}
      <main className="container-narrow py-8">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="py-10 text-center text-xs text-muted">
        © {new Date().getFullYear()} FixMate — built with care.
      </footer>
    </div>
  )
}

function NavItem({
  to, children, end = false
}: { to: string; children: React.ReactNode; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => ["pill", isActive ? "is-active" : ""].join(" ")}
    >
      {children}
    </NavLink>
  )
}