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

export default function Manage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const active = searchParams.get('tab') ?? 'habits'

  function setTab(key: string) {
    setSearchParams({ tab: key })
  }

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold text-slate-900 mb-6">Manage</h1>

      {/* Tab bar */}
      <div className="flex gap-1 mb-6 bg-slate-100 p-1 rounded-xl w-fit">
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              active === key
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {active === 'habits'    && <HabitsTab />}
      {active === 'goals'     && <GoalsTab />}
      {active === 'tasks'     && <TasksTab />}
      {active === 'reminders' && <RemindersTab />}
    </div>
  )
}
