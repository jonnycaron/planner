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

function HabitRow({ habit, onToggleDay, onDelete }: {
  habit: Habit
  onToggleDay: (day: number) => void
  onDelete: () => void
}) {
  return (
    <div className="flex items-center gap-3 py-2 px-3 rounded-lg hover:bg-slate-50 group">
      <span className="text-lg w-6 text-center shrink-0">{habit.icon ?? '•'}</span>
      <span className="flex-1 text-sm text-slate-800 truncate" title={habit.name}>{habit.name}</span>

      {/* Day grid */}
      <div className="flex gap-0.5 shrink-0">
        {DAY_ORDER.map((day, i) => {
          const active = habit.days_of_week.includes(day)
          return (
            <button
              key={day}
              onClick={() => onToggleDay(day)}
              title={['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][day]}
              className={`w-6 h-6 rounded text-xs font-medium transition-colors ${
                active
                  ? 'text-white'
                  : 'bg-slate-100 text-slate-400 hover:bg-slate-200'
              }`}
              style={active ? { backgroundColor: habit.color ?? '#6366f1' } : {}}
            >
              {DAY_LABELS[i]}
            </button>
          )
        })}
      </div>

      <span className="text-xs text-slate-400 w-14 text-right shrink-0">{habit.frequency}</span>

      <button
        onClick={onDelete}
        className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 text-xs transition-opacity ml-1"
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
    <form onSubmit={submit} className="mt-2 p-3 bg-slate-50 rounded-lg space-y-3">
      <div className="flex gap-2">
        <input
          placeholder="Habit name"
          value={form.name}
          onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
          className="flex-1 text-sm px-2 py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          autoFocus
        />
        <input
          placeholder="Icon"
          value={form.icon}
          onChange={e => setForm(f => ({ ...f, icon: e.target.value }))}
          className="w-14 text-sm px-2 py-1.5 rounded border border-slate-300 text-center focus:outline-none focus:ring-2 focus:ring-indigo-500"
          maxLength={2}
        />
      </div>
      <div className="flex items-center gap-3">
        <select
          value={form.frequency}
          onChange={e => setForm(f => ({ ...f, frequency: e.target.value as typeof FREQS[number] }))}
          className="text-sm px-2 py-1.5 rounded border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          {FREQS.map(f => <option key={f}>{f}</option>)}
        </select>
        <div className="flex gap-1">
          {SWATCHES.map(c => (
            <button
              key={c}
              type="button"
              onClick={() => setForm(f => ({ ...f, color: c }))}
              className={`w-5 h-5 rounded-full border-2 transition-transform ${form.color === c ? 'scale-125 border-slate-600' : 'border-transparent'}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={onCancel} className="text-sm text-slate-500 hover:text-slate-700 px-3 py-1.5">Cancel</button>
        <button type="submit" className="text-sm bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg">Add habit</button>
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
  const accentClass = category === 'work' ? 'bg-indigo-50 text-indigo-900' : 'bg-violet-50 text-violet-900'

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className={`px-5 py-4 border-b border-slate-100 ${accentClass} flex items-center justify-between`}>
        <h2 className="font-semibold text-base">{title}</h2>
        <button onClick={() => setAdding(true)} className="text-xs font-medium opacity-70 hover:opacity-100">+ Add habit</button>
      </div>
      <div className="px-2 py-2">
        {/* Column headers */}
        <div className="flex items-center gap-3 px-3 mb-1">
          <span className="w-6" />
          <span className="flex-1 text-xs text-slate-400">Name</span>
          <div className="flex gap-0.5">
            {DAY_LABELS.map((l, i) => (
              <span key={i} className="w-6 text-center text-xs text-slate-400">{l}</span>
            ))}
          </div>
          <span className="text-xs text-slate-400 w-14 text-right">Freq</span>
          <span className="w-5" />
        </div>
        {habits.length === 0 && !adding && (
          <p className="px-3 py-3 text-sm text-slate-400 italic">No {title.toLowerCase()} habits yet</p>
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

  if (loading) return <div className="p-8 text-slate-400">Loading…</div>

  const work = habits.filter(h => h.category === 'work')
  const personal = habits.filter(h => h.category === 'personal')

  return (
    <div className="space-y-5">
      <Section title="Work" habits={work} category="work" onToggleDay={toggleDay} onDelete={deleteHabit} onAdd={addHabit} />
      <Section title="Personal" habits={personal} category="personal" onToggleDay={toggleDay} onDelete={deleteHabit} onAdd={addHabit} />
    </div>
  )
}
