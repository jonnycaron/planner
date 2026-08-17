import { useSearchParams } from 'react-router-dom'
import HabitsTab from './manage/HabitsTab'
import GoalsTab from './manage/GoalsTab'
import TasksTab from './manage/TasksTab'
import RemindersTab from './manage/RemindersTab'

const TABS = [
  { key: 'habits',    label: 'Habits'    },
  { key: 'goals',     label: 'Goals'     },
  { key: 'tasks',     label: 'Tasks'     },
  { key: 'reminders', label: 'Reminders' },
]

function getDayType(): { label: string; detail: string } {
  const dow = new Date().getDay() // 0=Sun 1=Mon 2=Tue 3=Wed 4=Thu 5=Fri 6=Sat
  if (dow === 2 || dow === 4) return { label: 'Office day', detail: 'Tue & Thu — you\'re in the building.' }
  if (dow === 1 || dow === 3 || dow === 5) return { label: 'WFH day', detail: 'Mon, Wed & Fri — heads down at home.' }
  return { label: 'Weekend', detail: 'Rest and reflect.' }
}

export default function Manage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const active = searchParams.get('tab') ?? 'habits'
  const { label: dayLabel, detail: dayDetail } = getDayType()

  function setTab(key: string) { setSearchParams({ tab: key }) }

  return (
    <div style={{ padding: 'var(--space-4)', maxWidth: 900, margin: '0 auto' }} className="md:px-6 md:py-6">

      {/* Header */}
      <div style={{ marginBottom: 'var(--space-6)' }}>
        <h1 style={{
          fontFamily: 'var(--font-heading)',
          fontSize: 'clamp(20px, 5vw, 26px)',
          margin: 0,
          color: 'var(--color-text)',
          lineHeight: 1.12,
        }}>
          The plan lives here, not in your head.
        </h1>
        <p style={{ marginTop: 'var(--space-2)', fontSize: 13, color: 'color-mix(in srgb, var(--color-text) 52%, transparent)', margin: 'var(--space-2) 0 0' }}>
          <span style={{ fontWeight: 600, color: 'var(--color-accent)' }}>{dayLabel}</span>
          {' — '}{dayDetail}
        </p>
      </div>

      {/* Segmented control */}
      <div style={{
        display: 'inline-flex',
        gap: 2,
        background: 'var(--color-surface)',
        borderRadius: 999,
        padding: 4,
        marginBottom: 'var(--space-6)',
        boxShadow: 'var(--shadow-sm)',
      }}>
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            style={{
              padding: '6px 14px',
              borderRadius: 999,
              fontSize: 13,
              fontWeight: active === key ? 600 : 400,
              fontFamily: 'var(--font-body)',
              background: active === key ? 'var(--color-bg)' : 'transparent',
              color: active === key
                ? 'var(--color-accent)'
                : 'color-mix(in srgb, var(--color-text) 55%, transparent)',
              boxShadow: active === key ? 'var(--shadow-sm)' : 'none',
              border: 'none',
              cursor: 'pointer',
              transition: 'all 0.15s',
              whiteSpace: 'nowrap',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {active === 'habits'    && <HabitsTab />}
      {active === 'goals'     && <GoalsTab />}
      {active === 'tasks'     && <TasksTab />}
      {active === 'reminders' && <RemindersTab />}
    </div>
  )
}
