import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { Task, Client } from '../types/database'
import Heatmap from '../components/Heatmap'

type CompletedTask = Task & { clients: Pick<Client, 'name'> | null }

const NOW = new Date()
const YEAR_AGO = new Date(NOW)
YEAR_AGO.setFullYear(NOW.getFullYear() - 1)
const MONTH_START = new Date(NOW.getFullYear(), NOW.getMonth(), 1)

function StatCard({ value, label, sub }: { value: string | number; label: string; sub?: string }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 px-5 py-4">
      <p className="text-3xl font-bold text-slate-900">{value}</p>
      <p className="text-sm font-medium text-slate-600 mt-0.5">{label}</p>
      {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
    </div>
  )
}

export default function History() {
  const { user } = useAuth()
  const [heatmapData, setHeatmapData] = useState<Map<string, number>>(new Map())
  const [completedTasks, setCompletedTasks] = useState<CompletedTask[]>([])
  const [stats, setStats] = useState({ total: 0, thisMonth: 0, workPct: 0, habitLogs: 0 })
  const [loading, setLoading] = useState(true)

  useEffect(() => { if (user) fetchAll() }, [user])

  async function fetchAll() {
    const yearAgoStr = YEAR_AGO.toISOString().split('T')[0]
    const monthStartStr = MONTH_START.toISOString().split('T')[0]

    const [tasksRes, logsRes, totalRes, monthRes] = await Promise.all([
      supabase
        .from('tasks')
        .select('*, clients(name)')
        .eq('status', 'done')
        .not('completed_at', 'is', null)
        .gte('completed_at', yearAgoStr)
        .order('completed_at', { ascending: false })
        .limit(50),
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

    // Build heatmap data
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
    setStats({
      total:     totalRes.count ?? 0,
      thisMonth: monthTasks.length,
      workPct,
      habitLogs: monthHabits,
    })
    setLoading(false)
  }

  if (loading) return <div className="p-8 text-slate-400">Loading…</div>

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold text-slate-900 mb-6">History</h1>

      {/* Stats row */}
      <div className="grid grid-cols-4 gap-4 mb-8">
        <StatCard value={stats.total}     label="Tasks completed"    sub="all time"   />
        <StatCard value={stats.thisMonth} label="Completed this month" />
        <StatCard value={`${stats.workPct}%`} label="Work tasks" sub="this month" />
        <StatCard value={stats.habitLogs} label="Habit completions" sub="this month" />
      </div>

      {/* Heatmap */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 mb-8">
        <h2 className="text-sm font-semibold text-slate-700 mb-4">Activity — last 52 weeks</h2>
        <Heatmap data={heatmapData} />
      </div>

      {/* Completed task list */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-semibold text-slate-700">Recently completed tasks</h2>
        </div>
        {completedTasks.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-400 italic">No completed tasks tracked yet. Start checking off tasks to see them here.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {completedTasks.map(t => (
              <div key={t.id} className="flex items-center gap-3 px-5 py-3">
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${
                  t.category === 'work' ? 'bg-indigo-100 text-indigo-700' : 'bg-violet-100 text-violet-700'
                }`}>{t.category}</span>
                <span className="flex-1 text-sm text-slate-700 line-through">{t.title}</span>
                {t.clients && <span className="text-xs text-slate-400 shrink-0">{t.clients.name}</span>}
                <span className="text-xs text-slate-400 shrink-0">
                  {t.completed_at ? new Date(t.completed_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
