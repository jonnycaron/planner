import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import type { Goal, GoalItem } from '../../types/database'

type GoalWithItems = Goal & { goal_items: GoalItem[] }

const STATUS_STYLE: Record<Goal['status'], { background: string; color: string }> = {
  active:    { background: 'var(--color-accent-2-100)', color: 'var(--color-accent-2-800)' },
  completed: { background: 'var(--color-accent-2-200)', color: 'var(--color-accent-2-700)' },
  paused:    { background: 'var(--color-neutral-200)',  color: 'var(--color-neutral-700)'  },
  abandoned: { background: 'var(--color-neutral-300)',  color: 'var(--color-neutral-600)'  },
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

function ProgressBar({ done, total }: { done: number; total: number }) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0
  return (
    <div style={{ marginTop: 'var(--space-2)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--color-neutral-500)', marginBottom: 4 }}>
        <span>{done}/{total} milestones</span>
        <span>{pct}%</span>
      </div>
      <div style={{ height: 5, background: 'var(--color-neutral-200)', borderRadius: 999, overflow: 'hidden' }}>
        <div style={{ height: '100%', background: 'var(--color-accent-2)', borderRadius: 999, width: `${pct}%`, transition: 'width 0.3s' }} />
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
  const statusStyle = STATUS_STYLE[goal.status]

  return (
    <div style={{
      background: 'var(--color-bg)',
      borderRadius: 'var(--radius-md)',
      boxShadow: 'var(--shadow-sm)',
      overflow: 'hidden',
      marginBottom: 'var(--space-2)',
    }}>
      {/* Header row — tap to expand */}
      <button
        onClick={() => setExpanded(e => !e)}
        className="hover:bg-organic-neutral-100 transition-colors"
        style={{ width: '100%', textAlign: 'left', padding: 'var(--space-3) var(--space-4)', background: 'none', border: 'none', cursor: 'pointer' }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--color-text)' }}>{goal.title}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <span style={{
              fontSize: 11,
              padding: '2px 8px',
              borderRadius: 999,
              fontWeight: 600,
              letterSpacing: '0.02em',
              ...statusStyle,
            }}>
              {goal.status}
            </span>
            <span style={{ fontSize: 11, color: 'var(--color-neutral-400)' }}>{expanded ? '▲' : '▼'}</span>
          </div>
        </div>
        {goal.target_date && (
          <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--color-neutral-500)' }}>Due {goal.target_date}</p>
        )}
        {goal.goal_items.length > 0 && <ProgressBar done={done} total={goal.goal_items.length} />}
      </button>

      {/* Expanded milestones */}
      {expanded && (
        <div style={{
          borderTop: '1px solid var(--color-divider)',
          padding: 'var(--space-3) var(--space-4)',
          background: 'var(--color-surface)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)',
        }}>
          {goal.goal_items.sort((a, b) => a.order_index - b.order_index).map(item => (
            <label key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={item.is_completed}
                onChange={() => onToggleItem(item)}
                style={{ accentColor: 'var(--color-accent-2)', flexShrink: 0 }}
              />
              <span style={{
                fontSize: 13,
                textDecoration: item.is_completed ? 'line-through' : 'none',
                color: item.is_completed ? 'var(--color-neutral-500)' : 'var(--color-text)',
              }}>
                {item.title}
              </span>
            </label>
          ))}

          {/* Add milestone */}
          <form
            onSubmit={e => { e.preventDefault(); if (newItem.trim()) { onAddItem(goal.id, newItem.trim()); setNewItem('') } }}
            style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-1)' }}
          >
            <input
              value={newItem}
              onChange={e => setNewItem(e.target.value)}
              placeholder="Add milestone…"
              style={{ ...INPUT_STYLE, flex: 1 }}
            />
            <button
              type="submit"
              style={{ fontSize: 12, fontWeight: 600, padding: '5px 14px', borderRadius: 999, background: 'var(--color-accent-2)', color: 'var(--color-bg)', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap' }}
            >
              Add
            </button>
          </form>

          {/* Actions */}
          <div style={{ display: 'flex', gap: 'var(--space-3)', paddingTop: 'var(--space-1)' }}>
            {goal.status === 'active' && (
              <button
                onClick={() => onComplete(goal.id)}
                style={{ fontSize: 12, color: 'var(--color-accent-2-600)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
              >
                ✓ Mark complete
              </button>
            )}
            <button
              onClick={() => onDelete(goal.id)}
              style={{ fontSize: 12, color: 'var(--color-accent-600)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, marginLeft: 'auto' }}
            >
              Delete
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function Column({ title, goals, onAddGoal, onToggleItem, onAddItem, onComplete, onDelete }: {
  title: string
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
  const isWork = category === 'work'

  const headerStyle: React.CSSProperties = isWork
    ? { background: 'var(--color-accent-100)', color: 'var(--color-accent-800)' }
    : { background: 'var(--color-accent-2-100)', color: 'var(--color-accent-2-800)' }

  const addBtnColor = isWork ? 'var(--color-accent)' : 'var(--color-accent-2)'

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!form.title.trim()) return
    onAddGoal(category, form)
    setForm({ title: '', target_date: '' })
    setAdding(false)
  }

  return (
    <div style={{ flex: 1 }}>
      <div style={{
        background: 'var(--color-surface)',
        borderRadius: 'calc(var(--radius-lg) * 1.15)',
        boxShadow: 'var(--shadow-sm)',
        overflow: 'hidden',
      }}>
        {/* Header */}
        <div style={{
          ...headerStyle,
          padding: 'var(--space-3) var(--space-4)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <h2 style={{ margin: 0, fontSize: 14, fontFamily: 'var(--font-heading)', letterSpacing: '-0.01em' }}>{title}</h2>
          <button
            onClick={() => setAdding(true)}
            style={{ fontSize: 12, opacity: 0.8, background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontFamily: 'var(--font-body)' }}
          >
            + Add goal
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: 'var(--space-3)', minHeight: 80 }}>
          {adding && (
            <form
              onSubmit={submit}
              style={{
                padding: 'var(--space-3)',
                background: 'var(--color-bg)',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-2)',
                marginBottom: 'var(--space-2)',
              }}
            >
              <input
                autoFocus
                placeholder="Goal title"
                value={form.title}
                onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                style={{ ...INPUT_STYLE, width: '100%', boxSizing: 'border-box' }}
              />
              <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="date"
                  value={form.target_date}
                  onChange={e => setForm(f => ({ ...f, target_date: e.target.value }))}
                  style={{ ...INPUT_STYLE, flex: 1 }}
                />
                <button
                  type="button"
                  onClick={() => setAdding(false)}
                  style={{ fontSize: 13, color: 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: 'pointer', padding: '6px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ fontSize: 13, fontWeight: 600, padding: '7px 16px', borderRadius: 999, background: addBtnColor, color: 'var(--color-bg)', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap' }}
                >
                  Add
                </button>
              </div>
            </form>
          )}

          {goals.length === 0 && !adding && (
            <p style={{ padding: 'var(--space-2)', fontSize: 13, color: 'var(--color-neutral-500)', fontStyle: 'italic', margin: 0 }}>
              No {title.toLowerCase()} goals yet
            </p>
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

  if (loading) return (
    <p style={{ padding: 'var(--space-8)', fontSize: 13, color: 'var(--color-neutral-500)' }}>Loading…</p>
  )

  const workGoals = goals.filter(g => g.category === 'work')
  const personalGoals = goals.filter(g => g.category !== 'work')

  return (
    <div className="flex flex-col md:flex-row gap-4 md:gap-5">
      <Column
        title="Work"
        goals={workGoals}
        onAddGoal={addGoal}
        onToggleItem={toggleItem}
        onAddItem={addItem}
        onComplete={completeGoal}
        onDelete={deleteGoal}
      />
      <Column
        title="Personal"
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
