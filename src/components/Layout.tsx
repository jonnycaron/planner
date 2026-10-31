import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

const NAV = [
  { to: '/today',      label: 'Today'      },
  { to: '/manage',     label: 'Manage'     },
  { to: '/journal',    label: 'Journal'    },
  { to: '/history',    label: 'History'    },
  { to: '/review',     label: '360'        },
  { to: '/clients',    label: 'Clients'    },
  { to: '/philosophy', label: 'Philosophy' },
  { to: '/financial',  label: 'Finance'    },
]

function MobileFABNav() {
  const [open, setOpen] = useState(false)

  return (
    <>
      {/* Transparent backdrop — closes menu on outside tap */}
      {open && (
        <div
          className="fixed inset-0 z-[39]"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Vertical nav card */}
      {open && (
        <div
          className="fixed right-4 z-[41] overflow-hidden"
          style={{
            bottom: 80,
            width: 190,
            background: 'var(--color-surface)',
            boxShadow: 'var(--shadow-lg)',
            borderRadius: 'calc(var(--radius-lg) * 1.15)',
          }}
        >
          {NAV.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `block w-full px-4 py-3 text-sm text-left transition-colors no-underline ${
                  isActive
                    ? 'bg-organic-accent-100 text-organic-accent-800 font-semibold'
                    : 'text-organic-text hover:bg-organic-neutral-100'
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </div>
      )}

      {/* FAB */}
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-label={open ? 'Close navigation' : 'Open navigation'}
        className="fixed right-4 z-[42] w-14 h-14 rounded-full flex items-center justify-center text-xl text-organic-bg shadow-organic-lg active:scale-95 transition-transform"
        style={{ bottom: 16, background: 'var(--color-accent)' }}
      >
        {open ? '✕' : '☰'}
      </button>
    </>
  )
}

export default function Layout() {
  const { user, signOut } = useAuth()

  return (
    <div
      className="flex flex-col min-h-screen"
      style={{ background: 'var(--color-bg)', color: 'var(--color-text)', fontFamily: 'var(--font-body)' }}
    >
      {/* Top nav — desktop only */}
      <header
        className="hidden md:flex items-center shrink-0"
        style={{
          padding: 'var(--space-3) var(--space-6)',
          gap: 'var(--space-4)',
          borderBottom: '1px solid var(--color-divider)',
        }}
      >
        <span
          className="text-organic-text"
          style={{ fontFamily: 'var(--font-heading)', fontSize: 18, marginRight: 'auto', letterSpacing: '-0.01em' }}
        >
          Jonny's Notebook
        </span>

        {NAV.map(({ to, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `text-sm no-underline transition-colors ${
                isActive
                  ? 'text-organic-accent font-semibold'
                  : 'text-organic-text hover:text-organic-accent'
              }`
            }
          >
            {label}
          </NavLink>
        ))}

        <div
          className="flex items-center"
          style={{
            marginLeft: 'var(--space-4)',
            gap: 'var(--space-3)',
            borderLeft: '1px solid var(--color-divider)',
            paddingLeft: 'var(--space-4)',
          }}
        >
          <span className="text-xs text-organic-neutral-500 truncate max-w-[140px]">{user?.email}</span>
          <button
            onClick={signOut}
            className="text-xs text-organic-neutral-500 hover:text-organic-text transition-colors"
          >
            Sign out
          </button>
        </div>
      </header>

      {/* Main content — pb-20 clears the 56px FAB + 16px bottom gap on mobile */}
      <main className="flex-1 overflow-auto pb-20 md:pb-0">
        <Outlet />
      </main>

      {/* Mobile FAB nav */}
      <div className="md:hidden">
        <MobileFABNav />
      </div>
    </div>
  )
}
