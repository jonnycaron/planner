import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import type { Task, Client } from '../../types/database'

type TaskWithClient = Task & { clients: Pick<Client, 'id' | 'name'> | null }

const PRIORITIES = ['low', 'medium', 'high'] as const
const P_COLORS: Record<Task['priority'], string> = {
  high:   'bg-red-100 text-red-700',
  medium: 'bg-amber-100 text-amber-700',
  low:    'bg-slate-100 text-slate-500',
}

function TaskRow({ task, onToggle, onDelete }: {
  task: TaskWithClient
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

function AddTaskForm({ clients, defaultClientId, defaultCategory, onAdd, onCancel }: {
  clients: Client[]
  defaultClientId?: string
  defaultCategory: Task['category']
  onAdd: (t: Partial<Task>) => void
  onCancel: () => void
}) {
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const [priority, setPriority] = useState<Task['priority']>('medium')
  const [clientId, setClientId] = useState(defaultClientId ?? '')

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    onAdd({
      title: title.trim(),
      due_date: due || null,
      priority,
      client_id: clientId || null,
      category: defaultCategory,
      status: 'todo',
    })
  }

  return (
    <form onSubmit={submit} className="flex gap-2 items-center px-2 py-2 bg-slate-50 rounded-lg mt-1">
      <input
        autoFocus
        placeholder="Task title"
        value={title}
        onChange={e => setTitle(e.target.value)}
        className="flex-1 text-sm px-2 py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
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

function ClientGroup({ clientName, tasks, clients, onToggle, onDelete, onAdd }: {
  clientName: string
  tasks: TaskWithClient[]
  clients: Client[]
  onToggle: (task: TaskWithClient) => void
  onDelete: (id: string) => void
  onAdd: (t: Partial<Task>) => void
}) {
  const [open, setOpen] = useState(true)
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
            <TaskRow key={t.id} task={t} onToggle={() => onToggle(t)} onDelete={() => onDelete(t.id)} />
          ))}
          {adding
            ? <AddTaskForm
                clients={clients}
                defaultClientId={clientId}
                defaultCategory="work"
                onAdd={f => { onAdd(f); setAdding(false) }}
                onCancel={() => setAdding(false)}
              />
            : <button onClick={() => setAdding(true)} className="text-xs text-indigo-600 hover:text-indigo-700 px-2 py-1 mt-0.5">+ Add task</button>
          }
        </div>
      )}
    </div>
  )
}

function FlatSection({ title, tasks, category, clients, onToggle, onDelete, onAdd }: {
  title: string
  tasks: TaskWithClient[]
  category: Task['category']
  clients: Client[]
  onToggle: (task: TaskWithClient) => void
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
          <TaskRow key={t.id} task={t} onToggle={() => onToggle(t)} onDelete={() => onDelete(t.id)} />
        ))}
        {adding && (
          <AddTaskForm
            clients={clients}
            defaultCategory={category}
            onAdd={f => { onAdd(f); setAdding(false) }}
            onCancel={() => setAdding(false)}
          />
        )}
      </div>
    </div>
  )
}

export default function TasksTab() {
  const { user } = useAuth()
  const [tasks, setTasks] = useState<TaskWithClient[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => { if (user) fetchAll() }, [user?.id])

  async function fetchAll() {
    const [tasksRes, clientsRes] = await Promise.all([
      supabase.from('tasks').select('*, clients(id, name)').neq('status', 'done').order('created_at', { ascending: false }),
      supabase.from('clients').select('id, name, company, email, phone, notes, user_id, created_at, updated_at').order('name'),
    ])
    setTasks((tasksRes.data ?? []) as TaskWithClient[])
    setClients((clientsRes.data ?? []) as Client[])
    setLoading(false)
  }

  async function toggleTask(task: TaskWithClient) {
    const next = task.status === 'done' ? 'todo' : 'done'
    const completedAt = next === 'done' ? new Date().toISOString() : null
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: next, completed_at: completedAt } : t))
    await supabase.from('tasks').update({ status: next, completed_at: completedAt }).eq('id', task.id)
  }

  async function deleteTask(id: string) {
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
    }).select('*, clients(id, name)').single()
    if (data) setTasks(prev => [data as TaskWithClient, ...prev])
  }

  if (loading) return <div className="p-8 text-slate-400">Loading…</div>

  const workTasks = tasks.filter(t => t.category === 'work')
  const relTasks  = tasks.filter(t => t.category === 'relationship')
  const persTasks = tasks.filter(t => t.category === 'personal')

  // Group work tasks by client
  const clientMap = new Map<string, { name: string; tasks: TaskWithClient[] }>()
  workTasks.forEach(t => {
    const key = t.client_id ?? 'no-client'
    const name = t.clients?.name ?? 'No client'
    if (!clientMap.has(key)) clientMap.set(key, { name, tasks: [] })
    clientMap.get(key)!.tasks.push(t)
  })

  return (
    <div className="space-y-5">
      {/* Work section */}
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
        {/* Add task not tied to existing client */}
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

      <FlatSection
        title="Relationship"
        tasks={relTasks}
        category="relationship"
        clients={clients}
        onToggle={toggleTask}
        onDelete={deleteTask}
        onAdd={addTask}
      />

      <FlatSection
        title="Personal"
        tasks={persTasks}
        category="personal"
        clients={clients}
        onToggle={toggleTask}
        onDelete={deleteTask}
        onAdd={addTask}
      />
    </div>
  )
}
