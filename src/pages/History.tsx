import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { Task, Client } from '../types/database'
import Heatmap from '../components/Heatmap'

type CompletedTask = Task & { clients: Pick<Client, 'name'> | null }

const NOW        = new Date()
const YEAR_AGO   = new Date(NOW); YEAR_AGO.setFullYear(NOW.getFullYear() - 1)
const MONTH_START = new Date(NOW.getFullYear(), NOW.getMonth(), 1)
const CURRENT_MONTH_KEY = NOW.toISOString().slice(0, 7) // "YYYY-MM"

function isoDate(d: Date) { return d.toISOString().split('T')[0] }

function monthLabel(key: string) {
  const [y, m] = key.split('-')
  return new Date(+y, +m - 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

function StatCard({ value, label, sub }: { value: string | number; label: string; sub?: string }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 px-4 md:px-5 py-4">
      <p className="text-2xl md:text-3xl font-bold text-slate-900">{value}</p>
      <p className="text-xs md:text-sm font-medium text-slate-600 mt-0.5">{label}</p>
      {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
    </div>
  )
}

export default function History() {
  const { user } = useAuth()
  const [heatmapData, setHeatmapData]     = useState<Map<string, number>>(new Map())
  const [completedTasks, setCompletedTasks] = useState<CompletedTask[]>([])
  const [stats, setStats]                 = useState({ total: 0, thisMonth: 0, workPct: 0, habitLogs: 0 })
  const [loading, setLoading]             = useState(true)
  const [openMonths, setOpenMonths]       = useState<Set<string>>(new Set([CURRENT_MONTH_KEY]))

  useEffect(() => { if (user) fetchAll() }, [user])

  async function fetchAll() {
    const yearAgoStr   = isoDate(YEAR_AGO)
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

  if (loading) return <div className="p-8 text-slate-400">Loading…</div>

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold text-slate-900 mb-5 md:mb-6">History</h1>

      {/* Stats row — 2 cols mobile, 4 cols desktop */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 mb-6 md:mb-8">
        <StatCard value={stats.total}            label="Tasks completed"     sub="all time"    />
        <StatCard value={stats.thisMonth}        label="Completed this month"                  />
        <StatCard value={`${stats.workPct}%`}    label="Work tasks"          sub="this month"  />
        <StatCard value={stats.habitLogs}        label="Habit completions"   sub="this month"  />
      </div>

      {/* Heatmap — horizontally scrollable on mobile */}
      <div className="bg-white rounded-2xl border border-slate-200 px-4 md:px-6 py-4 md:py-6 mb-6 md:mb-8">
        <h2 className="text-sm font-semibold text-slate-700 mb-4">Activity — last 52 weeks</h2>
        <div className="overflow-x-auto">
          <Heatmap data={heatmapData} />
        </div>
      </div>

      {/* Completed tasks — accordion by month */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 md:px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-semibold text-slate-700">Completed tasks</h2>
        </div>

        {completedTasks.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-400 italic">
            No completed tasks tracked yet. Start checking off tasks to see them here.
          </p>
        ) : (
          <div>
            {sortedMonths.map(monthKey => {
              const tasks  = groups.get(monthKey)!
              const isOpen = openMonths.has(monthKey)
              const isCurrent = monthKey === CURRENT_MONTH_KEY

              return (
                <div key={monthKey} className="border-t border-slate-100 first:border-t-0">
                  {/* Month header */}
                  <button
                    onClick={() => toggleMonth(monthKey)}
                    className="w-full flex items-center justify-between px-4 md:px-5 py-3 hover:bg-slate-50 transition-colors text-left"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-semibold text-slate-700 truncate">
                        {isCurrent ? 'This month' : monthLabel(monthKey)}
                      </span>
                      <span className="text-xs text-slate-400 shrink-0">
                        {tasks.length} task{tasks.length !== 1 ? 's' : ''}
                      </span>
                    </div>
                    <svg
                      className={`w-4 h-4 text-slate-400 shrink-0 ml-2 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                      viewBox="0 0 20 20"
                      fill="currentColor"
                    >
                      <path
                        fillRule="evenodd"
                        d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.09 1.03l-4.25 4.5a.75.75 0 01-1.09 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </button>

                  {/* Task rows */}
                  {isOpen && (
                    <div className="divide-y divide-slate-50">
                      {tasks.map(t => (
                        <div key={t.id} className="flex items-center gap-2 md:gap-3 px-4 md:px-5 py-3 bg-slate-50/40">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${
                            t.category === 'work'
                              ? 'bg-indigo-100 text-indigo-700'
                              : 'bg-violet-100 text-violet-700'
                          }`}>
                            {t.category}
                          </span>
                          <span className="flex-1 text-sm text-slate-600 line-through min-w-0 break-words">
                            {t.title}
                          </span>
                          {t.clients && (
                            <span className="text-xs text-slate-400 shrink-0 hidden sm:inline">
                              {t.clients.name}
                            </span>
                          )}
                          <span className="text-xs text-slate-400 shrink-0">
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
