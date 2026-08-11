import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { generateReview } from '../lib/claude'

const API_KEY_SET = !!import.meta.env.VITE_ANTHROPIC_API_KEY

// ── Date helpers ──────────────────────────────────────────
function isoDate(d: Date) { return d.toISOString().split('T')[0] }

function getRange(type: 'year' | 'month' | 'quarter') {
  const now = new Date()
  if (type === 'year') {
    const s = new Date(now); s.setFullYear(now.getFullYear() - 1)
    return { start: isoDate(s), end: isoDate(now) }
  }
  if (type === 'month') {
    return {
      start: isoDate(new Date(now.getFullYear(), now.getMonth(), 1)),
      end: isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
    }
  }
  // quarter
  const q = Math.floor(now.getMonth() / 3)
  return {
    start: isoDate(new Date(now.getFullYear(), q * 3, 1)),
    end: isoDate(new Date(now.getFullYear(), q * 3 + 3, 0)),
  }
}

// ── Context builder ───────────────────────────────────────
async function buildContext(start: string, end: string): Promise<string> {
  const [tasksRes, goalsRes, journalRes] = await Promise.all([
    supabase
      .from('tasks')
      .select('title, category, completed_at, clients(name)')
      .eq('status', 'done')
      .not('completed_at', 'is', null)
      .gte('completed_at', start)
      .lte('completed_at', end)
      .order('completed_at', { ascending: false })
      .limit(50),
    supabase
      .from('goals')
      .select('title, category, status, goal_items(title, is_completed)')
      .order('updated_at', { ascending: false })
      .limit(20),
    supabase
      .from('journal_entries')
      .select('wins, challenges, skills_learned, growth_reflections, goals_hit, entry_date')
      .gte('entry_date', start)
      .lte('entry_date', end)
      .order('entry_date', { ascending: false })
      .limit(30),
  ])

  const tasks = tasksRes.data ?? []
  const goals = goalsRes.data ?? []
  const journal = journalRes.data ?? []

  const taskLines = tasks.map(t => {
    const client = (t.clients as { name: string } | null)?.name
    return `- ${t.title}${client ? ` (${client})` : ''} [${t.category}]`
  }).join('\n') || 'None recorded'

  const goalLines = goals.map(g => {
    const items = (g.goal_items ?? []) as { is_completed: boolean }[]
    const done = items.filter(i => i.is_completed).length
    return `- ${g.title} [${g.status}, ${done}/${items.length} milestones]`
  }).join('\n') || 'None recorded'

  const journalLines = journal.map(j =>
    [
      `[${j.entry_date}]`,
      j.wins            && `Wins: ${j.wins}`,
      j.challenges      && `Challenges: ${j.challenges}`,
      j.skills_learned  && `Skills: ${j.skills_learned}`,
      j.growth_reflections && `Growth: ${j.growth_reflections}`,
    ].filter(Boolean).join(' | ')
  ).join('\n') || 'None recorded'

  return `COMPLETED TASKS (${start} to ${end}):\n${taskLines}\n\nGOALS:\n${goalLines}\n\nJOURNAL HIGHLIGHTS:\n${journalLines}`
}

// ── Card definitions ──────────────────────────────────────
const CARDS = [
  {
    id: 'year',
    title: 'Year in Review',
    subtitle: () => `${new Date().getFullYear()}`,
    range: () => getRange('year'),
    prompt: (ctx: string) => `You are helping Jonny Caron, a senior UX designer/strategist, write a professional year-end review. Based on the data below, write a 3–4 paragraph year summary covering: key accomplishments, client work delivered, skills developed, and personal growth. Be specific and confident. Suitable for a performance review or LinkedIn post.

${ctx}

Write the year review:`,
  },
  {
    id: 'month',
    title: 'Month in Review',
    subtitle: () => new Date().toLocaleDateString('en', { month: 'long', year: 'numeric' }),
    range: () => getRange('month'),
    prompt: (ctx: string) => `Based on this month's work, write a concise monthly progress summary (2–3 paragraphs) covering: what was delivered, challenges navigated, and momentum going into next month.

${ctx}

Write the monthly review:`,
  },
  {
    id: 'quarter',
    title: 'Quarter in Review',
    subtitle: () => `Q${Math.floor(new Date().getMonth() / 3) + 1} ${new Date().getFullYear()}`,
    range: () => getRange('quarter'),
    prompt: (ctx: string) => `Based on this quarter's work, write a professional quarterly review (2–3 paragraphs) covering output, progress on goals, and priorities for next quarter.

${ctx}

Write the quarterly review:`,
  },
  {
    id: 'interview-accomplishments',
    title: 'Interview: Accomplishments',
    subtitle: () => 'Last 12 months',
    range: () => getRange('year'),
    prompt: (ctx: string) => `Based on the work data below, identify and write up 5 strong accomplishments for a senior UX designer job interview. Use the STAR method (Situation, Task, Action, Result). Be specific, confident, and quantitative where possible.

${ctx}

Write 5 STAR accomplishments:`,
  },
  {
    id: 'interview-challenge',
    title: 'Interview: Challenge',
    subtitle: () => 'Last 12 months',
    range: () => getRange('year'),
    prompt: (ctx: string) => `Based on the challenges and growth logged below, write one strong "biggest challenge" interview answer using the STAR method. Show resilience, problem-solving, and the outcome.

${ctx}

Write the challenge answer:`,
  },
  {
    id: 'interview-growth',
    title: 'Interview: Growth',
    subtitle: () => 'Last 12 months',
    range: () => getRange('year'),
    prompt: (ctx: string) => `Based on the skills and growth reflections below, write a compelling "professional development" interview answer covering what was learned, how it was applied, and the impact on work quality.

${ctx}

Write the growth answer:`,
  },
]

// ── Individual card ───────────────────────────────────────
function ReviewCard({ card }: { card: typeof CARDS[number] }) {
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function generate() {
    setLoading(true)
    setError(null)
    try {
      const range = card.range()
      const ctx = await buildContext(range.start, range.end)
      const text = await generateReview(card.prompt(ctx))
      setContent(text)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error')
    }
    setLoading(false)
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 flex flex-col overflow-hidden">
      {/* Card header */}
      <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-900 text-sm">{card.title}</h3>
          <p className="text-xs text-slate-400 mt-0.5">{card.subtitle()}</p>
        </div>
        <button
          onClick={generate}
          disabled={loading || !API_KEY_SET}
          className="shrink-0 text-xs bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg transition-colors"
        >
          {loading ? 'Generating…' : content ? 'Regenerate' : 'Generate'}
        </button>
      </div>

      {/* Card body */}
      <div className="flex-1 px-5 py-4 min-h-32">
        {loading && (
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <svg className="animate-spin h-4 w-4 text-indigo-500" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
            </svg>
            Pulling data and generating…
          </div>
        )}
        {error && (
          <p className="text-sm text-red-600 bg-red-50 rounded-lg p-3">{error}</p>
        )}
        {!loading && !error && content && (
          <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{content}</p>
        )}
        {!loading && !error && !content && (
          <p className="text-sm text-slate-400 italic">
            {API_KEY_SET ? 'Click Generate to create this review' : 'Add VITE_ANTHROPIC_API_KEY to .env.local to enable'}
          </p>
        )}
      </div>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────
export default function Review360() {
  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="flex items-end justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">360 Review</h1>
          <p className="text-sm text-slate-500 mt-0.5">AI-generated reviews from your tasks, goals and journal</p>
        </div>
      </div>

      {!API_KEY_SET && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-4 mb-6 text-sm text-amber-800">
          <strong>Claude API key not set.</strong> Add <code className="font-mono bg-amber-100 px-1 rounded">VITE_ANTHROPIC_API_KEY=sk-ant-…</code> to your <code className="font-mono bg-amber-100 px-1 rounded">.env.local</code> file and restart the dev server.
        </div>
      )}

      <div className="grid grid-cols-2 gap-5">
        {CARDS.map(card => <ReviewCard key={card.id} card={card} />)}
      </div>
    </div>
  )
}
