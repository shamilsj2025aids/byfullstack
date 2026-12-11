import { Link } from 'react-router-dom'

export default function TopBar({ user, onLogout }) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link className="brand-link" to="/">
          <img className="brand-logo" src="/by-logo.png" alt="BY" />
          <span className="brand-name">BOQ Studio</span>
        </Link>
        {user && (
          <div className="topbar-actions">
            <span className="topbar-user">{user.name}</span>
            <button className="topbar-signout" type="button" onClick={onLogout}>
              Sign out
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
