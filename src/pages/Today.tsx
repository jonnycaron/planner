import { useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { Task, Habit, HabitLog, Client } from '../types/database'

type TaskWithClient = Task & { clients: Pick<Client, 'name' | 'company'> | null }
type HabitWithStatus = Habit & { completed: boolean; logId: string | undefined }
type ClientSummary   = Pick<Client, 'id' | 'name' | 'poc_status'>

const TODAY = new Date().toISOString().split('T')[0]
const TODAY_DOW = (new Date().getDay() + 6) % 7 // 0=Mon … 6=Sun

const _tom = new Date()
_tom.setDate(_tom.getDate() + 1)
const TOMORROW = _tom.toISOString().split('T')[0]

const DAY_LABEL = new Date().toLocaleDateString('en-GB', {
  weekday: 'long', day: 'numeric', month: 'long',
})

const POC_COLORS: Record<string, string> = {
  'Discovery':   'bg-blue-100 text-blue-700',
  'Active POC':  'bg-indigo-100 text-indigo-700',
  'POV':         'bg-purple-100 text-purple-700',
  'Proposal':    'bg-amber-100 text-amber-700',
  'Closed Won':  'bg-emerald-100 text-emerald-700',
  'Closed Lost': 'bg-red-100 text-red-700',
  'Nurture':     'bg-slate-100 text-slate-600',
}

// ── Helpers ────────────────────────────────────────────────

function priorityColor(p: Task['priority']) {
  if (p === 'high')   return 'bg-red-100 text-red-700'
  if (p === 'medium') return 'bg-amber-100 text-amber-700'
  return 'bg-slate-100 text-slate-500'
}

function isOverdue(due: string | null) {
  return due && due < TODAY
}

const BUCKET_PILL: Record<string, string> = {
  relationship: 'bg-purple-100 text-purple-700',
  personal:     'bg-blue-100 text-blue-700',
}

// ── Shared components (reused in Prompts 3, 6, …) ─────────

export function ProgressBar({ done, total, color }: { done: number; total: number; color: string }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100)
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-300 ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs tabular-nums text-slate-400 shrink-0">{done}/{total}</span>
    </div>
  )
}

export function TaskCard({ task, onToggle, showBucket, onRollover }: {
  task: TaskWithClient; onToggle: () => void; showBucket?: boolean; onRollover?: () => void
}) {
  const done = task.status === 'done'
  const rolledN = task.rollover_count ?? 0
  return (
    <label className="flex items-start gap-3 py-2.5 px-3 rounded-lg hover:bg-slate-50 cursor-pointer group">
      <input type="checkbox" checked={done} onChange={onToggle}
        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className={`text-sm leading-snug ${done ? 'line-through text-slate-400' : 'text-slate-800'}`}>{task.title}</p>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          {task.clients && <span className="text-xs text-slate-400">{task.clients.name}</span>}
          {task.due_date && (
            <span className={`text-xs font-medium ${isOverdue(task.due_date) ? 'text-red-500' : 'text-slate-400'}`}>
              {isOverdue(task.due_date) ? 'Overdue · ' : ''}{task.due_date}
            </span>
          )}
          <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${priorityColor(task.priority)}`}>{task.priority}</span>
          {showBucket && (
            <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${BUCKET_PILL[task.category] ?? 'bg-slate-100 text-slate-500'}`}>
              {task.category}
            </span>
          )}
          {rolledN >= 3 && (
            <span className="text-xs px-1.5 py-0.5 rounded font-medium bg-amber-50 text-amber-500">
              rolled ×{rolledN}
            </span>
          )}
        </div>
      </div>
      {onRollover && !done && (
        <button
          type="button"
          onClick={e => { e.preventDefault(); onRollover() }}
          className="shrink-0 self-center text-xs text-slate-300 hover:text-indigo-500 px-1.5 py-0.5 rounded transition-colors md:opacity-0 md:group-hover:opacity-100 focus:opacity-100"
          title="Roll to tomorrow"
        >
          →
        </button>
      )}
    </label>
  )
}

export function HabitChip({ habit, onToggle }: { habit: HabitWithStatus; onToggle: () => void }) {
  return (
    <button onClick={onToggle}
      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all text-left ${
        habit.completed
          ? 'bg-slate-50 border-slate-200 text-slate-400 line-through'
          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
      }`}>
      {habit.icon && <span className="text-base leading-none shrink-0">{habit.icon}</span>}
      <span className="flex-1 min-w-0 truncate">{habit.name}</span>
      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: habit.color ?? '#94a3b8' }} />
    </button>
  )
}

// ── Layout primitives ──────────────────────────────────────

function StatChip({ label, value, accent }: { label: string; value: string | number; accent: string }) {
  return (
    <div className={`flex-1 min-w-0 rounded-xl px-3 py-2 text-center ${accent}`}>
      <p className="text-xl font-bold leading-none">{value}</p>
      <p className="text-[11px] mt-1 opacity-60 font-medium truncate">{label}</p>
    </div>
  )
}

export function Panel({ title, stat, accent, className, children }: {
  title: string; stat: string | number; accent: string; className?: string; children?: React.ReactNode
}) {
  return (
    <div className={`bg-white rounded-2xl border border-slate-200 flex flex-col overflow-hidden ${className ?? ''}`}>
      <div className={`px-4 py-3 border-b border-slate-100 flex items-center justify-between shrink-0 ${accent}`}>
        <h2 className="font-semibold text-sm">{title}</h2>
        <span className="text-lg font-bold leading-none">{stat}</span>
      </div>
      <div className="flex-1 overflow-y-auto">
        {children ?? (
          <div className="h-full flex items-center justify-center p-8">
            <p className="text-sm text-slate-300">—</p>
          </div>
        )}
      </div>
    </div>
  )
}

function ViewToggle({ view, onChange }: {
  view: 'work' | 'personal'; onChange: (v: 'work' | 'personal') => void
}) {
  return (
    <div className="flex items-center bg-slate-200 p-1 rounded-xl gap-1 shrink-0">
      <button onClick={() => onChange('work')}
        className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-all ${
          view === 'work' ? 'bg-white shadow-sm text-indigo-700' : 'text-slate-500 hover:text-slate-700'
        }`}>Work</button>
      <button onClick={() => onChange('personal')}
        className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-all ${
          view === 'personal' ? 'bg-white shadow-sm text-violet-700' : 'text-slate-500 hover:text-slate-700'
        }`}>Personal</button>
    </div>
  )
}

// ── Tomorrow preview (read-only, collapsed by default) ─────

function TomorrowSection({ tasks }: { tasks: TaskWithClient[] }) {
  const [open, setOpen] = useState(false)
  if (tasks.length === 0) return null
  return (
    <div className="pt-1 border-t border-slate-100 mt-2">
      <button
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-1.5 w-full px-2 py-2 text-left hover:bg-slate-50 rounded-lg transition-colors group"
      >
        <span className="text-xs font-medium text-slate-400 group-hover:text-slate-500">
          Tomorrow ({tasks.length})
        </span>
        <span className="text-[10px] text-slate-300 group-hover:text-slate-400 ml-auto">
          {open ? '▲' : '▼'}
        </span>
      </button>
      {open && (
        <div className="opacity-60 pb-1">
          {tasks.map(t => (
            <div key={t.id} className="flex items-start gap-3 py-2 px-3">
              <span className="mt-1 w-3 h-3 rounded-full border border-slate-300 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-slate-500 leading-snug truncate">{t.title}</p>
                {t.clients && (
                  <p className="text-xs text-slate-400 mt-0.5">{t.clients.name}</p>
                )}
              </div>
              {t.priority === 'high' && (
                <span className="text-xs px-1.5 py-0.5 rounded font-medium bg-red-50 text-red-400 shrink-0">high</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Work panel content components ──────────────────────────

function TasksDueContent({ tasks, tomorrow, onToggle, onRollover }: {
  tasks: TaskWithClient[]
  tomorrow: TaskWithClient[]
  onToggle: (id: string, status: Task['status']) => void
  onRollover: (id: string) => void
}) {
  const pending = tasks.filter(t => t.status !== 'done')
  const done    = tasks.filter(t => t.status === 'done')

  // Group pending tasks by client
  const groupMap = new Map<string, { name: string; pending: TaskWithClient[]; done: TaskWithClient[] }>()
  tasks.forEach(t => {
    const key  = t.client_id ?? '__none__'
    const name = t.clients?.name ?? 'General'
    if (!groupMap.has(key)) groupMap.set(key, { name, pending: [], done: [] })
    const g = groupMap.get(key)!
    if (t.status === 'done') g.done.push(t)
    else g.pending.push(t)
  })
  const groups = [...groupMap.values()].filter(g => g.pending.length > 0)

  if (pending.length === 0 && done.length === 0) {
    return (
      <div className="p-3">
        <div className="flex items-center justify-center py-8">
          <p className="text-sm text-slate-400 italic text-center">No work tasks due today</p>
        </div>
        <TomorrowSection tasks={tomorrow} />
      </div>
    )
  }

  return (
    <div className="p-3 space-y-2">
      {groups.map(({ name, pending: gp, done: gd }) => (
        <div key={name} className="border border-slate-100 rounded-xl overflow-hidden">
          <div className="px-3 py-2 bg-slate-50 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 truncate">{name}</span>
            <span className="text-xs text-slate-400 shrink-0 ml-2">{gp.length} left</span>
          </div>
          <div className="px-3 pt-2 pb-1">
            <ProgressBar done={gd.length} total={gp.length + gd.length} color="bg-indigo-500" />
          </div>
          <div className="px-1 pb-1">
            {gp.map(t => <TaskCard key={t.id} task={t} onToggle={() => onToggle(t.id, t.status)} onRollover={() => onRollover(t.id)} />)}
          </div>
        </div>
      ))}

      {done.length > 0 && (
        <div className="pt-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-300 px-2 pb-1">Completed today</p>
          {done.map(t => <TaskCard key={t.id} task={t} onToggle={() => onToggle(t.id, t.status)} />)}
        </div>
      )}

      <TomorrowSection tasks={tomorrow} />
    </div>
  )
}

function HabitsContent({ habits, onToggle }: {
  habits: HabitWithStatus[]
  onToggle: (h: HabitWithStatus) => void
}) {
  if (habits.length === 0) {
    return (
      <div className="flex items-center justify-center h-full p-8">
        <p className="text-sm text-slate-400 italic text-center">No habits scheduled today</p>
      </div>
    )
  }
  return (
    <div className="p-3 flex flex-col gap-2">
      {habits.map(h => <HabitChip key={h.id} habit={h} onToggle={() => onToggle(h)} />)}
    </div>
  )
}

function ClientsContent({ clients }: { clients: ClientSummary[] }) {
  if (clients.length === 0) {
    return (
      <div className="flex items-center justify-center h-full p-8">
        <p className="text-sm text-slate-400 italic text-center">No clients yet</p>
      </div>
    )
  }
  return (
    <div className="divide-y divide-slate-50">
      {clients.map(c => (
        <div key={c.id} className="flex items-center gap-3 px-4 py-2.5">
          <div className="w-7 h-7 rounded-full bg-indigo-100 flex items-center justify-center shrink-0">
            <span className="text-xs font-bold text-indigo-700">{c.name[0].toUpperCase()}</span>
          </div>
          <span className="flex-1 text-sm text-slate-800 truncate">{c.name}</span>
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${POC_COLORS[c.poc_status] ?? 'bg-slate-100 text-slate-600'}`}>
            {c.poc_status}
          </span>
        </div>
      ))}
    </div>
  )
}

// ── Personal panel content components ─────────────────────

function PersonalTasksDueContent({ tasks, tomorrow, onToggle, onRollover }: {
  tasks: TaskWithClient[]
  tomorrow: TaskWithClient[]
  onToggle: (id: string, status: Task['status']) => void
  onRollover: (id: string) => void
}) {
  const pending = tasks.filter(t => t.status !== 'done')
  const done    = tasks.filter(t => t.status === 'done')

  if (pending.length === 0 && done.length === 0) {
    return (
      <div className="p-3">
        <div className="flex items-center justify-center py-8">
          <p className="text-sm text-slate-400 italic text-center">No personal tasks due today</p>
        </div>
        <TomorrowSection tasks={tomorrow} />
      </div>
    )
  }

  return (
    <div className="p-3 space-y-1">
      {pending.map(t => (
        <TaskCard key={t.id} task={t} onToggle={() => onToggle(t.id, t.status)} onRollover={() => onRollover(t.id)} />
      ))}
      {done.length > 0 && (
        <div className="pt-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-300 px-2 pb-1">Completed today</p>
          {done.map(t => (
            <TaskCard key={t.id} task={t} onToggle={() => onToggle(t.id, t.status)} />
          ))}
        </div>
      )}
      <TomorrowSection tasks={tomorrow} />
    </div>
  )
}

function RelationshipsContent({ tasks, onToggle, onRollover }: {
  tasks: TaskWithClient[]
  onToggle: (id: string, status: Task['status']) => void
  onRollover: (id: string) => void
}) {
  const pending = tasks.filter(t => t.status !== 'done')
  const done    = tasks.filter(t => t.status === 'done')

  if (pending.length === 0 && done.length === 0) {
    return (
      <div className="flex items-center justify-center h-full p-8">
        <p className="text-sm text-slate-400 italic text-center">No relationship tasks due today</p>
      </div>
    )
  }

  return (
    <div className="p-3 space-y-1">
      {pending.map(t => (
        <TaskCard key={t.id} task={t} onToggle={() => onToggle(t.id, t.status)} onRollover={() => onRollover(t.id)} />
      ))}
      {done.length > 0 && (
        <div className="pt-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-300 px-2 pb-1">Completed today</p>
          {done.map(t => (
            <TaskCard key={t.id} task={t} onToggle={() => onToggle(t.id, t.status)} />
          ))}
        </div>
      )}
    </div>
  )
}

// ── Mobile quick-add bottom sheet ─────────────────────────

function QuickAddSheet({ defaultView, onAdd, onClose }: {
  defaultView: 'work' | 'personal'
  onAdd: (t: { title: string; category: Task['category']; due_date: string | null }) => Promise<void>
  onClose: () => void
}) {
  const [title, setTitle]       = useState('')
  const [tabView, setTabView]   = useState<'work' | 'personal'>(defaultView)
  const [category, setCategory] = useState<Task['category']>(defaultView === 'personal' ? 'personal' : 'work')
  const [dueDate, setDueDate]   = useState(TODAY)
  const [saving, setSaving]     = useState(false)

  function switchTab(v: 'work' | 'personal') {
    setTabView(v)
    setCategory(v === 'work' ? 'work' : 'personal')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    setSaving(true)
    await onAdd({ title: title.trim(), category, due_date: dueDate || null })
    setSaving(false)
    onClose()
  }

  return (
    <>
      <div className="fixed inset-0 bg-black/30 z-40 md:hidden" onClick={onClose} />
      <div className="fixed bottom-0 inset-x-0 z-50 md:hidden bg-white rounded-t-2xl shadow-xl px-4 pt-4 pb-10">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-slate-900">Quick Add</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-lg leading-none">✕</button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <input
            autoFocus
            placeholder="Task title…"
            value={title}
            onChange={e => setTitle(e.target.value)}
            className="w-full text-sm px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <div className="flex items-center bg-slate-100 p-1 rounded-xl gap-1">
            <button type="button" onClick={() => switchTab('work')}
              className={`flex-1 py-1.5 rounded-lg text-sm font-medium transition-all ${tabView === 'work' ? 'bg-white shadow-sm text-indigo-700' : 'text-slate-500'}`}>
              Work
            </button>
            <button type="button" onClick={() => switchTab('personal')}
              className={`flex-1 py-1.5 rounded-lg text-sm font-medium transition-all ${tabView === 'personal' ? 'bg-white shadow-sm text-violet-700' : 'text-slate-500'}`}>
              Personal
            </button>
          </div>
          {tabView === 'personal' && (
            <div className="flex gap-2">
              <button type="button" onClick={() => setCategory('personal')}
                className={`flex-1 py-1.5 rounded-lg text-sm font-medium border transition-all ${category === 'personal' ? 'bg-blue-50 border-blue-300 text-blue-700' : 'border-slate-200 text-slate-500'}`}>
                Personal
              </button>
              <button type="button" onClick={() => setCategory('relationship')}
                className={`flex-1 py-1.5 rounded-lg text-sm font-medium border transition-all ${category === 'relationship' ? 'bg-purple-50 border-purple-300 text-purple-700' : 'border-slate-200 text-slate-500'}`}>
                Relationship
              </button>
            </div>
          )}
          <input
            type="date"
            value={dueDate}
            onChange={e => setDueDate(e.target.value)}
            className="w-full text-sm px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={!title.trim() || saving}
            className="w-full bg-indigo-600 text-white py-2.5 rounded-xl font-semibold text-sm disabled:opacity-50 transition-opacity"
          >
            {saving ? 'Adding…' : 'Add Task'}
          </button>
        </form>
      </div>
    </>
  )
}

// ── Today page ─────────────────────────────────────────────
export default function Today() {
  const { user } = useAuth()
  const [view, setView]                   = useState<'work' | 'personal'>('work')
  const [tasks, setTasks]                 = useState<TaskWithClient[]>([])
  const [habits, setHabits]               = useState<HabitWithStatus[]>([])
  const [clients, setClients]             = useState<ClientSummary[]>([])
  const [upcomingTasks, setUpcomingTasks] = useState<TaskWithClient[]>([])
  const [loading, setLoading]             = useState(true)
  const [activePane, setActivePane]       = useState(0)
  const [showQuickAdd, setShowQuickAdd]   = useState(false)
  const scrollRef                         = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!user) return
    fetchAll()
  }, [user?.id])

  async function fetchAll() {
    setLoading(true)
    const [tasksRes, habitsRes, logsRes, upcomingRes, clientsRes] = await Promise.all([
      supabase.from('tasks').select('*, clients(name, company)')
        .or(`due_date.lte.${TODAY},due_date.is.null`)
        .or(`status.neq.done,completed_at.gte.${TODAY}T00:00:00`)
        .order('due_date', { ascending: true }),
      supabase.from('habits').select('*').eq('is_active', true).order('created_at', { ascending: true }),
      supabase.from('habit_logs').select('*').eq('completed_at', TODAY),
      supabase.from('tasks').select('*, clients(name, company)')
        .eq('due_date', TOMORROW)
        .neq('status', 'done')
        .order('due_date', { ascending: true }),
      supabase.from('clients').select('id, name, poc_status').order('name'),
    ])
    setTasks((tasksRes.data ?? []) as TaskWithClient[])
    setUpcomingTasks((upcomingRes.data ?? []) as TaskWithClient[])
    setClients((clientsRes.data ?? []) as ClientSummary[])
    const logs: HabitLog[] = logsRes.data ?? []
    setHabits(
      ((habitsRes.data ?? []) as Habit[])
        .filter(h => h.days_of_week?.[TODAY_DOW])
        .map(h => ({
          ...h,
          completed: logs.some(l => l.habit_id === h.id),
          logId: logs.find(l => l.habit_id === h.id)?.id,
        }))
    )
    setLoading(false)
  }

  async function toggleTask(id: string, current: Task['status']) {
    const next = current === 'done' ? 'todo' : 'done'
    const completedAt = next === 'done' ? new Date().toISOString() : null
    setTasks(prev => prev.map(t => t.id === id ? { ...t, status: next, completed_at: completedAt } : t))
    await supabase.from('tasks').update({ status: next, completed_at: completedAt }).eq('id', id)
  }

  async function toggleHabit(habit: HabitWithStatus) {
    if (habit.completed && habit.logId) {
      setHabits(prev => prev.map(h => h.id === habit.id ? { ...h, completed: false, logId: undefined } : h))
      await supabase.from('habit_logs').delete().eq('id', habit.logId)
    } else {
      const { data } = await supabase.from('habit_logs')
        .insert({ habit_id: habit.id, user_id: user!.id, completed_at: TODAY })
        .select().single()
      if (data) {
        setHabits(prev => prev.map(h => h.id === habit.id ? { ...h, completed: true, logId: data.id } : h))
      }
    }
  }

  async function addTaskQuick(partial: { title: string; category: Task['category']; due_date: string | null }) {
    if (!user) return
    const { data } = await supabase.from('tasks').insert({
      user_id: user.id,
      title: partial.title,
      category: partial.category,
      priority: 'medium',
      status: 'todo',
      due_date: partial.due_date,
      client_id: null,
      original_due_date: partial.due_date,
      rollover_count: 0,
    }).select('*, clients(name, company)').single()
    if (data) setTasks(prev => [...prev, data as TaskWithClient])
  }

  async function rolloverTask(id: string) {
    const task = tasks.find(t => t.id === id)
    if (!task) return
    const newCount = (task.rollover_count ?? 0) + 1
    setTasks(prev => prev.filter(t => t.id !== id))
    setUpcomingTasks(prev =>
      prev.some(t => t.id === id)
        ? prev
        : [...prev, { ...task, due_date: TOMORROW, rollover_count: newCount }]
    )
    await supabase.from('tasks').update({ due_date: TOMORROW, rollover_count: newCount }).eq('id', id)
  }

  // ── Derived stats ──────────────────────────────────────────
  const workTasks   = tasks.filter(t => t.category === 'work')
  const workPending = workTasks.filter(t => t.status !== 'done')
  const workHabits  = habits.filter(h => h.category === 'work')
  const workHabDone = workHabits.filter(h => h.completed)

  const persTasks   = tasks.filter(t => t.category === 'personal')
  const relTasks    = tasks.filter(t => t.category === 'relationship')
  const persPending = persTasks.filter(t => t.status !== 'done')
  const relPending  = relTasks.filter(t => t.status !== 'done')
  const persHabits  = habits.filter(h => h.category === 'personal')
  const persHabDone = persHabits.filter(h => h.completed)

  const workTomorrow = upcomingTasks.filter(t => t.category === 'work')
  const persTomorrow = upcomingTasks.filter(t => t.category === 'personal')

  const habStat = (done: number, total: number) => total === 0 ? '—' : `${done}/${total}`

  // ── Panel definitions ──────────────────────────────────────
  const workPanels = [
    { title: 'Tasks Due', stat: workPending.length,                            accent: 'bg-indigo-50 text-indigo-900' },
    { title: 'Habits',    stat: habStat(workHabDone.length, workHabits.length), accent: 'bg-sky-50 text-sky-900'      },
    { title: 'Clients',   stat: clients.length,                                 accent: 'bg-slate-50 text-slate-700'  },
  ]
  const personalPanels = [
    { title: 'Personal',      stat: persPending.length,                             accent: 'bg-blue-50 text-blue-900'     },
    { title: 'Habits',        stat: habStat(persHabDone.length, persHabits.length), accent: 'bg-violet-50 text-violet-900' },
    { title: 'Relationships', stat: relPending.length,                              accent: 'bg-purple-50 text-purple-900' },
  ]
  const panels = view === 'work' ? workPanels : personalPanels

  const workContent = [
    <TasksDueContent        tasks={workTasks} tomorrow={workTomorrow} onToggle={toggleTask} onRollover={rolloverTask} />,
    <HabitsContent          habits={workHabits}  onToggle={toggleHabit} />,
    <ClientsContent         clients={clients}                           />,
  ]
  const personalContent = [
    <PersonalTasksDueContent tasks={persTasks} tomorrow={persTomorrow} onToggle={toggleTask} onRollover={rolloverTask} />,
    <HabitsContent           habits={persHabits} onToggle={toggleHabit} />,
    <RelationshipsContent    tasks={relTasks}    onToggle={toggleTask}   onRollover={rolloverTask} />,
  ]
  const panelContent = view === 'work' ? workContent : personalContent

  // ── Pane scroll tracking ───────────────────────────────────
  function onPaneScroll() {
    const el = scrollRef.current
    if (!el || !el.clientWidth) return
    setActivePane(Math.round(el.scrollLeft / el.clientWidth))
  }

  function goToPane(i: number) {
    const el = scrollRef.current
    if (!el) return
    el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' })
  }

  function handleViewChange(v: 'work' | 'personal') {
    setView(v)
    setActivePane(0)
    scrollRef.current?.scrollTo({ left: 0 })
  }

  return (
    <div className="flex flex-col min-h-full">

      {/* ── Sticky header ── */}
      <div className="sticky top-0 z-10 bg-slate-50 border-b border-slate-100 px-4 md:px-8 pt-4 pb-3 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 leading-tight">Today</h1>
            <p className="text-xs text-slate-500 mt-0.5">{DAY_LABEL}</p>
          </div>
          <ViewToggle view={view} onChange={handleViewChange} />
        </div>
        <div className="flex gap-2">
          {panels.map(p => (
            <StatChip key={p.title} label={p.title} value={p.stat} accent={p.accent} />
          ))}
        </div>
      </div>

      {/* ── Panel area ── */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-sm text-slate-400">Loading…</p>
        </div>
      ) : (
        <>
          {/* Desktop: 3-column grid */}
          <div className="hidden md:grid md:grid-cols-3 md:gap-5 p-8 flex-1">
            {panels.map((p, i) => (
              <Panel key={p.title} title={p.title} stat={p.stat} accent={p.accent} className="min-h-[60vh]">
                {panelContent[i]}
              </Panel>
            ))}
          </div>

          {/* Mobile: swipeable panes */}
          <div className="md:hidden flex flex-col flex-1">
            <div
              ref={scrollRef}
              onScroll={onPaneScroll}
              className="flex overflow-x-auto snap-x snap-mandatory [&::-webkit-scrollbar]:hidden"
              style={{ scrollbarWidth: 'none' }}
            >
              {panels.map((p, i) => (
                <div key={p.title} className="min-w-full snap-start px-4 pt-4">
                  <Panel title={p.title} stat={p.stat} accent={p.accent} className="min-h-[calc(100svh-15rem)]">
                    {panelContent[i]}
                  </Panel>
                </div>
              ))}
            </div>
            <div className="flex justify-center items-center gap-1.5 py-3 shrink-0">
              {panels.map((p, i) => (
                <button key={p.title} onClick={() => goToPane(i)} aria-label={`Go to ${p.title}`}
                  className={`h-2 rounded-full transition-all duration-200 ${i === activePane ? 'w-5 bg-indigo-600' : 'w-2 bg-slate-300'}`}
                />
              ))}
            </div>
          </div>
        </>
      )}

      {/* Mobile FAB — mobile only, above bottom nav */}
      <button
        onClick={() => setShowQuickAdd(true)}
        className="fixed bottom-20 right-4 md:hidden z-40 w-14 h-14 rounded-full bg-indigo-600 text-white text-2xl shadow-lg flex items-center justify-center active:scale-95 transition-transform"
        aria-label="Add task"
      >
        +
      </button>

      {showQuickAdd && (
        <QuickAddSheet
          defaultView={view}
          onAdd={addTaskQuick}
          onClose={() => setShowQuickAdd(false)}
        />
      )}
    </div>
  )
}
