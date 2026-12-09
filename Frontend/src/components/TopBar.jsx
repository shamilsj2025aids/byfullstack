import { Compass, LogOut } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function TopBar({ user, onLogout }) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link className="brand-link" to="/">
          <span className="brand-icon">
            <Compass size={18} />
          </span>
          <span className="brand-name">PlanQuant</span>
          <span className="brand-tag">BOQ Estimator</span>
        </Link>
        {user && (
          <div className="topbar-actions">
            <span className="topbar-user">{user.name}</span>
            <button className="ghost-button" type="button" onClick={onLogout}>
              <LogOut size={15} />
              <span>Sign out</span>
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
