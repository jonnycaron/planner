import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import type { Reminder, Task } from '../../types/database'

type ReminderWithTask = Reminder & { tasks: Pick<Task, 'title'> | null }

const INPUT_STYLE: React.CSSProperties = {
  fontSize: 13,
  padding: '7px 12px',
  borderRadius: 999,
  border: '1px solid var(--color-divider)',
  background: 'var(--color-bg)',
  color: 'var(--color-text)',
  outline: 'none',
  width: '100%',
  boxSizing: 'border-box',
}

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

  if (loading) return (
    <p style={{ padding: 'var(--space-8)', fontSize: 13, color: 'var(--color-neutral-500)' }}>Loading…</p>
  )

  return (
    <div style={{ maxWidth: 640 }}>
      {/* Section header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-4)' }}>
        <h2 style={{ margin: 0, fontSize: 15, fontFamily: 'var(--font-heading)', color: 'var(--color-text)', letterSpacing: '-0.01em' }}>
          Upcoming reminders
        </h2>
        <button
          onClick={() => setShowForm(s => !s)}
          style={{
            fontSize: 13,
            fontWeight: 600,
            padding: '7px 16px',
            borderRadius: 999,
            background: 'var(--color-accent)',
            color: 'var(--color-bg)',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          + Add reminder
        </button>
      </div>

      {/* Add form */}
      {showForm && (
        <form
          onSubmit={addReminder}
          style={{
            background: 'var(--color-surface)',
            borderRadius: 'calc(var(--radius-lg) * 1.15)',
            boxShadow: 'var(--shadow-sm)',
            padding: 'var(--space-4)',
            marginBottom: 'var(--space-4)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-3)',
          }}
        >
          <input
            autoFocus
            placeholder="Reminder title"
            value={form.title}
            onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
            style={INPUT_STYLE}
          />
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            <input
              type="datetime-local"
              required
              value={form.remind_at}
              onChange={e => setForm(f => ({ ...f, remind_at: e.target.value }))}
              style={{ ...INPUT_STYLE, flex: 1, minWidth: 160 }}
            />
            <select
              value={form.task_id}
              onChange={e => setForm(f => ({ ...f, task_id: e.target.value }))}
              style={{ ...INPUT_STYLE, flex: 1, minWidth: 140 }}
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
            style={{
              fontSize: 13,
              padding: '7px 12px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--color-divider)',
              background: 'var(--color-bg)',
              color: 'var(--color-text)',
              outline: 'none',
              resize: 'none',
              width: '100%',
              boxSizing: 'border-box',
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              style={{ fontSize: 13, color: 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 12px' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              style={{ fontSize: 13, fontWeight: 600, padding: '7px 18px', borderRadius: 999, background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none', cursor: 'pointer' }}
            >
              Save
            </button>
          </div>
        </form>
      )}

      {reminders.length === 0 && (
        <p style={{ fontSize: 13, color: 'var(--color-neutral-500)', fontStyle: 'italic', padding: 'var(--space-4) 0' }}>
          No upcoming reminders
        </p>
      )}

      {/* Reminder cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {reminders.map(r => {
          const isOverdue = new Date(r.remind_at) < new Date()
          return (
            <div
              key={r.id}
              style={{
                background: isOverdue ? 'var(--color-accent-100)' : 'var(--color-surface)',
                borderRadius: 'calc(var(--radius-lg) * 1.15)',
                boxShadow: 'var(--shadow-sm)',
                border: isOverdue ? '1px solid var(--color-accent-300)' : 'none',
                padding: 'var(--space-3) var(--space-4)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 'var(--space-3)',
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 14, fontWeight: 500, color: 'var(--color-text)' }}>{r.title}</p>
                {r.description && (
                  <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--color-neutral-600)' }}>{r.description}</p>
                )}
                {r.tasks && (
                  <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--color-accent)' }}>↳ {r.tasks.title}</p>
                )}
                <p style={{
                  margin: '4px 0 0',
                  fontSize: 11,
                  fontWeight: 500,
                  color: isOverdue ? 'var(--color-accent-700)' : 'var(--color-neutral-500)',
                }}>
                  {isOverdue ? '⚠ ' : ''}{formatDT(r.remind_at)}
                </p>
              </div>
              <button
                onClick={() => dismiss(r.id)}
                style={{
                  fontSize: 12,
                  color: 'var(--color-neutral-600)',
                  background: 'var(--color-bg)',
                  border: '1px solid var(--color-divider)',
                  borderRadius: 999,
                  padding: '4px 12px',
                  cursor: 'pointer',
                  flexShrink: 0,
                  transition: 'background 0.12s',
                }}
                onMouseEnter={e => (e.currentTarget.style.background = 'var(--color-neutral-200)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'var(--color-bg)')}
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
