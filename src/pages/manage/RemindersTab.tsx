import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import type { Reminder, Task } from '../../types/database'

type ReminderWithTask = Reminder & { tasks: Pick<Task, 'title'> | null }

function formatDT(dt: string) {
  return new Date(dt).toLocaleString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

export default function RemindersTab() {
  const { user } = useAuth()
  const [reminders, setReminders] = useState<ReminderWithTask[]>([])
  const [tasks, setTasks] = useState<Pick<Task, 'id' | 'title'>[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ title: '', remind_at: '', task_id: '', description: '' })

  useEffect(() => { if (user) fetchAll() }, [user])

  async function fetchAll() {
    const [remRes, taskRes] = await Promise.all([
      supabase
        .from('reminders')
        .select('*, tasks(title)')
        .eq('is_sent', false)
        .order('remind_at', { ascending: true }),
      supabase
        .from('tasks')
        .select('id, title')
        .neq('status', 'done')
        .order('title'),
    ])
    setReminders((remRes.data ?? []) as ReminderWithTask[])
    setTasks((taskRes.data ?? []) as Pick<Task, 'id' | 'title'>[])
    setLoading(false)
  }

  async function dismiss(id: string) {
    setReminders(prev => prev.filter(r => r.id !== id))
    await supabase.from('reminders').update({ is_sent: true }).eq('id', id)
  }

  async function addReminder(e: FormEvent) {
    e.preventDefault()
    if (!form.title.trim() || !form.remind_at || !user) return
    const { data } = await supabase.from('reminders').insert({
      user_id: user.id,
      title: form.title.trim(),
      description: form.description || null,
      remind_at: new Date(form.remind_at).toISOString(),
      task_id: form.task_id || null,
    }).select('*, tasks(title)').single()
    if (data) setReminders(prev => [...prev, data as ReminderWithTask].sort(
      (a, b) => new Date(a.remind_at).getTime() - new Date(b.remind_at).getTime()
    ))
    setForm({ title: '', remind_at: '', task_id: '', description: '' })
    setShowForm(false)
  }

  if (loading) return <div className="p-8 text-slate-400">Loading…</div>

  return (
    <div className="max-w-2xl">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold text-slate-800">Upcoming reminders</h2>
        <button
          onClick={() => setShowForm(s => !s)}
          className="text-sm bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg"
        >
          + Add reminder
        </button>
      </div>

      {showForm && (
        <form onSubmit={addReminder} className="bg-white border border-slate-200 rounded-xl p-4 mb-4 space-y-3">
          <input
            autoFocus
            placeholder="Reminder title"
            value={form.title}
            onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
            className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <div className="flex gap-3">
            <input
              type="datetime-local"
              required
              value={form.remind_at}
              onChange={e => setForm(f => ({ ...f, remind_at: e.target.value }))}
              className="flex-1 text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <select
              value={form.task_id}
              onChange={e => setForm(f => ({ ...f, task_id: e.target.value }))}
              className="flex-1 text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">Link to task (optional)</option>
              {tasks.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
          </div>
          <textarea
            placeholder="Description (optional)"
            value={form.description}
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            rows={2}
            className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="text-sm text-slate-500 px-3 py-1.5">Cancel</button>
            <button type="submit" className="text-sm bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-1.5 rounded-lg">Save</button>
          </div>
        </form>
      )}

      {reminders.length === 0 && (
        <p className="text-sm text-slate-400 italic py-4">No upcoming reminders</p>
      )}

      <div className="space-y-2">
        {reminders.map(r => {
          const isOverdue = new Date(r.remind_at) < new Date()
          return (
            <div key={r.id} className={`bg-white border rounded-xl px-4 py-3 flex items-start gap-3 ${isOverdue ? 'border-amber-300 bg-amber-50' : 'border-slate-200'}`}>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-800">{r.title}</p>
                {r.description && <p className="text-xs text-slate-500 mt-0.5">{r.description}</p>}
                {r.tasks && <p className="text-xs text-indigo-600 mt-0.5">↳ {r.tasks.title}</p>}
                <p className={`text-xs mt-1 font-medium ${isOverdue ? 'text-amber-700' : 'text-slate-400'}`}>
                  {isOverdue ? '⚠ ' : ''}{formatDT(r.remind_at)}
                </p>
              </div>
              <button
                onClick={() => dismiss(r.id)}
                className="text-xs text-slate-400 hover:text-slate-600 border border-slate-200 px-2 py-1 rounded-lg shrink-0 hover:bg-slate-100"
              >
                Dismiss
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
