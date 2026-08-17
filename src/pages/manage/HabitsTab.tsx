import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import type { Habit } from '../../types/database'

// Display order: Mon=1 Tue=2 Wed=3 Thu=4 Fri=5 Sat=6 Sun=0
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]
const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const FREQS = ['daily', 'weekly', 'monthly'] as const
const SWATCHES = ['#6366f1', '#0ea5e9', '#22c55e', '#f59e0b', '#f43f5e']

type AddForm = { name: string; frequency: typeof FREQS[number]; color: string; icon: string }
const emptyForm = (): AddForm => ({ name: '', frequency: 'daily', color: SWATCHES[0], icon: '' })

const INPUT_STYLE: React.CSSProperties = {
  fontSize: 13,
  padding: '7px 12px',
  borderRadius: 999,
  border: '1px solid var(--color-divider)',
  background: 'var(--color-bg)',
  color: 'var(--color-text)',
  outline: 'none',
}

function HabitRow({ habit, onToggleDay, onDelete }: {
  habit: Habit
  onToggleDay: (day: number) => void
  onDelete: () => void
}) {
  return (
    <div
      className="group hover:bg-organic-neutral-100 transition-colors"
      style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '6px var(--space-3)', borderRadius: 'var(--radius-sm)' }}
    >
      <span style={{ fontSize: 18, width: 24, textAlign: 'center', flexShrink: 0 }}>
        {habit.icon ?? '•'}
      </span>
      <span
        style={{ flex: 1, fontSize: 13, color: 'var(--color-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
        title={habit.name}
      >
        {habit.name}
      </span>

      {/* Day toggle grid */}
      <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
        {DAY_ORDER.map((day, i) => {
          const active = habit.days_of_week.includes(day)
          return (
            <button
              key={day}
              onClick={() => onToggleDay(day)}
              title={['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day]}
              style={{
                width: 24,
                height: 24,
                borderRadius: 6,
                fontSize: 11,
                fontWeight: 500,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: active ? (habit.color ?? 'var(--color-accent)') : 'var(--color-neutral-200)',
                color: active ? '#fff' : 'var(--color-neutral-500)',
                transition: 'all 0.12s',
              }}
            >
              {DAY_LABELS[i]}
            </button>
          )
        })}
      </div>

      <span style={{ fontSize: 11, color: 'var(--color-neutral-500)', width: 52, textAlign: 'right', flexShrink: 0 }}>
        {habit.frequency}
      </span>

      <button
        onClick={onDelete}
        className="opacity-0 group-hover:opacity-100 transition-opacity"
        style={{ fontSize: 11, color: 'var(--color-neutral-400)', background: 'none', border: 'none', cursor: 'pointer', width: 20 }}
        onMouseEnter={e => (e.currentTarget.style.color = '#ef4444')}
        onMouseLeave={e => (e.currentTarget.style.color = 'var(--color-neutral-400)')}
      >
        ✕
      </button>
    </div>
  )
}

function AddHabitForm({ onAdd, onCancel }: {
  onAdd: (form: AddForm) => void
  onCancel: () => void
}) {
  const [form, setForm] = useState<AddForm>(emptyForm())

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) return
    onAdd(form)
  }

  return (
    <form
      onSubmit={submit}
      style={{
        marginTop: 'var(--space-2)',
        padding: 'var(--space-3)',
        background: 'var(--color-bg)',
        borderRadius: 'var(--radius-md)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-3)',
      }}
    >
      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
        <input
          placeholder="Habit name"
          value={form.name}
          onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
          style={{ ...INPUT_STYLE, flex: 1 }}
          autoFocus
        />
        <input
          placeholder="🎯"
          value={form.icon}
          onChange={e => setForm(f => ({ ...f, icon: e.target.value }))}
          style={{ ...INPUT_STYLE, width: 52, textAlign: 'center' }}
          maxLength={2}
        />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
        <select
          value={form.frequency}
          onChange={e => setForm(f => ({ ...f, frequency: e.target.value as typeof FREQS[number] }))}
          style={INPUT_STYLE}
        >
          {FREQS.map(f => <option key={f}>{f}</option>)}
        </select>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          {SWATCHES.map(c => (
            <button
              key={c}
              type="button"
              onClick={() => setForm(f => ({ ...f, color: c }))}
              style={{
                width: 20,
                height: 20,
                borderRadius: '50%',
                backgroundColor: c,
                border: form.color === c ? '2px solid var(--color-text)' : '2px solid transparent',
                transform: form.color === c ? 'scale(1.25)' : 'scale(1)',
                cursor: 'pointer',
                transition: 'all 0.12s',
              }}
            />
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-2)', justifyContent: 'flex-end' }}>
        <button
          type="button"
          onClick={onCancel}
          style={{ fontSize: 13, color: 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 12px' }}
        >
          Cancel
        </button>
        <button
          type="submit"
          style={{ fontSize: 13, fontWeight: 600, padding: '7px 18px', borderRadius: 999, background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none', cursor: 'pointer' }}
        >
          Add habit
        </button>
      </div>
    </form>
  )
}

function Section({ title, habits, category, onToggleDay, onDelete, onAdd }: {
  title: string
  habits: Habit[]
  category: 'work' | 'personal'
  onToggleDay: (id: string, day: number) => void
  onDelete: (id: string) => void
  onAdd: (category: 'work' | 'personal', form: AddForm) => void
}) {
  const [adding, setAdding] = useState(false)
  const isWork = category === 'work'

  const headerStyle: React.CSSProperties = isWork
    ? { background: 'var(--color-accent-100)', color: 'var(--color-accent-800)' }
    : { background: 'var(--color-accent-2-100)', color: 'var(--color-accent-2-800)' }

  return (
    <div style={{
      background: 'var(--color-surface)',
      borderRadius: 'calc(var(--radius-lg) * 1.15)',
      boxShadow: 'var(--shadow-sm)',
      overflow: 'hidden',
    }}>
      {/* Section header */}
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
          + Add habit
        </button>
      </div>

      <div style={{ padding: 'var(--space-2)' }}>
        {/* Column headers */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '0 var(--space-3)', marginBottom: 4 }}>
          <span style={{ width: 24 }} />
          <span style={{ flex: 1, fontSize: 11, color: 'var(--color-neutral-500)' }}>Name</span>
          <div style={{ display: 'flex', gap: 2 }}>
            {DAY_LABELS.map((l, i) => (
              <span key={i} style={{ width: 24, textAlign: 'center', fontSize: 11, color: 'var(--color-neutral-500)' }}>{l}</span>
            ))}
          </div>
          <span style={{ fontSize: 11, color: 'var(--color-neutral-500)', width: 52, textAlign: 'right' }}>Freq</span>
          <span style={{ width: 20 }} />
        </div>

        {habits.length === 0 && !adding && (
          <p style={{ padding: 'var(--space-3)', fontSize: 13, color: 'var(--color-neutral-500)', fontStyle: 'italic', margin: 0 }}>
            No {title.toLowerCase()} habits yet
          </p>
        )}

        {habits.map(h => (
          <HabitRow
            key={h.id}
            habit={h}
            onToggleDay={day => onToggleDay(h.id, day)}
            onDelete={() => onDelete(h.id)}
          />
        ))}

        {adding && (
          <AddHabitForm
            onAdd={form => { onAdd(category, form); setAdding(false) }}
            onCancel={() => setAdding(false)}
          />
        )}
      </div>
    </div>
  )
}

export default function HabitsTab() {
  const { user } = useAuth()
  const [habits, setHabits] = useState<Habit[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => { if (user) fetchHabits() }, [user])

  async function fetchHabits() {
    const { data } = await supabase
      .from('habits')
      .select('*')
      .order('created_at', { ascending: true })
    setHabits(data ?? [])
    setLoading(false)
  }

  async function toggleDay(id: string, day: number) {
    const habit = habits.find(h => h.id === id)
    if (!habit) return
    const newDays = habit.days_of_week.includes(day)
      ? habit.days_of_week.filter(d => d !== day)
      : [...habit.days_of_week, day].sort((a, b) => a - b)
    setHabits(prev => prev.map(h => h.id === id ? { ...h, days_of_week: newDays } : h))
    await supabase.from('habits').update({ days_of_week: newDays }).eq('id', id)
  }

  async function deleteHabit(id: string) {
    if (!confirm('Delete this habit?')) return
    setHabits(prev => prev.filter(h => h.id !== id))
    await supabase.from('habits').delete().eq('id', id)
  }

  async function addHabit(category: 'work' | 'personal', form: AddForm) {
    if (!user) return
    const { data } = await supabase.from('habits').insert({
      user_id: user.id,
      name: form.name.trim(),
      frequency: form.frequency,
      color: form.color,
      icon: form.icon || null,
      category,
      days_of_week: category === 'work' ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6],
      is_active: true,
      target_count: 1,
    }).select().single()
    if (data) setHabits(prev => [...prev, data])
  }

  if (loading) return (
    <p style={{ padding: 'var(--space-8)', fontSize: 13, color: 'var(--color-neutral-500)' }}>Loading…</p>
  )

  const work = habits.filter(h => h.category === 'work')
  const personal = habits.filter(h => h.category === 'personal')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <Section title="Work" habits={work} category="work" onToggleDay={toggleDay} onDelete={deleteHabit} onAdd={addHabit} />
      <Section title="Personal" habits={personal} category="personal" onToggleDay={toggleDay} onDelete={deleteHabit} onAdd={addHabit} />
    </div>
  )
}
