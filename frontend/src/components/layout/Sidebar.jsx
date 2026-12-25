import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'

function NavIcon({ name }) {
  const cls = 'h-4 w-4 shrink-0'
  switch (name) {
    case 'dashboard':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      )
    case 'investigation':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
        </svg>
      )
    case 'analytics':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" strokeLinecap="round" />
        </svg>
      )
    case 'cases':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
        </svg>
      )
    default:
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
        </svg>
      )
  }
}

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/investigation', label: 'Investigation', icon: 'investigation' },
  { to: '/analytics', label: 'Analytics', icon: 'analytics' },
  { to: '/cases', label: 'Cases', icon: 'cases' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
]

export default function Sidebar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <aside className="flex h-screen w-64 shrink-0 flex-col border-r border-hairline bg-panel/95">
      <div className="flex items-center gap-3 border-b border-hairline px-5 py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan/30 bg-cyan/10 text-cyan shadow-[0_0_16px_rgba(61,214,196,0.18)]">
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3z" />
            <circle cx="12" cy="11" r="2.5" />
          </svg>
        </div>
        <div>
          <span className="block font-mono text-base font-bold tracking-wider text-cyan">TRACER</span>
          <span className="block font-mono text-[10px] uppercase tracking-widest text-muted">
            VLM Forensics
          </span>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `group relative flex items-center gap-3 rounded-lg px-3 py-2.5 font-sans text-sm font-medium transition-all ${
                isActive
                  ? 'bg-cyan/10 text-cyan shadow-[inset_0_0_0_1px_rgba(61,214,196,0.22)]'
                  : 'text-muted hover:bg-hairline/50 hover:text-ink'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span
                    className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-cyan"
                    aria-hidden="true"
                  />
                )}
                <span aria-hidden="true">
                  <NavIcon name={item.icon} />
                </span>
                {item.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-hairline px-4 py-4">
        {user && (
          <div className="mb-3 rounded-lg border border-hairline bg-void/60 p-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-cyan/30 bg-cyan/10 font-mono text-xs font-semibold uppercase text-cyan">
                {user.username?.slice(0, 2) || 'TR'}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-sans text-sm font-medium text-ink">{user.username}</div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
                  {user.role}
                </div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="mt-2.5 w-full rounded border border-hairline px-2.5 py-1 font-mono text-[11px] text-muted transition-colors hover:border-cyan/40 hover:text-cyan"
            >
              Log out
            </button>
          </div>
        )}
        <div className="flex items-center justify-between px-1 font-mono text-[10px] text-muted">
          <span>TRACER v0.1.0</span>
          <span>CLIP Dual-Encoder</span>
        </div>
      </div>
    </aside>
  )
}
