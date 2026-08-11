import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

const NAV = [
  { to: '/today',    label: 'Today',    icon: '☀️'  },
  { to: '/manage',   label: 'Manage',   icon: '⚙️'  },
  { to: '/journal',  label: 'Journal',  icon: '📓'  },
  { to: '/history',  label: 'History',  icon: '📊'  },
  { to: '/review',   label: '360',      icon: '🔍'  },
  { to: '/clients',  label: 'Clients',  icon: '👤'  },
]

export default function Layout() {
  const { user, signOut } = useAuth()

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Sidebar — desktop only */}
      <aside className="hidden md:flex md:flex-col w-56 shrink-0 bg-slate-900">
        <div className="px-5 py-6 border-b border-slate-800">
          <span className="text-white font-bold text-base leading-tight">Jonny's Planner</span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-0.5">
          {NAV.map(({ to, label, icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                  isActive
                    ? 'bg-slate-700 text-white font-medium'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`
              }
            >
              <span className="text-base leading-none">{icon}</span>
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="px-4 py-4 border-t border-slate-800">
          <p className="text-xs text-slate-500 truncate mb-2">{user?.email}</p>
          <button
            onClick={signOut}
            className="text-xs text-slate-400 hover:text-white transition-colors"
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* Main content — pb-16 on mobile to clear the bottom nav */}
      <main className="flex-1 overflow-auto pb-16 md:pb-0">
        <Outlet />
      </main>

      {/* Bottom nav — mobile only */}
      <nav className="fixed bottom-0 inset-x-0 md:hidden bg-slate-900 border-t border-slate-800 flex z-50">
        {NAV.map(({ to, label, icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center justify-center py-2 gap-0.5 transition-colors ${
                isActive ? 'text-white' : 'text-slate-500'
              }`
            }
          >
            <span className="text-lg leading-none">{icon}</span>
            <span className="text-[10px] leading-tight font-medium">{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
