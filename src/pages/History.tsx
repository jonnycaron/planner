import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { Task, Client } from '../types/database'
import Heatmap from '../components/Heatmap'

type CompletedTask = Task & { clients: Pick<Client, 'name'> | null }

const NOW             = new Date()
const YEAR_AGO        = new Date(NOW); YEAR_AGO.setFullYear(NOW.getFullYear() - 1)
const MONTH_START     = new Date(NOW.getFullYear(), NOW.getMonth(), 1)
const CURRENT_MONTH_KEY = NOW.toISOString().slice(0, 7) // "YYYY-MM"

function isoDate(d: Date) { return d.toISOString().split('T')[0] }

function monthLabel(key: string) {
  const [y, m] = key.split('-')
  return new Date(+y, +m - 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

function StatCard({ value, label, sub }: { value: string | number; label: string; sub?: string }) {
  return (
    <div style={{
      background: 'var(--color-surface)',
      borderRadius: 'calc(var(--radius-lg) * 1.15)',
      boxShadow: 'var(--shadow-sm)',
      padding: 'var(--space-4)',
    }}>
      <p style={{ margin: 0, fontSize: 26, fontFamily: 'var(--font-heading)', fontWeight: 400, color: 'var(--color-text)', letterSpacing: '-0.02em', lineHeight: 1 }}>
        {value}
      </p>
      <p style={{ margin: '4px 0 0', fontSize: 12, fontWeight: 600, color: 'var(--color-text)' }}>{label}</p>
      {sub && <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--color-neutral-500)' }}>{sub}</p>}
    </div>
  )
}

export default function History() {
  const { user } = useAuth()
  const [heatmapData, setHeatmapData]       = useState<Map<string, number>>(new Map())
  const [completedTasks, setCompletedTasks] = useState<CompletedTask[]>([])
  const [stats, setStats]                   = useState({ total: 0, thisMonth: 0, workPct: 0, habitLogs: 0 })
  const [loading, setLoading]               = useState(true)
  const [openMonths, setOpenMonths]         = useState<Set<string>>(new Set([CURRENT_MONTH_KEY]))

  useEffect(() => { if (user) fetchAll() }, [user])

  async function fetchAll() {
    const yearAgoStr    = isoDate(YEAR_AGO)
    const monthStartStr = isoDate(MONTH_START)

    const [tasksRes, logsRes, totalRes, monthRes] = await Promise.all([
      supabase
        .from('tasks')
        .select('*, clients(name)')
        .eq('status', 'done')
        .not('completed_at', 'is', null)
        .gte('completed_at', yearAgoStr)
        .order('completed_at', { ascending: false })
        .limit(200),
      supabase
        .from('habit_logs')
        .select('completed_at')
        .gte('completed_at', yearAgoStr),
      supabase
        .from('tasks')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'done'),
      supabase
        .from('tasks')
        .select('category', { count: 'exact' })
        .eq('status', 'done')
        .gte('completed_at', monthStartStr),
    ])

    const tasks = (tasksRes.data ?? []) as CompletedTask[]
    const logs  = logsRes.data ?? []

    const map = new Map<string, number>()
    tasks.forEach(t => {
      if (t.completed_at) {
        const d = t.completed_at.split('T')[0]
        map.set(d, (map.get(d) ?? 0) + 1)
      }
    })
    logs.forEach(l => {
      map.set(l.completed_at, (map.get(l.completed_at) ?? 0) + 1)
    })

    const monthTasks = monthRes.data ?? []
    const workCount  = monthTasks.filter(t => t.category === 'work').length
    const workPct    = monthTasks.length > 0 ? Math.round((workCount / monthTasks.length) * 100) : 0
    const monthHabits = logs.filter(l => l.completed_at >= monthStartStr).length

    setHeatmapData(map)
    setCompletedTasks(tasks)
    setStats({ total: totalRes.count ?? 0, thisMonth: monthTasks.length, workPct, habitLogs: monthHabits })
    setLoading(false)
  }

  function toggleMonth(key: string) {
    setOpenMonths(prev => {
      const s = new Set(prev)
      s.has(key) ? s.delete(key) : s.add(key)
      return s
    })
  }

  // Group tasks by month, most-recent-first
  const groups = new Map<string, CompletedTask[]>()
  for (const t of completedTasks) {
    if (!t.completed_at) continue
    const key = t.completed_at.slice(0, 7)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(t)
  }
  const sortedMonths = [...groups.keys()].sort((a, b) => b.localeCompare(a))

  if (loading) return (
    <p style={{ padding: 'var(--space-8)', fontSize: 13, color: 'var(--color-neutral-500)' }}>Loading…</p>
  )

  return (
    <div style={{ maxWidth: 680, margin: '0 auto', padding: 'var(--space-6) var(--space-4) var(--space-8)' }}>

      {/* Page header */}
      <div style={{ marginBottom: 'var(--space-5)' }}>
        <h1 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 28, fontWeight: 400, color: 'var(--color-text)', letterSpacing: '-0.02em', lineHeight: 1.2 }}>
          The busy weeks don't get to write the whole story.
        </h1>
        <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--color-neutral-500)', lineHeight: 1.5 }}>
          A year of honest work, including the quiet stretches.
        </p>
      </div>

      {/* Activity heat grid */}
      <div style={{
        background: 'var(--color-surface)',
        borderRadius: 'calc(var(--radius-lg) * 1.15)',
        boxShadow: 'var(--shadow-sm)',
        padding: 'var(--space-4)',
        marginBottom: 'var(--space-4)',
      }}>
        <h2 style={{ margin: '0 0 var(--space-4)', fontSize: 13, fontWeight: 600, color: 'var(--color-text)', letterSpacing: '0.01em' }}>
          Activity — last 52 weeks
        </h2>
        <Heatmap data={heatmapData} />
      </div>

      {/* Stats — 2×2 grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-2)', marginBottom: 'var(--space-4)' }}>
        <StatCard value={stats.total}         label="Tasks completed"      sub="all time"   />
        <StatCard value={stats.thisMonth}     label="Completed this month"                  />
        <StatCard value={`${stats.workPct}%`} label="Work tasks"           sub="this month" />
        <StatCard value={stats.habitLogs}     label="Habit completions"    sub="this month" />
      </div>

      {/* Completed tasks — accordion by month */}
      <div style={{
        background: 'var(--color-surface)',
        borderRadius: 'calc(var(--radius-lg) * 1.15)',
        boxShadow: 'var(--shadow-sm)',
        overflow: 'hidden',
      }}>
        <div style={{ padding: 'var(--space-3) var(--space-4)', borderBottom: '1px solid var(--color-divider)' }}>
          <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>Completed tasks</h2>
        </div>

        {completedTasks.length === 0 ? (
          <p style={{ padding: 'var(--space-4) var(--space-5)', fontSize: 13, color: 'var(--color-neutral-500)', fontStyle: 'italic', margin: 0 }}>
            No completed tasks tracked yet. Start checking off tasks to see them here.
          </p>
        ) : (
          <div>
            {sortedMonths.map((monthKey, mi) => {
              const tasks     = groups.get(monthKey)!
              const isOpen    = openMonths.has(monthKey)
              const isCurrent = monthKey === CURRENT_MONTH_KEY

              return (
                <div key={monthKey} style={{ borderTop: mi === 0 ? 'none' : '1px solid var(--color-divider)' }}>

                  {/* Month header */}
                  <button
                    onClick={() => toggleMonth(monthKey)}
                    className="hover:bg-organic-neutral-100 transition-colors"
                    style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--space-3) var(--space-4)', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span style={{ fontSize: 14, fontWeight: 600, color: isCurrent ? 'var(--color-accent)' : 'var(--color-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {isCurrent ? 'This month' : monthLabel(monthKey)}
                      </span>
                      <span style={{ fontSize: 12, color: 'var(--color-neutral-500)', flexShrink: 0 }}>
                        {tasks.length} task{tasks.length !== 1 ? 's' : ''}
                      </span>
                    </div>
                    <svg
                      style={{ width: 16, height: 16, color: 'var(--color-neutral-400)', flexShrink: 0, marginLeft: 8, transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
                      viewBox="0 0 20 20"
                      fill="currentColor"
                    >
                      <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.09 1.03l-4.25 4.5a.75.75 0 01-1.09 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
                    </svg>
                  </button>

                  {/* Task rows */}
                  {isOpen && (
                    <div>
                      {tasks.map(t => (
                        <div
                          key={t.id}
                          style={{
                            borderTop: '1px solid var(--color-divider)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: 'var(--space-3) var(--space-4)',
                            background: 'var(--color-bg)',
                          }}
                        >
                          <span
                            className={t.category === 'work'
                              ? 'bg-organic-accent-100 text-organic-accent-800'
                              : 'bg-organic-accent-2-100 text-organic-accent-2-800'}
                            style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, fontWeight: 600, flexShrink: 0 }}
                          >
                            {t.category}
                          </span>
                          <span style={{ flex: 1, fontSize: 13, color: 'var(--color-neutral-600)', textDecoration: 'line-through', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {t.title}
                          </span>
                          {t.clients && (
                            <span style={{ fontSize: 12, color: 'var(--color-neutral-400)', flexShrink: 0 }}>
                              {t.clients.name}
                            </span>
                          )}
                          <span style={{ fontSize: 12, color: 'var(--color-neutral-400)', flexShrink: 0 }}>
                            {t.completed_at
                              ? new Date(t.completed_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
                              : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
