import { useMemo } from 'react'

interface HeatmapProps {
  data: Map<string, number>
}

// Sage ramp — level 0 = empty placeholder, 1–4 = increasing activity
const LEVEL_COLOR = [
  'var(--color-neutral-200)',   // 0: no activity
  'var(--color-accent-2-200)', // 1: low
  'var(--color-accent-2-400)', // 2: moderate
  'var(--color-accent-2-600)', // 3: active
  'var(--color-accent-2-800)', // 4: very active
]

function level(count: number): number {
  if (count === 0) return 0
  if (count <= 3)  return 1
  if (count <= 8)  return 2
  if (count <= 15) return 3
  return 4
}

function isoDate(d: Date): string {
  return d.toISOString().split('T')[0]
}

// Aggregate daily data into 52 weekly buckets, oldest first (index 0 ≈ 1 year ago)
function buildWeeklyData(data: Map<string, number>) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const weeks: { startDate: string; count: number }[] = []

  for (let w = 51; w >= 0; w--) {
    const endDay = new Date(today)
    endDay.setDate(today.getDate() - w * 7)

    const startDay = new Date(endDay)
    startDay.setDate(endDay.getDate() - 6)

    let count = 0
    const cur = new Date(startDay)
    while (cur <= endDay) {
      count += data.get(isoDate(cur)) ?? 0
      cur.setDate(cur.getDate() + 1)
    }

    weeks.push({ startDate: isoDate(startDay), count })
  }

  return weeks
}

function monthAbbr(dateStr: string): string {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' })
}

function weekTooltip(startDate: string, count: number): string {
  const label = new Date(startDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  return `Week of ${label}: ${count} activit${count !== 1 ? 'ies' : 'y'}`
}

function HeatRow({ weeks, leftLabel, rightLabel }: {
  weeks: { startDate: string; count: number }[]
  leftLabel: string
  rightLabel: string
}) {
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontSize: 10, color: 'var(--color-neutral-400)', letterSpacing: '0.02em' }}>{leftLabel}</span>
        <span style={{ fontSize: 10, color: 'var(--color-neutral-400)', letterSpacing: '0.02em' }}>{rightLabel}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(26, 1fr)', gap: 2 }}>
        {weeks.map((w, i) => (
          <div
            key={i}
            title={weekTooltip(w.startDate, w.count)}
            style={{
              aspectRatio: '1',
              borderRadius: 3,
              background: LEVEL_COLOR[level(w.count)],
              minWidth: 0,
            }}
          />
        ))}
      </div>
    </div>
  )
}

export default function Heatmap({ data }: HeatmapProps) {
  const weeklyData = useMemo(() => buildWeeklyData(data), [data])

  const row1 = weeklyData.slice(0, 26)  // older half  (leftmost ≈ 1 year ago)
  const row2 = weeklyData.slice(26)     // recent half (rightmost = this week)

  return (
    <div>
      <HeatRow
        weeks={row1}
        leftLabel={monthAbbr(row1[0]?.startDate ?? '')}
        rightLabel={monthAbbr(row1[25]?.startDate ?? '')}
      />

      <div style={{ height: 'var(--space-3)' }} />

      <HeatRow
        weeks={row2}
        leftLabel={monthAbbr(row2[0]?.startDate ?? '')}
        rightLabel="This week"
      />

      {/* Legend */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'flex-end', marginTop: 'var(--space-4)' }}>
        <span style={{ fontSize: 10, color: 'var(--color-neutral-400)', marginRight: 2 }}>Less</span>
        {LEVEL_COLOR.map((c, i) => (
          <div key={i} style={{ width: 10, height: 10, borderRadius: 2, background: c, flexShrink: 0 }} />
        ))}
        <span style={{ fontSize: 10, color: 'var(--color-neutral-400)', marginLeft: 2 }}>More</span>
      </div>
    </div>
  )
}
