import { Link } from 'react-router-dom'

export default function TopBar({ user, onLogout }) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link className="topbar-left" to="/">
          <span className="brand-name">BOQ Studio</span>
        </Link>
        <Link className="topbar-center" to="/" aria-label="BY Home">
          <img className="brand-logo" src="/by-logo.png" alt="BY" />
        </Link>
        <div className="topbar-actions">
          {user && (
            <>
              <span className="topbar-user">{user.name}</span>
              <button className="topbar-signout" type="button" onClick={onLogout}>
                Sign out
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
