import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import TopBar from './components/TopBar'
import { getCurrentUser, logoutUser, pingHealth } from './lib/api'
import AuthScreen from './screens/AuthScreen'
import CalculatingScreen from './screens/CalculatingScreen'
import ConfirmScreen from './screens/ConfirmScreen'
import ConstraintsScreen from './screens/ConstraintsScreen'
import PlansScreen from './screens/PlansScreen'
import ResultsScreen from './screens/ResultsScreen'
import RoomsScreen from './screens/RoomsScreen'
import './App.css'

export default function App() {
  const [user, setUser] = useState(null)
  const [checkingSession, setCheckingSession] = useState(true)

  useEffect(() => {
    pingHealth()
    let active = true
    getCurrentUser()
      .then((profile) => {
        if (active) setUser(profile)
      })
      .catch(() => {
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setCheckingSession(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function handleLogout() {
    await logoutUser().catch(() => null)
    setUser(null)
  }

  if (checkingSession) {
    return (
      <div className="boot-screen">
        <p className="muted-copy">Loading workspace...</p>
      </div>
    )
  }

  return (
    <BrowserRouter>
      <div className="app-shell">
        <TopBar user={user} onLogout={handleLogout} />
        <Routes>
          <Route
            path="/login"
            element={user ? <Navigate to="/" replace /> : <AuthScreen mode="login" onSuccess={setUser} />}
          />
          <Route
            path="/register"
            element={user ? <Navigate to="/" replace /> : <AuthScreen mode="register" onSuccess={setUser} />}
          />
          <Route
            path="/"
            element={user ? <PlansScreen /> : <Navigate to="/login" replace />}
          />
          <Route
            path="/plans/:id/rooms"
            element={user ? <RoomsScreen /> : <Navigate to="/login" replace />}
          />
          <Route
            path="/plans/:id/confirm"
            element={user ? <ConfirmScreen /> : <Navigate to="/login" replace />}
          />
          <Route
            path="/plans/:id/constraints"
            element={user ? <ConstraintsScreen /> : <Navigate to="/login" replace />}
          />
          <Route
            path="/plans/:id/calculating"
            element={user ? <CalculatingScreen /> : <Navigate to="/login" replace />}
          />
          <Route
            path="/plans/:id/results"
            element={user ? <ResultsScreen /> : <Navigate to="/login" replace />}
          />
          <Route
            path="*"
            element={<Navigate to={user ? '/' : '/login'} replace />}
          />
        </Routes>
      </div>
    </BrowserRouter>
  )
}
