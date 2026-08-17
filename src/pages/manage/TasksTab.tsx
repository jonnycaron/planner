import { useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import type { Task, Client } from '../../types/database'

// ── Types ──────────────────────────────────────────────────────────
type SubtaskRow = {
  id: string
  title: string
  is_completed: boolean
  completed_at: string | null
  order_index: number
}

type TaskRow = Task & {
  clients: Pick<Client, 'id' | 'name'> | null
  task_subtasks: SubtaskRow[]
}

// ── Constants ──────────────────────────────────────────────────────
const PRIORITIES = ['low', 'medium', 'high'] as const

const P_STYLE: Record<Task['priority'], { background: string; color: string; border?: string }> = {
  high:   { background: 'var(--color-accent-100)',  color: 'var(--color-accent-800)'  },
  medium: { background: 'var(--color-neutral-100)', color: 'var(--color-neutral-700)' },
  low:    { background: 'transparent',              color: 'var(--color-neutral-500)', border: '1px solid var(--color-divider)' },
}

const INPUT_STYLE: React.CSSProperties = {
  fontSize: 13,
  padding: '7px 12px',
  borderRadius: 999,
  border: '1px solid var(--color-divider)',
  background: 'var(--color-bg)',
  color: 'var(--color-text)',
  outline: 'none',
}

const CARD_OUTER: React.CSSProperties = {
  background: 'var(--color-surface)',
  borderRadius: 'calc(var(--radius-lg) * 1.15)',
  boxShadow: 'var(--shadow-sm)',
  overflow: 'hidden',
}

// ── Priority badge ─────────────────────────────────────────────────
function PriBadge({ p }: { p: Task['priority'] }) {
  const s = P_STYLE[p]
  return (
    <span style={{
      fontSize: 11,
      padding: '2px 6px',
      borderRadius: 999,
      fontWeight: 500,
      letterSpacing: '0.02em',
      flexShrink: 0,
      ...s,
    }}>
      {p[0].toUpperCase()}
    </span>
  )
}

// ── Flat task row ──────────────────────────────────────────────────
function FlatTaskRow({ task, onToggle, onDelete }: {
  task: TaskRow
  onToggle: () => void
  onDelete: () => void
}) {
  const done = task.status === 'done'
  return (
    <div
      className="group hover:bg-organic-neutral-100 transition-colors"
      style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px var(--space-2)', borderRadius: 'var(--radius-sm)' }}
    >
      <input
        type="checkbox"
        checked={done}
        onChange={onToggle}
        style={{ accentColor: 'var(--color-accent)', flexShrink: 0 }}
      />
      <span style={{
        flex: 1,
        fontSize: 13,
        textDecoration: done ? 'line-through' : 'none',
        color: done ? 'var(--color-neutral-500)' : 'var(--color-text)',
      }}>
        {task.title}
      </span>
      {task.due_date && (
        <span style={{ fontSize: 11, color: 'var(--color-neutral-500)', flexShrink: 0 }}>{task.due_date}</span>
      )}
      <PriBadge p={task.priority} />
      <button
        onClick={onDelete}
        className="opacity-0 group-hover:opacity-100 transition-opacity"
        style={{ fontSize: 11, color: 'var(--color-neutral-400)', background: 'none', border: 'none', cursor: 'pointer' }}
        onMouseEnter={e => (e.currentTarget.style.color = '#ef4444')}
        onMouseLeave={e => (e.currentTarget.style.color = 'var(--color-neutral-400)')}
      >
        ✕
      </button>
    </div>
  )
}

// ── Add task form ──────────────────────────────────────────────────
function AddTaskForm({ clients, defaultClientId, defaultCategory, onAdd, onCancel }: {
  clients: Client[]
  defaultClientId?: string
  defaultCategory: Task['category']
  onAdd: (t: Partial<Task>) => void
  onCancel: () => void
}) {
  const [title, setTitle]       = useState('')
  const [due, setDue]           = useState('')
  const [priority, setPriority] = useState<Task['priority']>('medium')
  const [clientId, setClientId] = useState(defaultClientId ?? '')

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    onAdd({ title: title.trim(), due_date: due || null, priority, client_id: clientId || null, category: defaultCategory, status: 'todo' })
  }

  return (
    <form
      onSubmit={submit}
      style={{
        display: 'flex',
        gap: 'var(--space-2)',
        alignItems: 'center',
        padding: 'var(--space-2)',
        background: 'var(--color-bg)',
        borderRadius: 'var(--radius-md)',
        marginTop: 4,
        flexWrap: 'wrap',
      }}
    >
      <input
        autoFocus
        placeholder="Task title"
        value={title}
        onChange={e => setTitle(e.target.value)}
        style={{ ...INPUT_STYLE, flex: 1, minWidth: 120 }}
      />
      <input
        type="date"
        value={due}
        onChange={e => setDue(e.target.value)}
        style={INPUT_STYLE}
      />
      <select
        value={priority}
        onChange={e => setPriority(e.target.value as Task['priority'])}
        style={INPUT_STYLE}
      >
        {PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
      </select>
      {defaultCategory === 'work' && (
        <select
          value={clientId}
          onChange={e => setClientId(e.target.value)}
          style={INPUT_STYLE}
        >
          <option value="">No client</option>
          {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      )}
      <button
        type="button"
        onClick={onCancel}
        style={{ fontSize: 13, color: 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: 'pointer' }}
      >
        ✕
      </button>
      <button
        type="submit"
        style={{ fontSize: 13, fontWeight: 600, padding: '7px 16px', borderRadius: 999, background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap' }}
      >
        Add
      </button>
    </form>
  )
}

// ── ClientGroup (Work tasks grouped by client) ─────────────────────
function ClientGroup({ clientName, tasks, clients, onToggle, onDelete, onAdd }: {
  clientName: string
  tasks: TaskRow[]
  clients: Client[]
  onToggle: (task: TaskRow) => void
  onDelete: (id: string) => void
  onAdd: (t: Partial<Task>) => void
}) {
  const [open, setOpen]     = useState(true)
  const [adding, setAdding] = useState(false)
  const clientId = tasks[0]?.client_id ?? undefined

  return (
    <div style={{
      background: 'var(--color-bg)',
      borderRadius: 'var(--radius-md)',
      boxShadow: 'var(--shadow-sm)',
      overflow: 'hidden',
      marginBottom: 'var(--space-2)',
    }}>
      <button
        onClick={() => setOpen(o => !o)}
        className="hover:bg-organic-neutral-100 transition-colors"
        style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--space-3) var(--space-4)', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}
      >
        <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-text)' }}>{clientName}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 11, color: 'var(--color-neutral-500)' }}>{tasks.length} task{tasks.length !== 1 ? 's' : ''}</span>
          <span style={{ fontSize: 11, color: 'var(--color-neutral-400)' }}>{open ? '▲' : '▼'}</span>
        </div>
      </button>

      {open && (
        <div style={{ borderTop: '1px solid var(--color-divider)', padding: 'var(--space-1) var(--space-2)' }}>
          {tasks.map(t => (
            <FlatTaskRow key={t.id} task={t} onToggle={() => onToggle(t)} onDelete={() => onDelete(t.id)} />
          ))}
          {adding
            ? <AddTaskForm clients={clients} defaultClientId={clientId} defaultCategory="work"
                onAdd={f => { onAdd(f); setAdding(false) }} onCancel={() => setAdding(false)} />
            : <button
                onClick={() => setAdding(true)}
                style={{ fontSize: 12, color: 'var(--color-accent)', background: 'none', border: 'none', cursor: 'pointer', padding: 'var(--space-2)' }}
              >
                + Add task
              </button>
          }
        </div>
      )}
    </div>
  )
}

// ── FlatSection (Work unassigned + Relationship) ───────────────────
function FlatSection({ title, tasks, category, clients, onToggle, onDelete, onAdd }: {
  title: string
  tasks: TaskRow[]
  category: Task['category']
  clients: Client[]
  onToggle: (task: TaskRow) => void
  onDelete: (id: string) => void
  onAdd: (t: Partial<Task>) => void
}) {
  const [adding, setAdding] = useState(false)

  return (
    <div style={CARD_OUTER}>
      <div style={{
        padding: 'var(--space-3) var(--space-4)',
        borderBottom: '1px solid var(--color-divider)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <h3 style={{ margin: 0, fontSize: 13, fontFamily: 'var(--font-heading)', letterSpacing: '-0.01em', color: 'var(--color-text)' }}>{title}</h3>
        <button
          onClick={() => setAdding(true)}
          style={{ fontSize: 12, color: 'var(--color-accent)', background: 'none', border: 'none', cursor: 'pointer' }}
        >
          + Add task
        </button>
      </div>
      <div style={{ padding: 'var(--space-2)' }}>
        {tasks.length === 0 && !adding && (
          <p style={{ padding: 'var(--space-2)', fontSize: 13, color: 'var(--color-neutral-500)', fontStyle: 'italic', margin: 0 }}>
            No {title.toLowerCase()} tasks
          </p>
        )}
        {tasks.map(t => (
          <FlatTaskRow key={t.id} task={t} onToggle={() => onToggle(t)} onDelete={() => onDelete(t.id)} />
        ))}
        {adding && (
          <AddTaskForm clients={clients} defaultCategory={category}
            onAdd={f => { onAdd(f); setAdding(false) }} onCancel={() => setAdding(false)} />
        )}
      </div>
    </div>
  )
}

// ── Personal task card with optional subtasks ──────────────────────
//
// Parent completion is fully derived from subtasks:
// - Parent checkbox is read-only (disabled) when subtasks exist.
// - Checking the last subtask auto-completes the parent.
// - Unchecking any subtask auto-uncompletes the parent.
// - Flat tasks (no subtasks) use the checkbox normally.
function PersonalTaskCard({ task, onToggle, onDelete, onAddSubtask, onToggleSubtask, onDeleteSubtask }: {
  task: TaskRow
  onToggle: () => void
  onDelete: () => void
  onAddSubtask: (title: string) => void
  onToggleSubtask: (subtaskId: string, done: boolean) => void
  onDeleteSubtask: (subtaskId: string) => void
}) {
  const [expanded, setExpanded]     = useState(true)
  const [addingStep, setAddingStep] = useState(false)
  const [stepInput, setStepInput]   = useState('')
  const stepRef = useRef<HTMLInputElement>(null)

  const subtasks    = [...task.task_subtasks].sort((a, b) => a.order_index - b.order_index)
  const hasSubs     = subtasks.length > 0
  const doneSubs    = subtasks.filter(s => s.is_completed).length
  const allSubsDone = hasSubs && doneSubs === subtasks.length
  const done        = task.status === 'done' || allSubsDone

  function openAddStep() {
    setExpanded(true)
    setAddingStep(true)
    setTimeout(() => stepRef.current?.focus(), 0)
  }

  function submitStep(e: FormEvent) {
    e.preventDefault()
    if (!stepInput.trim()) return
    onAddSubtask(stepInput.trim())
    setStepInput('')
    stepRef.current?.focus()
  }

  return (
    <div style={{
      background: done ? 'transparent' : 'var(--color-bg)',
      borderRadius: 'var(--radius-md)',
      boxShadow: done ? 'none' : 'var(--shadow-sm)',
      border: done ? '1px solid var(--color-divider)' : 'none',
      overflow: 'hidden',
      opacity: done ? 0.65 : 1,
      transition: 'opacity 0.2s',
      marginBottom: 'var(--space-2)',
    }}>

      {/* Parent row */}
      <div className="group" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 'var(--space-2) var(--space-3)' }}>
        <input
          type="checkbox"
          checked={done}
          onChange={hasSubs ? undefined : onToggle}
          disabled={hasSubs}
          title={hasSubs ? 'Complete all steps to finish this task' : undefined}
          style={{ accentColor: 'var(--color-accent)', flexShrink: 0, cursor: hasSubs ? 'default' : 'pointer', opacity: hasSubs ? 0.6 : 1 }}
        />

        <button
          type="button"
          onClick={hasSubs ? () => setExpanded(e => !e) : undefined}
          style={{
            flex: 1,
            textAlign: 'left',
            background: 'none',
            border: 'none',
            cursor: hasSubs ? 'pointer' : 'default',
            minWidth: 0,
            fontSize: 13,
            fontWeight: done ? 400 : 500,
            color: done ? 'var(--color-neutral-500)' : 'var(--color-text)',
            textDecoration: done ? 'line-through' : 'none',
            padding: 0,
          }}
        >
          {task.title}
        </button>

        {hasSubs && (
          <span style={{
            fontSize: 11,
            padding: '2px 7px',
            borderRadius: 999,
            fontWeight: 600,
            flexShrink: 0,
            background: allSubsDone ? 'var(--color-accent-2-100)' : 'var(--color-neutral-100)',
            color: allSubsDone ? 'var(--color-accent-2-700)' : 'var(--color-neutral-600)',
          }}>
            {doneSubs}/{subtasks.length}
          </span>
        )}

        {task.due_date && (
          <span
            className="hidden sm:inline"
            style={{ fontSize: 11, color: 'var(--color-neutral-500)', flexShrink: 0 }}
          >
            {task.due_date}
          </span>
        )}

        <PriBadge p={task.priority} />

        <button
          type="button"
          onClick={openAddStep}
          title="Add step"
          className="sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
          style={{ fontSize: 16, color: 'var(--color-neutral-400)', background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0 }}
          onMouseEnter={e => (e.currentTarget.style.color = 'var(--color-accent)')}
          onMouseLeave={e => (e.currentTarget.style.color = 'var(--color-neutral-400)')}
        >
          ⊕
        </button>

        {hasSubs && (
          <button
            type="button"
            onClick={() => setExpanded(e => !e)}
            style={{ fontSize: 10, color: 'var(--color-neutral-400)', background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0 }}
            aria-label={expanded ? 'Collapse' : 'Expand'}
          >
            {expanded ? '▲' : '▼'}
          </button>
        )}

        <button
          type="button"
          onClick={onDelete}
          className="sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
          style={{ fontSize: 11, color: 'var(--color-neutral-400)', background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0 }}
          onMouseEnter={e => (e.currentTarget.style.color = '#ef4444')}
          onMouseLeave={e => (e.currentTarget.style.color = 'var(--color-neutral-400)')}
        >
          ✕
        </button>
      </div>

      {/* Subtask list */}
      {(hasSubs || addingStep) && expanded && (
        <div style={{
          borderTop: '1px solid var(--color-divider)',
          background: 'var(--color-surface)',
          padding: 'var(--space-2) var(--space-3)',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
        }}>
          {subtasks.map(s => (
            <div key={s.id} className="group/sub" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
              <span style={{ color: 'var(--color-neutral-300)', fontSize: 11, flexShrink: 0, userSelect: 'none' }}>└</span>
              <input
                type="checkbox"
                checked={s.is_completed}
                onChange={() => onToggleSubtask(s.id, !s.is_completed)}
                style={{ accentColor: 'var(--color-accent)', flexShrink: 0, cursor: 'pointer', width: 13, height: 13 }}
              />
              <span style={{
                flex: 1,
                fontSize: 12,
                lineHeight: 1.3,
                textDecoration: s.is_completed ? 'line-through' : 'none',
                color: s.is_completed ? 'var(--color-neutral-500)' : 'var(--color-text)',
              }}>
                {s.title}
              </span>
              <button
                type="button"
                onClick={() => onDeleteSubtask(s.id)}
                className="opacity-0 group-hover/sub:opacity-100 transition-opacity"
                style={{ fontSize: 11, color: 'var(--color-neutral-400)', background: 'none', border: 'none', cursor: 'pointer' }}
                onMouseEnter={e => (e.currentTarget.style.color = '#f87171')}
                onMouseLeave={e => (e.currentTarget.style.color = 'var(--color-neutral-400)')}
                aria-label="Delete step"
              >
                ✕
              </button>
            </div>
          ))}

          {addingStep ? (
            <form onSubmit={submitStep} style={{ display: 'flex', alignItems: 'center', gap: 6, paddingTop: 4 }}>
              <span style={{ color: 'var(--color-neutral-300)', fontSize: 11, flexShrink: 0, userSelect: 'none' }}>└</span>
              <input
                ref={stepRef}
                value={stepInput}
                onChange={e => setStepInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Escape') { setAddingStep(false); setStepInput('') } }}
                placeholder="Add step…"
                style={{ flex: 1, fontSize: 12, padding: '4px 10px', borderRadius: 999, border: '1px solid var(--color-divider)', background: 'var(--color-bg)', color: 'var(--color-text)', outline: 'none' }}
              />
              <button
                type="button"
                onClick={() => { setAddingStep(false); setStepInput('') }}
                style={{ fontSize: 11, color: 'var(--color-neutral-400)', background: 'none', border: 'none', cursor: 'pointer' }}
              >
                ✕
              </button>
              <button
                type="submit"
                style={{ fontSize: 12, fontWeight: 600, padding: '4px 12px', borderRadius: 999, background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none', cursor: 'pointer' }}
              >
                Add
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={openAddStep}
              style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--color-accent)', background: 'none', border: 'none', cursor: 'pointer', padding: '4px 0', textAlign: 'left', width: '100%' }}
            >
              <span style={{ color: 'var(--color-neutral-300)', fontSize: 11, userSelect: 'none' }}>└</span>
              <span>Add step</span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// ── Personal section ───────────────────────────────────────────────
function PersonalSection({ tasks, onToggle, onDelete, onAdd, onAddSubtask, onToggleSubtask, onDeleteSubtask }: {
  tasks: TaskRow[]
  onToggle: (task: TaskRow) => void
  onDelete: (id: string) => void
  onAdd: (t: Partial<Task>) => void
  onAddSubtask: (taskId: string, title: string) => void
  onToggleSubtask: (taskId: string, subtaskId: string, done: boolean) => void
  onDeleteSubtask: (taskId: string, subtaskId: string) => void
}) {
  const [adding, setAdding] = useState(false)

  return (
    <div style={CARD_OUTER}>
      <div style={{
        padding: 'var(--space-3) var(--space-4)',
        borderBottom: '1px solid var(--color-divider)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <h3 style={{ margin: 0, fontSize: 13, fontFamily: 'var(--font-heading)', letterSpacing: '-0.01em', color: 'var(--color-text)' }}>Personal</h3>
        <button
          onClick={() => setAdding(true)}
          style={{ fontSize: 12, color: 'var(--color-accent)', background: 'none', border: 'none', cursor: 'pointer' }}
        >
          + Add task
        </button>
      </div>

      <div style={{ padding: 'var(--space-3)' }}>
        {tasks.length === 0 && !adding && (
          <p style={{ padding: 'var(--space-2)', fontSize: 13, color: 'var(--color-neutral-500)', fontStyle: 'italic', margin: 0 }}>No personal tasks</p>
        )}

        {tasks.map(t => (
          <PersonalTaskCard
            key={t.id}
            task={t}
            onToggle={() => onToggle(t)}
            onDelete={() => onDelete(t.id)}
            onAddSubtask={title => onAddSubtask(t.id, title)}
            onToggleSubtask={(subId, done) => onToggleSubtask(t.id, subId, done)}
            onDeleteSubtask={subId => onDeleteSubtask(t.id, subId)}
          />
        ))}

        {adding && (
          <AddTaskForm
            clients={[]}
            defaultCategory="personal"
            onAdd={f => { onAdd(f); setAdding(false) }}
            onCancel={() => setAdding(false)}
          />
        )}
      </div>
    </div>
  )
}

// ── TasksTab ───────────────────────────────────────────────────────
export default function TasksTab() {
  const { user } = useAuth()
  const [tasks, setTasks]     = useState<TaskRow[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => { if (user) fetchAll() }, [user?.id])

  async function fetchAll() {
    const [tasksRes, clientsRes] = await Promise.all([
      supabase
        .from('tasks')
        .select('*, clients(id, name), task_subtasks(id, title, is_completed, completed_at, order_index)')
        .neq('status', 'done')
        .order('created_at', { ascending: false }),
      supabase
        .from('clients')
        .select('id, name, company, email, phone, notes, user_id, created_at, updated_at')
        .order('name'),
    ])
    setTasks((tasksRes.data ?? []) as TaskRow[])
    setClients((clientsRes.data ?? []) as Client[])
    setLoading(false)
  }

  // ── Task CRUD ────────────────────────────────────────────────────

  async function toggleTask(task: TaskRow) {
    const next = task.status === 'done' ? 'todo' : 'done'
    const completedAt = next === 'done' ? new Date().toISOString() : null
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: next, completed_at: completedAt } : t))
    await supabase.from('tasks').update({ status: next, completed_at: completedAt }).eq('id', task.id)
  }

  async function deleteTask(id: string) {
    // Subtasks are deleted by the cascade on the DB foreign key
    setTasks(prev => prev.filter(t => t.id !== id))
    await supabase.from('tasks').delete().eq('id', id)
  }

  async function addTask(partial: Partial<Task>) {
    if (!user) return
    const dueDate = partial.due_date ?? null
    const { data } = await supabase.from('tasks').insert({
      user_id: user.id,
      title: partial.title!,
      category: partial.category ?? 'personal',
      priority: partial.priority ?? 'medium',
      status: 'todo',
      due_date: dueDate,
      client_id: partial.client_id ?? null,
      original_due_date: dueDate,
      rollover_count: 0,
    }).select('*, clients(id, name), task_subtasks(id, title, is_completed, completed_at, order_index)').single()
    if (data) setTasks(prev => [data as TaskRow, ...prev])
  }

  // ── Subtask CRUD (personal tasks only) ──────────────────────────

  async function addSubtask(taskId: string, title: string) {
    if (!user) return
    const task = tasks.find(t => t.id === taskId)
    const maxIdx = (task?.task_subtasks ?? []).reduce((m, s) => Math.max(m, s.order_index), -1)

    const { data } = await supabase.from('task_subtasks').insert({
      task_id: taskId,
      user_id: user.id,
      title,
      order_index: maxIdx + 1,
    }).select('id, title, is_completed, completed_at, order_index').single()

    if (data) {
      setTasks(prev => prev.map(t =>
        t.id === taskId
          ? { ...t, task_subtasks: [...t.task_subtasks, data as SubtaskRow] }
          : t
      ))
    }
  }

  async function toggleSubtask(taskId: string, subtaskId: string, done: boolean) {
    const completedAt = done ? new Date().toISOString() : null

    // Optimistic: update the subtask, then recalculate parent status
    setTasks(prev => prev.map(t => {
      if (t.id !== taskId) return t
      const newSubs = t.task_subtasks.map(s =>
        s.id === subtaskId ? { ...s, is_completed: done, completed_at: completedAt } : s
      )
      const allDone = newSubs.length > 0 && newSubs.every(s => s.is_completed)
      return {
        ...t,
        task_subtasks: newSubs,
        status:       allDone ? 'done' : 'todo',
        completed_at: allDone ? new Date().toISOString() : null,
      }
    }))

    // Persist subtask change
    await supabase.from('task_subtasks')
      .update({ is_completed: done, completed_at: completedAt })
      .eq('id', subtaskId)

    // Persist parent auto-complete/reopen (read updated state from latest tasks)
    setTasks(current => {
      const task = current.find(t => t.id === taskId)
      if (!task) return current
      const allDone = task.task_subtasks.every(s => s.is_completed)
      void supabase.from('tasks').update({
        status:       allDone ? 'done' : 'todo',
        completed_at: allDone ? new Date().toISOString() : null,
      }).eq('id', taskId)
      return current
    })
  }

  async function deleteSubtask(taskId: string, subtaskId: string) {
    setTasks(prev => prev.map(t =>
      t.id === taskId
        ? { ...t, task_subtasks: t.task_subtasks.filter(s => s.id !== subtaskId) }
        : t
    ))
    await supabase.from('task_subtasks').delete().eq('id', subtaskId)
  }

  // ── Derived data ─────────────────────────────────────────────────

  if (loading) return (
    <p style={{ padding: 'var(--space-8)', fontSize: 13, color: 'var(--color-neutral-500)' }}>Loading…</p>
  )

  const workTasks = tasks.filter(t => t.category === 'work')
  const relTasks  = tasks.filter(t => t.category === 'relationship')
  const persTasks = tasks.filter(t => t.category === 'personal')

  const clientMap = new Map<string, { name: string; tasks: TaskRow[] }>()
  workTasks.forEach(t => {
    const key  = t.client_id ?? 'no-client'
    const name = t.clients?.name ?? 'No client'
    if (!clientMap.has(key)) clientMap.set(key, { name, tasks: [] })
    clientMap.get(key)!.tasks.push(t)
  })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>

      {/* Work ─────────────────────────────────────────────────────── */}
      <div>
        <h2 style={{ margin: '0 0 var(--space-3)', fontSize: 15, fontFamily: 'var(--font-heading)', color: 'var(--color-accent-800)', letterSpacing: '-0.01em' }}>
          Work
        </h2>
        {clientMap.size === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--color-neutral-500)', fontStyle: 'italic' }}>No work tasks</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {[...clientMap.entries()].map(([key, { name, tasks: ct }]) => (
              <ClientGroup
                key={key}
                clientName={name}
                tasks={ct}
                clients={clients}
                onToggle={toggleTask}
                onDelete={deleteTask}
                onAdd={addTask}
              />
            ))}
          </div>
        )}
        <div style={{ marginTop: 'var(--space-2)' }}>
          <FlatSection
            title="Unassigned Work"
            tasks={[]}
            category="work"
            clients={clients}
            onToggle={toggleTask}
            onDelete={deleteTask}
            onAdd={addTask}
          />
        </div>
      </div>

      {/* Relationship ────────────────────────────────────────────── */}
      <FlatSection
        title="Relationship"
        tasks={relTasks}
        category="relationship"
        clients={clients}
        onToggle={toggleTask}
        onDelete={deleteTask}
        onAdd={addTask}
      />

      {/* Personal — with subtask support ────────────────────────── */}
      <PersonalSection
        tasks={persTasks}
        onToggle={toggleTask}
        onDelete={deleteTask}
        onAdd={addTask}
        onAddSubtask={addSubtask}
        onToggleSubtask={toggleSubtask}
        onDeleteSubtask={deleteSubtask}
      />
    </div>
  )
}
