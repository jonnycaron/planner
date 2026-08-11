import { useMemo } from 'react'

interface HeatmapProps {
  data: Map<string, number>
}

const COLORS = ['bg-slate-100', 'bg-indigo-200', 'bg-indigo-400', 'bg-indigo-600', 'bg-indigo-800']
const DAY_INITIALS = ['M', '', 'W', '', 'F', '', 'S']

function level(count: number) {
  if (count === 0) return 0
  if (count <= 2) return 1
  if (count <= 4) return 2
  if (count <= 6) return 3
  return 4
}

function toISO(d: Date) {
  return d.toISOString().split('T')[0]
}

export default function Heatmap({ data }: HeatmapProps) {
  const { weeks, monthLabels } = useMemo(() => {
    const today = new Date()
    const start = new Date(today)
    start.setDate(today.getDate() - 364)
    // Align to Monday
    const dow = start.getDay()
    const shift = dow === 0 ? 6 : dow - 1
    start.setDate(start.getDate() - shift)

    const weeks: (Date | null)[][] = []
    const monthLabels: { label: string; col: number }[] = []
    const cursor = new Date(start)
    let lastMonth = -1

    while (cursor <= today) {
      const week: (Date | null)[] = []
      for (let d = 0; d < 7; d++) {
        if (cursor > today) {
          week.push(null)
        } else {
          const dt = new Date(cursor)
          week.push(dt)
          if (dt.getMonth() !== lastMonth) {
            monthLabels.push({ label: dt.toLocaleDateString('en', { month: 'short' }), col: weeks.length })
            lastMonth = dt.getMonth()
          }
        }
        cursor.setDate(cursor.getDate() + 1)
      }
      weeks.push(week)
    }

    return { weeks, monthLabels }
  }, [])

  return (
    <div className="overflow-x-auto">
      {/* Month labels */}
      <div className="relative h-5 mb-1 ml-7">
        {monthLabels.map(({ label, col }) => (
          <span
            key={`${label}-${col}`}
            className="absolute text-xs text-slate-400"
            style={{ left: col * 14 }}
          >
            {label}
          </span>
        ))}
      </div>

      <div className="flex gap-0.5">
        {/* Day labels */}
        <div className="flex flex-col gap-0.5 mr-1 shrink-0">
          {DAY_INITIALS.map((d, i) => (
            <div key={i} className="w-3 h-3 flex items-center justify-center" style={{ fontSize: 8 }}>
              <span className="text-slate-400">{d}</span>
            </div>
          ))}
        </div>

        {/* Grid */}
        {weeks.map((week, wi) => (
          <div key={wi} className="flex flex-col gap-0.5">
            {week.map((date, di) => {
              if (!date) return <div key={di} className="w-3 h-3" />
              const key = toISO(date)
              const count = data.get(key) ?? 0
              return (
                <div
                  key={di}
                  title={`${key}: ${count} completion${count !== 1 ? 's' : ''}`}
                  className={`w-3 h-3 rounded-sm cursor-default ${COLORS[level(count)]}`}
                />
              )
            })}
          </div>
        ))}
      </div>

      {/* Legend */}
      <div className="flex items-center gap-1 mt-3 justify-end">
        <span className="text-xs text-slate-400 mr-1">Less</span>
        {COLORS.map((c, i) => <div key={i} className={`w-3 h-3 rounded-sm ${c}`} />)}
        <span className="text-xs text-slate-400 ml-1">More</span>
      </div>
    </div>
  )
}
