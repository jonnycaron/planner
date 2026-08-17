import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import type { Goal, GoalItem } from '../../types/database'

type GoalWithItems = Goal & { goal_items: GoalItem[] }

const STATUS_COLORS: Record<Goal['status'], string> = {
  active: 'bg-emerald-100 text-emerald-700',
  completed: 'bg-blue-100 text-blue-700',
  paused: 'bg-amber-100 text-amber-700',
  abandoned: 'bg-red-100 text-red-700',
}

function ProgressBar({ done, total }: { done: number; total: number }) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0
  return (
    <div className="mt-2">
      <div className="flex justify-between text-xs text-slate-400 mb-1">
        <span>{done}/{total} items</span>
        <span>{pct}%</span>
      </div>
      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div className="h-full bg-indigo-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

function GoalCard({ goal, onToggleItem, onAddItem, onComplete, onDelete }: {
  goal: GoalWithItems
  onToggleItem: (item: GoalItem) => void
  onAddItem: (goalId: string, title: string) => void
  onComplete: (id: string) => void
  onDelete: (id: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [newItem, setNewItem] = useState('')
  const done = goal.goal_items.filter(i => i.is_completed).length

  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden">
      {/* Header */}
      <button
        onClick={() => setExpanded(e => !e)}
        className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors"
      >
        <div className="flex items-start justify-between gap-2">
          <span className="text-sm font-medium text-slate-800">{goal.title}</span>
          <div className="flex items-center gap-2 shrink-0">
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[goal.status]}`}>
              {goal.status}
            </span>
            <span className="text-slate-400 text-xs">{expanded ? '▲' : '▼'}</span>
          </div>
        </div>
        {goal.target_date && (
          <p className="text-xs text-slate-400 mt-0.5">Due {goal.target_date}</p>
        )}
        {goal.goal_items.length > 0 && (
          <ProgressBar done={done} total={goal.goal_items.length} />
        )}
      </button>

      {/* Expanded items */}
      {expanded && (
        <div className="border-t border-slate-100 px-4 py-3 bg-slate-50/50 space-y-2">
          {goal.goal_items.sort((a, b) => a.order_index - b.order_index).map(item => (
            <label key={item.id} className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={item.is_completed}
                onChange={() => onToggleItem(item)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span className={`text-sm ${item.is_completed ? 'line-through text-slate-400' : 'text-slate-700'}`}>
                {item.title}
              </span>
            </label>
          ))}

          {/* Add item */}
          <form
            onSubmit={e => { e.preventDefault(); if (newItem.trim()) { onAddItem(goal.id, newItem.trim()); setNewItem('') } }}
            className="flex gap-2 mt-1"
          >
            <input
              value={newItem}
              onChange={e => setNewItem(e.target.value)}
              placeholder="Add milestone…"
              className="flex-1 text-sm px-2 py-1 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            <button type="submit" className="text-xs bg-indigo-600 text-white px-3 py-1 rounded hover:bg-indigo-700">Add</button>
          </form>

          {/* Actions */}
          <div className="flex gap-3 pt-1">
            {goal.status === 'active' && (
              <button onClick={() => onComplete(goal.id)} className="text-xs text-emerald-600 hover:text-emerald-700">
                ✓ Mark complete
              </button>
            )}
            <button onClick={() => onDelete(goal.id)} className="text-xs text-red-500 hover:text-red-600 ml-auto">
              Delete
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function Column({ title, accentClass, goals, onAddGoal, onToggleItem, onAddItem, onComplete, onDelete }: {
  title: string
  accentClass: string
  goals: GoalWithItems[]
  onAddGoal: (category: string, form: { title: string; target_date: string }) => void
  onToggleItem: (item: GoalItem) => void
  onAddItem: (goalId: string, title: string) => void
  onComplete: (id: string) => void
  onDelete: (id: string) => void
}) {
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ title: '', target_date: '' })
  const category = title.toLowerCase()

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!form.title.trim()) return
    onAddGoal(category, form)
    setForm({ title: '', target_date: '' })
    setAdding(false)
  }

  return (
    <div className="flex-1">
      <div className={`px-4 py-3 rounded-t-2xl border border-b-0 border-slate-200 ${accentClass} flex items-center justify-between`}>
        <h2 className="font-semibold text-base">{title}</h2>
        <button onClick={() => setAdding(true)} className="text-xs font-medium opacity-70 hover:opacity-100">+ Add goal</button>
      </div>
      <div className="border border-t-0 border-slate-200 rounded-b-2xl p-3 space-y-2 bg-white min-h-32">
        {adding && (
          <form onSubmit={submit} className="p-3 bg-slate-50 rounded-lg space-y-2 mb-2">
            <input
              autoFocus
              placeholder="Goal title"
              value={form.title}
              onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
              className="w-full text-sm px-2 py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="flex gap-2 items-center">
              <input
                type="date"
                value={form.target_date}
                onChange={e => setForm(f => ({ ...f, target_date: e.target.value }))}
                className="flex-1 text-sm px-2 py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button type="button" onClick={() => setAdding(false)} className="text-sm text-slate-500 px-2">Cancel</button>
              <button type="submit" className="text-sm bg-indigo-600 text-white px-3 py-1.5 rounded-lg">Add</button>
            </div>
          </form>
        )}
        {goals.length === 0 && !adding && (
          <p className="text-sm text-slate-400 italic p-2">No {title.toLowerCase()} goals yet</p>
        )}
        {goals.map(g => (
          <GoalCard
            key={g.id}
            goal={g}
            onToggleItem={onToggleItem}
            onAddItem={onAddItem}
            onComplete={onComplete}
            onDelete={onDelete}
          />
        ))}
      </div>
    </div>
  )
}

export default function GoalsTab() {
  const { user } = useAuth()
  const [goals, setGoals] = useState<GoalWithItems[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => { if (user) fetchGoals() }, [user])

  async function fetchGoals() {
    const { data } = await supabase
      .from('goals')
      .select('*, goal_items(id, title, is_completed, completed_at, order_index, goal_id, user_id, created_at)')
      .order('created_at', { ascending: false })
    setGoals((data ?? []) as GoalWithItems[])
    setLoading(false)
  }

  async function addGoal(category: string, form: { title: string; target_date: string }) {
    if (!user) return
    const { data } = await supabase.from('goals').insert({
      user_id: user.id,
      title: form.title.trim(),
      category,
      target_date: form.target_date || null,
      status: 'active',
    }).select().single()
    if (data) setGoals(prev => [{ ...data, goal_items: [] }, ...prev])
  }

  async function toggleItem(item: GoalItem) {
    const next = !item.is_completed
    setGoals(prev => prev.map(g => ({
      ...g,
      goal_items: g.goal_items.map(i => i.id === item.id
        ? { ...i, is_completed: next, completed_at: next ? new Date().toISOString() : null }
        : i
      ),
    })))
    await supabase.from('goal_items').update({
      is_completed: next,
      completed_at: next ? new Date().toISOString() : null,
    }).eq('id', item.id)
  }

  async function addItem(goalId: string, title: string) {
    if (!user) return
    const goal = goals.find(g => g.id === goalId)
    const orderIndex = goal ? goal.goal_items.length : 0
    const { data } = await supabase.from('goal_items').insert({
      goal_id: goalId,
      user_id: user.id,
      title,
      order_index: orderIndex,
    }).select().single()
    if (data) {
      setGoals(prev => prev.map(g => g.id === goalId
        ? { ...g, goal_items: [...g.goal_items, data] }
        : g
      ))
    }
  }

  async function completeGoal(id: string) {
    setGoals(prev => prev.map(g => g.id === id ? { ...g, status: 'completed' } : g))
    await supabase.from('goals').update({ status: 'completed' }).eq('id', id)
  }

  async function deleteGoal(id: string) {
    if (!confirm('Delete this goal and all its items?')) return
    setGoals(prev => prev.filter(g => g.id !== id))
    await supabase.from('goals').delete().eq('id', id)
  }

  if (loading) return <div className="p-8 text-slate-400">Loading…</div>

  const workGoals = goals.filter(g => g.category === 'work')
  const personalGoals = goals.filter(g => g.category !== 'work')

  return (
    <div className="flex flex-col md:flex-row gap-4 md:gap-5">
      <Column
        title="Work"
        accentClass="bg-indigo-50 text-indigo-900"
        goals={workGoals}
        onAddGoal={addGoal}
        onToggleItem={toggleItem}
        onAddItem={addItem}
        onComplete={completeGoal}
        onDelete={deleteGoal}
      />
      <Column
        title="Personal"
        accentClass="bg-violet-50 text-violet-900"
        goals={personalGoals}
        onAddGoal={addGoal}
        onToggleItem={toggleItem}
        onAddItem={addItem}
        onComplete={completeGoal}
        onDelete={deleteGoal}
      />
    </div>
  )
}
