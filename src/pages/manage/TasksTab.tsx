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
const P_COLORS: Record<Task['priority'], string> = {
  high:   'bg-red-100 text-red-700',
  medium: 'bg-amber-100 text-amber-700',
  low:    'bg-slate-100 text-slate-500',
}

// ── Work / Relationship task row (unchanged) ───────────────────────
function FlatTaskRow({ task, onToggle, onDelete }: {
  task: TaskRow
  onToggle: () => void
  onDelete: () => void
}) {
  const done = task.status === 'done'
  return (
    <div className="flex items-center gap-2 py-1.5 px-2 rounded-lg hover:bg-slate-50 group">
      <input
        type="checkbox"
        checked={done}
        onChange={onToggle}
        className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
      />
      <span className={`flex-1 text-sm ${done ? 'line-through text-slate-400' : 'text-slate-800'}`}>{task.title}</span>
      {task.due_date && (
        <span className="text-xs text-slate-400 shrink-0">{task.due_date}</span>
      )}
      <span className={`text-xs px-1.5 py-0.5 rounded font-medium shrink-0 ${P_COLORS[task.priority]}`}>
        {task.priority[0].toUpperCase()}
      </span>
      <button
        onClick={onDelete}
        className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 text-xs transition-opacity"
      >✕</button>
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
    <form onSubmit={submit} className="flex gap-2 items-center px-2 py-2 bg-slate-50 rounded-lg mt-1 flex-wrap">
      <input
        autoFocus
        placeholder="Task title"
        value={title}
        onChange={e => setTitle(e.target.value)}
        className="flex-1 min-w-0 text-sm px-2 py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
      />
      <input
        type="date"
        value={due}
        onChange={e => setDue(e.target.value)}
        className="text-sm px-2 py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
      />
      <select
        value={priority}
        onChange={e => setPriority(e.target.value as Task['priority'])}
        className="text-sm px-2 py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
      >
        {PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
      </select>
      {defaultCategory === 'work' && (
        <select
          value={clientId}
          onChange={e => setClientId(e.target.value)}
          className="text-sm px-2 py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        >
          <option value="">No client</option>
          {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      )}
      <button type="button" onClick={onCancel} className="text-sm text-slate-500">✕</button>
      <button type="submit" className="text-sm bg-indigo-600 text-white px-3 py-1.5 rounded-lg whitespace-nowrap">Add</button>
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
    <div className="border border-slate-200 rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 text-left"
      >
        <span className="text-sm font-medium text-slate-700">{clientName}</span>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400">{tasks.length} task{tasks.length !== 1 ? 's' : ''}</span>
          <span className="text-slate-400 text-xs">{open ? '▲' : '▼'}</span>
        </div>
      </button>
      {open && (
        <div className="border-t border-slate-100 px-2 py-1 bg-white">
          {tasks.map(t => (
            <FlatTaskRow key={t.id} task={t} onToggle={() => onToggle(t)} onDelete={() => onDelete(t.id)} />
          ))}
          {adding
            ? <AddTaskForm clients={clients} defaultClientId={clientId} defaultCategory="work"
                onAdd={f => { onAdd(f); setAdding(false) }} onCancel={() => setAdding(false)} />
            : <button onClick={() => setAdding(true)} className="text-xs text-indigo-600 hover:text-indigo-700 px-2 py-1 mt-0.5">+ Add task</button>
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
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50">
        <h3 className="font-medium text-sm text-slate-700">{title}</h3>
        <button onClick={() => setAdding(true)} className="text-xs text-indigo-600 hover:text-indigo-700">+ Add task</button>
      </div>
      <div className="px-2 py-2">
        {tasks.length === 0 && !adding && (
          <p className="px-2 py-2 text-sm text-slate-400 italic">No {title.toLowerCase()} tasks</p>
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

  const subtasks   = [...task.task_subtasks].sort((a, b) => a.order_index - b.order_index)
  const hasSubs    = subtasks.length > 0
  const doneSubs   = subtasks.filter(s => s.is_completed).length
  const allSubsDone = hasSubs && doneSubs === subtasks.length
  const done       = task.status === 'done' || allSubsDone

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
    // keep form open for rapid entry
    stepRef.current?.focus()
  }

  return (
    <div className={`rounded-xl border overflow-hidden transition-colors ${done ? 'border-slate-100 bg-slate-50/50' : 'border-slate-200 bg-white'}`}>

      {/* ── Parent row ─────────────────────────────────────── */}
      <div className="flex items-center gap-2 px-3 py-2.5 group">
        {/* Checkbox: disabled (indicator only) when subtasks exist */}
        <input
          type="checkbox"
          checked={done}
          onChange={hasSubs ? undefined : onToggle}
          disabled={hasSubs}
          title={hasSubs ? 'Complete all steps to finish this task' : undefined}
          className={`h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0 ${hasSubs ? 'cursor-default opacity-60' : 'cursor-pointer'}`}
        />

        {/* Title — tapping expands/collapses when subtasks exist */}
        <button
          type="button"
          onClick={hasSubs ? () => setExpanded(e => !e) : undefined}
          className={`flex-1 text-sm text-left min-w-0 ${done ? 'line-through text-slate-400' : 'text-slate-800 font-medium'} ${hasSubs ? 'cursor-pointer' : 'cursor-default'}`}
        >
          {task.title}
        </button>

        {/* Progress badge */}
        {hasSubs && (
          <span className={`shrink-0 text-xs px-1.5 py-0.5 rounded-full font-semibold tabular-nums ${
            allSubsDone ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-50 text-blue-600'
          }`}>
            {doneSubs}/{subtasks.length}
          </span>
        )}

        {task.due_date && (
          <span className="text-xs text-slate-400 shrink-0 hidden sm:inline">{task.due_date}</span>
        )}

        <span className={`text-xs px-1.5 py-0.5 rounded font-medium shrink-0 ${P_COLORS[task.priority]}`}>
          {task.priority[0].toUpperCase()}
        </span>

        {/* Add step button — always visible on mobile, hover-only on desktop */}
        <button
          type="button"
          onClick={openAddStep}
          title="Add step"
          className="text-slate-300 hover:text-indigo-500 text-sm transition-colors shrink-0 sm:opacity-0 sm:group-hover:opacity-100"
        >
          ⊕
        </button>

        {/* Collapse/expand chevron — only when subtasks exist */}
        {hasSubs && (
          <button
            type="button"
            onClick={() => setExpanded(e => !e)}
            className="text-slate-300 text-[10px] shrink-0"
            aria-label={expanded ? 'Collapse' : 'Expand'}
          >
            {expanded ? '▲' : '▼'}
          </button>
        )}

        {/* Delete button */}
        <button
          type="button"
          onClick={onDelete}
          title="Delete task"
          className="text-slate-300 hover:text-red-500 text-xs transition-colors shrink-0 sm:opacity-0 sm:group-hover:opacity-100"
        >
          ✕
        </button>
      </div>

      {/* ── Subtask list ──────────────────────────────────── */}
      {(hasSubs || addingStep) && expanded && (
        <div className="border-t border-slate-100 bg-slate-50/60 px-3 pb-2 pt-1 space-y-0.5">
          {subtasks.map(s => (
            <div key={s.id} className="flex items-center gap-2 py-1.5 group/sub">
              <span className="text-slate-200 text-xs shrink-0 select-none">└</span>
              <input
                type="checkbox"
                checked={s.is_completed}
                onChange={() => onToggleSubtask(s.id, !s.is_completed)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0 cursor-pointer"
              />
              <span className={`flex-1 text-xs leading-snug ${s.is_completed ? 'line-through text-slate-400' : 'text-slate-700'}`}>
                {s.title}
              </span>
              <button
                type="button"
                onClick={() => onDeleteSubtask(s.id)}
                className="text-slate-300 hover:text-red-400 text-xs transition-colors shrink-0 opacity-0 group-hover/sub:opacity-100"
                aria-label="Delete step"
              >
                ✕
              </button>
            </div>
          ))}

          {/* Inline add-step form */}
          {addingStep ? (
            <form onSubmit={submitStep} className="flex items-center gap-1.5 py-1">
              <span className="text-slate-200 text-xs shrink-0 select-none">└</span>
              <input
                ref={stepRef}
                value={stepInput}
                onChange={e => setStepInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Escape') { setAddingStep(false); setStepInput('') } }}
                placeholder="Add step…"
                className="flex-1 text-xs px-2 py-1 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white"
              />
              <button type="button" onClick={() => { setAddingStep(false); setStepInput('') }}
                className="text-xs text-slate-400 px-1">✕</button>
              <button type="submit"
                className="text-xs bg-indigo-600 text-white px-2 py-1 rounded">Add</button>
            </form>
          ) : (
            <button
              type="button"
              onClick={openAddStep}
              className="flex items-center gap-1.5 text-xs text-indigo-500 hover:text-indigo-700 py-1 w-full text-left"
            >
              <span className="text-slate-200 select-none">└</span>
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
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50">
        <h3 className="font-medium text-sm text-slate-700">Personal</h3>
        <button onClick={() => setAdding(true)} className="text-xs text-indigo-600 hover:text-indigo-700">+ Add task</button>
      </div>

      <div className="px-3 py-2 space-y-1.5">
        {tasks.length === 0 && !adding && (
          <p className="px-2 py-2 text-sm text-slate-400 italic">No personal tasks</p>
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
    // Determine next order_index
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

  if (loading) return <div className="p-8 text-slate-400">Loading…</div>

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
    <div className="space-y-5">

      {/* Work ─────────────────────────────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-indigo-900 text-base">Work</h2>
        </div>
        {clientMap.size === 0 ? (
          <p className="text-sm text-slate-400 italic px-1">No work tasks</p>
        ) : (
          <div className="space-y-2">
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
        <div className="mt-2">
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
