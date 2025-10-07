import { createBrowserRouter, Navigate } from 'react-router-dom'

import AppShell from './shell/AppShell'
import Landing from './pages/Landing'
import Login from './pages/auth/Login'
import Register from './pages/auth/Register'
import VerifyEmail from './pages/auth/VerifyEmail'
import ForgotPassword from './pages/auth/ForgotPassword'
import ResetPassword from './pages/auth/ResetPassword'

import EmployerDashboard from './pages/employer/Dashboard'
import PostJob from './pages/employer/PostJob'          // ← add this
import WorkerJobs from './pages/worker/Jobs'
import AdminPanel from './pages/admin/AdminPanel'
import Profile from './pages/profile/Profile'

const isAuthed = () => {
  try { return !!JSON.parse(localStorage.getItem('fixmate_user') || 'null') } catch { return false }
}
const requireAuth = (el: JSX.Element) => (isAuthed() ? el : <Navigate to="/login" replace />)

const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <Landing /> },

      { path: 'login', element: <Login /> },
      { path: 'register', element: <Register /> },
      { path: 'verify', element: <VerifyEmail /> },
      { path: 'verify-email', element: <VerifyEmail /> },
      { path: 'forgot', element: <ForgotPassword /> },
      { path: 'reset-password', element: <ResetPassword /> },

      { path: 'profile', element: requireAuth(<Profile />) },

      { path: 'employer', element: requireAuth(<EmployerDashboard />) },
      { path: 'employer/post', element: requireAuth(<PostJob />) },  // ← route to DurationWheel page

      { path: 'worker', element: requireAuth(<WorkerJobs />) },
      { path: 'admin', element: requireAuth(<AdminPanel />) },
    ],
  },
])

export default router