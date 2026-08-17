import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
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
const DAY_TYPE = [1, 3].includes(TODAY_DOW) ? 'office day' : TODAY_DOW <= 4 ? 'WFH' : 'weekend'

// ── Organic styling helpers ─────────────────────────────────

const AVATAR_PALETTES = [
  { bg: 'bg-organic-accent-200',   text: 'text-organic-accent-800'   },
  { bg: 'bg-organic-accent-2-200', text: 'text-organic-accent-2-800' },
  { bg: 'bg-organic-neutral-200',  text: 'text-organic-neutral-800'  },
]

const ORG_POC: Record<string, string> = {
  'Active POC':  'bg-organic-accent-100 text-organic-accent-800',
  'POV':         'bg-organic-accent-100 text-organic-accent-800',
  'Proposal':    'bg-organic-neutral-100 text-organic-neutral-800',
  'Closed Won':  'bg-organic-accent-2-100 text-organic-accent-2-800',
  'Nurture':     'bg-organic-accent-2-100 text-organic-accent-2-800',
  'Closed Lost': 'bg-organic-neutral-200 text-organic-neutral-700',
  'Discovery':   'border border-organic-accent text-organic-accent',
}

function orgPriorityTag(p: Task['priority']): string {
  if (p === 'high')   return 'bg-organic-accent-100 text-organic-accent-800'
  if (p === 'medium') return 'bg-organic-neutral-100 text-organic-neutral-800'
  return 'border border-organic-accent text-organic-accent'
}

const CARD_STYLE = {
  background: 'var(--color-surface)',
  borderRadius: 'calc(var(--radius-lg) * 1.15)',
  boxShadow: 'var(--shadow-sm)',
  padding: 'var(--space-4)',
}

const SECTION_LABEL_BASE: React.CSSProperties = {
  fontSize: 13,
  letterSpacing: '0.08em',
  textTransform: 'uppercase' as const,
  fontFamily: 'var(--font-heading)',
  fontWeight: 400,
  margin: 0,
}

const ITALIC_CAPTION: React.CSSProperties = {
  fontSize: 12,
  fontStyle: 'italic',
  color: 'color-mix(in srgb, var(--color-text) 55%, transparent)',
  margin: 0,
}

// ── Organic primitives ──────────────────────────────────────

function OrgTag({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center text-[11px] px-2.5 py-0.5 ${className}`}
      style={{ borderRadius: 'calc(var(--radius-md) * 0.75)', letterSpacing: '0.02em' }}
    >
      {children}
    </span>
  )
}

function OrgViewToggle({ view, onChange }: {
  view: 'work' | 'personal'; onChange: (v: 'work' | 'personal') => void
}) {
  const activeCls = 'bg-organic-accent text-organic-bg'
  const idleCls   = 'text-organic-text hover:bg-organic-neutral-200'
  return (
    <div
      className="inline-flex overflow-hidden shrink-0"
      style={{ border: '1px solid var(--color-divider)', borderRadius: 999 }}
    >
      <button
        type="button"
        onClick={() => onChange('work')}
        className={`px-3 py-[7px] text-[13px] transition-colors ${view === 'work' ? activeCls : idleCls}`}
        style={{ borderRight: '1px solid var(--color-divider)' }}
      >Work</button>
      <button
        type="button"
        onClick={() => onChange('personal')}
        className={`px-3 py-[7px] text-[13px] transition-colors ${view === 'personal' ? activeCls : idleCls}`}
      >Personal</button>
    </div>
  )
}

function OrgTomorrowSection({ tasks }: { tasks: TaskWithClient[] }) {
  const [open, setOpen] = useState(false)
  if (tasks.length === 0) return null
  return (
    <div style={{ marginTop: 'var(--space-2)', paddingTop: 'var(--space-2)', borderTop: '1px solid var(--color-divider)' }}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-1 w-full text-left text-organic-neutral-500 hover:text-organic-accent transition-colors"
        style={{ padding: '4px 0', fontSize: 12, fontFamily: 'var(--font-heading)', fontWeight: 400 }}
      >
        <span>Tomorrow ({tasks.length})</span>
        <span className="ml-auto">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div style={{ opacity: 0.6, marginTop: 4 }}>
          {tasks.map(t => (
            <div key={t.id} className="flex items-center gap-2 py-1.5" style={{ fontSize: 13 }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', border: '1px solid var(--color-neutral-400)', flexShrink: 0 }} />
              <span className="flex-1 min-w-0 truncate">{t.title}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function OrgTaskCard({ task, onToggle, onRollover }: {
  task: TaskWithClient; onToggle: () => void; onRollover?: () => void
}) {
  const done = task.status === 'done'

  if (done) {
    return (
      <label
        className="flex items-center gap-2 cursor-pointer"
        style={{ opacity: 0.55, padding: '4px var(--space-2)', fontSize: 13, textDecoration: 'line-through' }}
      >
        <input type="checkbox" checked onChange={onToggle} style={{ accentColor: 'var(--color-accent)', flexShrink: 0 }} />
        <span className="truncate">{task.title}</span>
      </label>
    )
  }

  return (
    <div
      style={{
        background: 'var(--color-bg)',
        borderRadius: 'calc(var(--radius-lg) * 1.15)',
        boxShadow: 'var(--shadow-sm)',
        padding: 'var(--space-3)',
        marginBottom: 'var(--space-2)',
        gap: 'var(--space-1)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-3)' }}>
        <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer', flex: 1, minWidth: 0 }}>
          <input
            type="checkbox"
            checked={false}
            onChange={onToggle}
            style={{ marginTop: 3, accentColor: 'var(--color-accent)', flexShrink: 0 }}
          />
          <span style={{ minWidth: 0, flex: 1 }}>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.35, wordBreak: 'break-word' }}>{task.title}</p>
            {task.clients && (
              <p style={{ margin: '3px 0 0', fontSize: 11, color: 'color-mix(in srgb, var(--color-text) 50%, transparent)' }}>
                {task.clients.name}
              </p>
            )}
          </span>
        </label>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <OrgTag className={orgPriorityTag(task.priority)}>{task.priority}</OrgTag>
          {onRollover && (
            <button
              type="button"
              onClick={e => { e.preventDefault(); e.stopPropagation(); onRollover() }}
              className="text-organic-accent hover:bg-organic-accent-100 transition-colors"
              style={{ fontSize: 12, paddingInline: 'var(--space-1)', borderRadius: 999, fontFamily: 'var(--font-heading)', fontWeight: 400 }}
            >
              → Tomorrow
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function OrgHabitChip({ habit, view, onToggle }: {
  habit: HabitWithStatus; view: 'work' | 'personal'; onToggle: () => void
}) {
  const doneCls = view === 'work'
    ? 'bg-organic-accent-100 text-organic-accent-800'
    : 'bg-organic-accent-2-100 text-organic-accent-2-800'
  const idleCls = 'border border-organic-accent text-organic-accent hover:bg-organic-accent-100'
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`flex items-center gap-1.5 text-left w-full transition-colors ${habit.completed ? doneCls : idleCls}`}
      style={{ borderRadius: 999, padding: '5px 10px', fontSize: 11, letterSpacing: '0.02em' }}
    >
      {habit.icon && <span style={{ fontSize: 12, lineHeight: 1, flexShrink: 0 }}>{habit.icon}</span>}
      <span className="flex-1 min-w-0 truncate">{habit.name}</span>
      {habit.completed && <span style={{ flexShrink: 0, fontSize: 10 }}>✓</span>}
    </button>
  )
}

function OrgClientRow({ client, idx }: { client: ClientSummary; idx: number }) {
  const pal = AVATAR_PALETTES[idx % AVATAR_PALETTES.length]
  const statusCls = ORG_POC[client.poc_status] ?? 'bg-organic-neutral-100 text-organic-neutral-800'
  return (
    <div className="flex items-center gap-3 py-2">
      <div
        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 font-semibold ${pal.bg} ${pal.text}`}
        style={{ fontSize: 11 }}
      >
        {client.name[0].toUpperCase()}
      </div>
      <span className="flex-1 min-w-0 text-sm truncate">{client.name}</span>
      <OrgTag className={statusCls}>{client.poc_status}</OrgTag>
    </div>
  )
}

// ── Section panes ───────────────────────────────────────────

function OrgTasksPane({ tasks, tomorrow, onToggle, onRollover, view, onAddTask, noMaxHeight }: {
  tasks: TaskWithClient[]
  tomorrow: TaskWithClient[]
  onToggle: (id: string, status: Task['status']) => void
  onRollover: (id: string) => void
  view: 'work' | 'personal'
  onAddTask?: () => void
  noMaxHeight?: boolean
}) {
  const pending = tasks.filter(t => t.status !== 'done')
  const done    = tasks.filter(t => t.status === 'done')
  return (
    <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
      <div className="flex items-center justify-between">
        <h6 style={{ ...SECTION_LABEL_BASE, color: 'var(--color-accent-700)' }}>
          Tasks due · {pending.length}
        </h6>
        {onAddTask && (
          <button
            type="button"
            onClick={onAddTask}
            className="text-xs text-organic-accent hover:bg-organic-accent-100 transition-colors"
            style={{ borderRadius: 999, padding: '2px 8px', fontFamily: 'var(--font-heading)', fontWeight: 400 }}
          >
            + Add
          </button>
        )}
      </div>

      {view === 'personal' && (
        <p style={ITALIC_CAPTION}>Keeping commitments to yourself.</p>
      )}

      <div style={{ maxHeight: noMaxHeight ? undefined : 340, overflowY: noMaxHeight ? 'visible' : 'auto', paddingRight: 2 }}>
        {pending.length === 0 && done.length === 0 ? (
          <p style={{ fontSize: 14, fontStyle: 'italic', color: 'var(--color-neutral-500)', textAlign: 'center', padding: '20px 0', margin: 0 }}>
            Nothing due today
          </p>
        ) : (
          <>
            {pending.map(t => (
              <OrgTaskCard key={t.id} task={t} onToggle={() => onToggle(t.id, t.status)} onRollover={() => onRollover(t.id)} />
            ))}
            {done.length > 0 && (
              <div style={{ marginTop: 'var(--space-2)', paddingTop: 'var(--space-2)', borderTop: '1px solid var(--color-divider)' }}>
                {done.map(t => <OrgTaskCard key={t.id} task={t} onToggle={() => onToggle(t.id, t.status)} />)}
              </div>
            )}
          </>
        )}
      </div>

      <OrgTomorrowSection tasks={tomorrow} />
    </div>
  )
}

function OrgHabitsPane({ habits, view, onToggle, noMaxHeight }: {
  habits: HabitWithStatus[]
  view: 'work' | 'personal'
  onToggle: (h: HabitWithStatus) => void
  noMaxHeight?: boolean
}) {
  const doneCount = habits.filter(h => h.completed).length
  return (
    <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
      <h6 style={{ ...SECTION_LABEL_BASE, color: 'var(--color-accent-2-700)' }}>
        Habits · {doneCount}/{habits.length}
      </h6>

      {view === 'personal' && (
        <p style={ITALIC_CAPTION}>Small choices, compounding.</p>
      )}

      {habits.length === 0 ? (
        <p style={{ fontSize: 14, fontStyle: 'italic', color: 'var(--color-neutral-500)', textAlign: 'center', padding: '20px 0', margin: 0 }}>
          No habits today
        </p>
      ) : (
        <div
          className="grid grid-cols-2 gap-1.5"
          style={{ maxHeight: noMaxHeight ? undefined : 210, overflowY: noMaxHeight ? 'visible' : 'auto' }}
        >
          {habits.map(h => (
            <OrgHabitChip key={h.id} habit={h} view={view} onToggle={() => onToggle(h)} />
          ))}
        </div>
      )}
    </div>
  )
}

function OrgClientsPane({ clients }: { clients: ClientSummary[] }) {
  return (
    <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
      <h6 style={{ ...SECTION_LABEL_BASE, color: 'var(--color-neutral-700)' }}>
        Clients · {clients.length}
      </h6>
      {clients.length === 0 ? (
        <p style={{ fontSize: 14, fontStyle: 'italic', color: 'var(--color-neutral-500)', textAlign: 'center', padding: '20px 0', margin: 0 }}>
          No clients yet
        </p>
      ) : (
        <div>
          {clients.map((c, i) => <OrgClientRow key={c.id} client={c} idx={i} />)}
        </div>
      )}
    </div>
  )
}

function OrgRelPane({ tasks, onToggle, onRollover }: {
  tasks: TaskWithClient[]
  onToggle: (id: string, status: Task['status']) => void
  onRollover: (id: string) => void
}) {
  const pending = tasks.filter(t => t.status !== 'done')
  const done    = tasks.filter(t => t.status === 'done')
  return (
    <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
      <h6 style={{ ...SECTION_LABEL_BASE, color: 'var(--color-neutral-700)' }}>
        Relationships · {pending.length}
      </h6>
      <p style={ITALIC_CAPTION}>People matter more than tasks.</p>
      {pending.length === 0 && done.length === 0 ? (
        <p style={{ fontSize: 14, fontStyle: 'italic', color: 'var(--color-neutral-500)', textAlign: 'center', padding: '20px 0', margin: 0 }}>
          No relationship tasks today
        </p>
      ) : (
        <>
          {pending.map(t => (
            <OrgTaskCard key={t.id} task={t} onToggle={() => onToggle(t.id, t.status)} onRollover={() => onRollover(t.id)} />
          ))}
          {done.length > 0 && (
            <div style={{ marginTop: 'var(--space-2)', paddingTop: 'var(--space-2)', borderTop: '1px solid var(--color-divider)' }}>
              {done.map(t => <OrgTaskCard key={t.id} task={t} onToggle={() => onToggle(t.id, t.status)} />)}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ── Shared components (stable API — used by other screens) ──

export function ProgressBar({ done, total, color }: { done: number; total: number; color: string }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100)
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-organic-neutral-200 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-300 ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs tabular-nums text-organic-neutral-500 shrink-0">{done}/{total}</span>
    </div>
  )
}

export function TaskCard({ task, onToggle, showBucket, onRollover }: {
  task: TaskWithClient; onToggle: () => void; showBucket?: boolean; onRollover?: () => void
}) {
  const done    = task.status === 'done'
  const rolledN = task.rollover_count ?? 0
  return (
    <label className="flex items-start gap-3 py-2.5 px-3 rounded-lg hover:bg-organic-neutral-100 cursor-pointer group">
      <input type="checkbox" checked={done} onChange={onToggle}
        className="mt-0.5 h-4 w-4 rounded shrink-0" style={{ accentColor: 'var(--color-accent)' }} />
      <div className="flex-1 min-w-0">
        <p className={`text-sm leading-snug ${done ? 'line-through text-organic-neutral-500' : ''}`}>{task.title}</p>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          {task.clients && <span className="text-xs text-organic-neutral-500">{task.clients.name}</span>}
          {task.due_date && task.due_date < TODAY && (
            <span className="text-xs font-medium text-organic-accent-700">Overdue · {task.due_date}</span>
          )}
          <OrgTag className={orgPriorityTag(task.priority)}>{task.priority}</OrgTag>
          {showBucket && <OrgTag className="bg-organic-accent-2-100 text-organic-accent-2-800">{task.category}</OrgTag>}
          {rolledN >= 3 && <OrgTag className="bg-organic-neutral-100 text-organic-neutral-600">rolled ×{rolledN}</OrgTag>}
        </div>
      </div>
      {onRollover && !done && (
        <button
          type="button"
          onClick={e => { e.preventDefault(); onRollover() }}
          className="shrink-0 self-center text-xs text-organic-neutral-400 hover:text-organic-accent px-1.5 py-0.5 rounded transition-colors md:opacity-0 md:group-hover:opacity-100 focus:opacity-100"
        >→</button>
      )}
    </label>
  )
}

export function HabitChip({ habit, onToggle }: { habit: HabitWithStatus; onToggle: () => void }) {
  return (
    <button onClick={onToggle}
      className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium transition-all text-left ${
        habit.completed
          ? 'bg-organic-accent-100 text-organic-accent-800 line-through'
          : 'bg-organic-surface text-organic-text hover:bg-organic-neutral-200'
      }`}
      style={{ borderRadius: 999, border: '1px solid var(--color-divider)' }}
    >
      {habit.icon && <span className="text-base leading-none shrink-0">{habit.icon}</span>}
      <span className="flex-1 min-w-0 truncate">{habit.name}</span>
      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: habit.color ?? 'var(--color-accent)' }} />
    </button>
  )
}

export function Panel({ title, stat, accent, className, children }: {
  title: string; stat: string | number; accent: string; className?: string; children?: ReactNode
}) {
  return (
    <div className={`flex flex-col overflow-hidden ${className ?? ''}`}
      style={{ background: 'var(--color-surface)', borderRadius: 'calc(var(--radius-lg) * 1.15)', boxShadow: 'var(--shadow-sm)' }}>
      <div className={`px-4 py-3 flex items-center justify-between shrink-0 ${accent}`}
        style={{ borderBottom: '1px solid var(--color-divider)' }}>
        <h2 className="font-semibold text-sm" style={{ fontFamily: 'var(--font-body)' }}>{title}</h2>
        <span className="text-lg font-bold leading-none">{stat}</span>
      </div>
      <div className="flex-1 overflow-y-auto">
        {children ?? (
          <div className="h-full flex items-center justify-center p-8">
            <p className="text-sm text-organic-neutral-400 italic">—</p>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Quick-add sheet ─────────────────────────────────────────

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

  const inputStyle: React.CSSProperties = {
    padding: '8px 14px', borderRadius: 999, fontSize: 14,
    border: '1px solid var(--color-divider)', background: 'var(--color-surface)',
    color: 'var(--color-text)', caretColor: 'var(--color-accent)', width: '100%',
  }
  const segActiveCls = 'bg-organic-accent text-organic-bg'
  const segIdleCls   = 'text-organic-text hover:bg-organic-neutral-200'

  return (
    <>
      <div
        className="fixed inset-0 z-[55]"
        style={{ background: 'rgba(0,0,0,0.35)' }}
        onClick={onClose}
      />
      <div
        className="fixed bottom-0 inset-x-0 z-[60] flex flex-col"
        style={{ background: 'var(--color-bg)', borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0', boxShadow: 'var(--shadow-lg)', maxHeight: '85dvh' }}
      >
        <div style={{ width: 40, height: 4, borderRadius: 999, background: 'var(--color-neutral-300)', margin: '12px auto 0', flexShrink: 0 }} />

        <div className="flex items-center justify-between shrink-0" style={{ padding: '12px 16px 8px' }}>
          <h3 style={{ fontFamily: 'var(--font-heading)', fontWeight: 400, fontSize: 18, margin: 0 }}>Quick Add</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center justify-center text-organic-neutral-500 hover:text-organic-text transition-colors"
            style={{ width: 32, height: 32, borderRadius: '50%' }}
          >✕</button>
        </div>

        <form
          onSubmit={submit}
          className="flex-1 min-h-0 overflow-y-auto"
          style={{ padding: '0 16px 32px', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
        >
          <input
            autoFocus
            placeholder="Task title…"
            value={title}
            onChange={e => setTitle(e.target.value)}
            className="focus:outline-none"
            style={{ ...inputStyle, outline: 'none' }}
          />

          <div className="flex overflow-hidden" style={{ border: '1px solid var(--color-divider)', borderRadius: 999 }}>
            <button type="button" onClick={() => switchTab('work')}
              className={`flex-1 py-[7px] text-[13px] transition-colors ${tabView === 'work' ? segActiveCls : segIdleCls}`}
              style={{ borderRight: '1px solid var(--color-divider)' }}
            >Work</button>
            <button type="button" onClick={() => switchTab('personal')}
              className={`flex-1 py-[7px] text-[13px] transition-colors ${tabView === 'personal' ? segActiveCls : segIdleCls}`}
            >Personal</button>
          </div>

          {tabView === 'personal' && (
            <div className="grid grid-cols-2 gap-2">
              {(['personal', 'relationship'] as const).map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`py-2 text-sm capitalize transition-colors ${
                    category === cat ? segActiveCls : segIdleCls
                  }`}
                  style={{ borderRadius: 999, border: '1px solid var(--color-divider)' }}
                >{cat}</button>
              ))}
            </div>
          )}

          <input
            type="date"
            value={dueDate}
            onChange={e => setDueDate(e.target.value)}
            className="focus:outline-none"
            style={inputStyle}
          />

          <button
            type="submit"
            disabled={!title.trim() || saving}
            className="w-full text-sm transition-colors disabled:cursor-not-allowed"
            style={{
              padding: 12, borderRadius: 999, marginTop: 4,
              fontFamily: 'var(--font-heading)', fontWeight: 400, fontSize: 14,
              background: !title.trim() || saving ? 'var(--color-neutral-200)' : 'var(--color-accent)',
              color: !title.trim() || saving ? 'var(--color-neutral-600)' : 'var(--color-bg)',
            }}
          >
            {saving ? 'Adding…' : 'Add Task'}
          </button>
        </form>
      </div>
    </>
  )
}

// ── Today page ──────────────────────────────────────────────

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

  // ── Derived ────────────────────────────────────────────────
  const workTasks   = tasks.filter(t => t.category === 'work')
  const workPending = workTasks.filter(t => t.status !== 'done')
  const workHabits  = habits.filter(h => h.category === 'work')
  const workHabDone = workHabits.filter(h => h.completed)

  const persTasks  = tasks.filter(t => t.category === 'personal')
  const relTasks   = tasks.filter(t => t.category === 'relationship')
  const persPending = persTasks.filter(t => t.status !== 'done')
  const relPending  = relTasks.filter(t => t.status !== 'done')
  const persHabits  = habits.filter(h => h.category === 'personal')
  const persHabDone = persHabits.filter(h => h.completed)

  const workTomorrow = upcomingTasks.filter(t => t.category === 'work')
  const persTomorrow = upcomingTasks.filter(t => t.category === 'personal')

  const statLine = loading
    ? DAY_LABEL
    : view === 'work'
      ? `${DAY_LABEL} · ${DAY_TYPE} · ${workPending.length} task${workPending.length !== 1 ? 's' : ''} · ${workHabDone.length}/${workHabits.length} habits`
      : `${DAY_LABEL} · ${persPending.length} personal · ${relPending.length} relationship · ${persHabDone.length}/${persHabits.length} habits`

  // ── Scroll tracking ────────────────────────────────────────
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

  // ── Render ─────────────────────────────────────────────────
  return (
    <div className="flex flex-col min-h-full">

      {/* ══ DESKTOP ══════════════════════════════════════════ */}
      <div className="hidden md:block">

        {/* Header band */}
        <div style={{ position: 'relative', padding: 'var(--space-8) var(--space-6) var(--space-4)', overflow: 'hidden' }}>
          {/* Decorative circle */}
          <div style={{ position: 'absolute', right: -40, top: -60, width: 200, height: 200, borderRadius: '50%', background: 'var(--color-accent-2-100)', opacity: 0.7, pointerEvents: 'none' }} />
          <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 'var(--space-4)' }}>
            <div>
              <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 400, fontSize: 38, lineHeight: 1.1, letterSpacing: '-0.015em', margin: '0 0 var(--space-1)' }}>
                Nothing to hold in your head today
              </h1>
              <p style={{ fontSize: 13, margin: 0, color: 'color-mix(in srgb, var(--color-text) 55%, transparent)' }}>
                {statLine}
              </p>
            </div>
            <OrgViewToggle view={view} onChange={handleViewChange} />
          </div>
        </div>

        {/* Content grid */}
        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--space-8)' }}>
            <p style={{ fontSize: 14, color: 'var(--color-neutral-500)', fontStyle: 'italic' }}>Loading…</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1.7fr 1fr', gap: 'var(--space-6)', padding: '0 var(--space-6) var(--space-8)' }}>
            {/* Left — Tasks */}
            <div style={CARD_STYLE}>
              <OrgTasksPane
                tasks={view === 'work' ? workTasks : persTasks}
                tomorrow={view === 'work' ? workTomorrow : persTomorrow}
                onToggle={toggleTask} onRollover={rolloverTask}
                view={view} onAddTask={() => setShowQuickAdd(true)}
              />
            </div>

            {/* Right — Habits + Clients/Relationships */}
            <div className="flex flex-col" style={{ gap: 'var(--space-4)' }}>
              <div style={CARD_STYLE}>
                <OrgHabitsPane
                  habits={view === 'work' ? workHabits : persHabits}
                  view={view} onToggle={toggleHabit}
                />
              </div>
              <div style={CARD_STYLE}>
                {view === 'work'
                  ? <OrgClientsPane clients={clients} />
                  : <OrgRelPane tasks={relTasks} onToggle={toggleTask} onRollover={rolloverTask} />
                }
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ══ MOBILE ═══════════════════════════════════════════ */}
      <div className="md:hidden flex flex-col flex-1">

        {/* Header */}
        <div style={{ position: 'relative', padding: '20px 20px 12px', overflow: 'hidden', flexShrink: 0 }}>
          <div style={{ position: 'absolute', right: -30, top: -40, width: 120, height: 120, borderRadius: '50%', background: 'var(--color-accent-2-100)', opacity: 0.8, pointerEvents: 'none' }} />
          <div style={{ position: 'relative' }}>
            <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 400, fontSize: 24, lineHeight: 1.15, letterSpacing: '-0.01em', margin: '0 0 4px' }}>
              Nothing to hold in your head today
            </h1>
            <p style={{ fontSize: 11, margin: '0 0 12px', color: 'color-mix(in srgb, var(--color-text) 55%, transparent)' }}>
              {statLine}
            </p>
            <OrgViewToggle view={view} onChange={handleViewChange} />
          </div>
        </div>

        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <p style={{ fontSize: 14, color: 'var(--color-neutral-500)', fontStyle: 'italic' }}>Loading…</p>
          </div>
        ) : (
          <>
            {/* 3-pane carousel */}
            <div
              ref={scrollRef}
              onScroll={onPaneScroll}
              className="flex overflow-x-auto snap-x snap-mandatory flex-1"
              style={{ scrollbarWidth: 'none' }}
            >
              {([
                <OrgTasksPane
                  tasks={view === 'work' ? workTasks : persTasks}
                  tomorrow={view === 'work' ? workTomorrow : persTomorrow}
                  onToggle={toggleTask} onRollover={rolloverTask}
                  view={view} onAddTask={() => setShowQuickAdd(true)} noMaxHeight
                />,
                <OrgHabitsPane
                  habits={view === 'work' ? workHabits : persHabits}
                  view={view} onToggle={toggleHabit} noMaxHeight
                />,
                view === 'work'
                  ? <OrgClientsPane clients={clients} />
                  : <OrgRelPane tasks={relTasks} onToggle={toggleTask} onRollover={rolloverTask} />,
              ] as ReactNode[]).map((pane, i) => (
                <div key={i} className="w-full snap-start" style={{ padding: '12px 16px 16px', flexShrink: 0, overflow: 'hidden' }}>
                  <div style={{ ...CARD_STYLE, minHeight: 'calc(100dvh - 260px)' }}>
                    {pane}
                  </div>
                </div>
              ))}
            </div>

            {/* Dot indicators */}
            <div className="flex justify-center items-center gap-1.5 py-3 shrink-0">
              {[0, 1, 2].map(i => (
                <button
                  key={i}
                  type="button"
                  onClick={() => goToPane(i)}
                  aria-label={`Go to pane ${i + 1}`}
                  style={{
                    height: 8, borderRadius: 999, border: 'none', padding: 0, cursor: 'pointer',
                    width: i === activePane ? 20 : 8,
                    background: i === activePane ? 'var(--color-accent)' : 'var(--color-neutral-400)',
                    transition: 'all 0.2s',
                  }}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Quick-add sheet */}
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
