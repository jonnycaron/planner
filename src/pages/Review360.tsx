import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { generateReview } from '../lib/claude'

const API_KEY_SET = !!import.meta.env.VITE_ANTHROPIC_API_KEY

// ── Helpers ────────────────────────────────────────────────────────
function isoDate(d: Date) { return d.toISOString().split('T')[0] }

// Hard-cap any free-text field before sending to the model.
// Journal entries can be thousands of words — without truncation a single
// entry can exceed the per-message context limit.
function trunc(s: string | null | undefined, n = 150): string {
  if (!s) return ''
  return s.length > n ? s.slice(0, n - 1) + '…' : s
}

// ── Date range helpers ─────────────────────────────────────────────
function getRange(type: 'year' | 'month' | 'quarter') {
  const now = new Date()
  if (type === 'year') {
    const s = new Date(now); s.setFullYear(now.getFullYear() - 1)
    return { start: isoDate(s), end: isoDate(now) }
  }
  if (type === 'month') {
    return {
      start: isoDate(new Date(now.getFullYear(), now.getMonth(), 1)),
      end:   isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
    }
  }
  const q = Math.floor(now.getMonth() / 3)
  return {
    start: isoDate(new Date(now.getFullYear(), q * 3, 1)),
    end:   isoDate(new Date(now.getFullYear(), q * 3 + 3, 0)),
  }
}

function getWeekRange() {
  const now = new Date()
  const day = now.getDay()
  const monday = new Date(now)
  monday.setDate(now.getDate() - (day === 0 ? 6 : day - 1))
  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 6)
  return { start: isoDate(monday), end: isoDate(sunday) }
}

function shortDate(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

// ── Context builders ───────────────────────────────────────────────

// Core builder used by month / quarter / year / interview cards.
// Pulls tasks, client events, goals, habits, and journal — all truncated
// so the prompt stays well under 200k tokens even with verbose journal entries.
async function buildContext(start: string, end: string): Promise<string> {
  const [
    tasksRes,
    eventsRes,
    goalsRes,
    journalRes,
    habitsRes,
    logsRes,
  ] = await Promise.all([
    // Completed tasks in range, with client name
    supabase.from('tasks')
      .select('title, category, priority, clients(name)')
      .eq('status', 'done')
      .not('completed_at', 'is', null)
      .gte('completed_at', start)
      .lte('completed_at', end)
      .order('completed_at', { ascending: false })
      .limit(25),

    // Client-facing events in range — sales calls, milestones, updates
    supabase.from('client_events')
      .select('event_type, title, notes, event_date, clients(name)')
      .gte('event_date', start)
      .lte('event_date', end)
      .order('event_date', { ascending: false })
      .limit(15),

    // Goals — only fetch is_completed from items (titles add payload without value)
    supabase.from('goals')
      .select('title, category, status, goal_items(is_completed)')
      .order('updated_at', { ascending: false })
      .limit(12),

    // Journal entries — capped at 20; free-text truncated in JS below
    supabase.from('journal_entries')
      .select('wins, challenges, skills_learned, growth_reflections, goals_hit, entry_date, mood')
      .gte('entry_date', start)
      .lte('entry_date', end)
      .order('entry_date', { ascending: false })
      .limit(20),

    // Habits metadata (needed to join against logs)
    supabase.from('habits')
      .select('id, name, category')
      .eq('is_active', true),

    // Habit completion log for the period
    supabase.from('habit_logs')
      .select('habit_id, completed_at')
      .gte('completed_at', start)
      .lte('completed_at', end),
  ])

  const tasks   = tasksRes.data   ?? []
  const events  = eventsRes.data  ?? []
  const goals   = goalsRes.data   ?? []
  const journal = journalRes.data ?? []
  const habits  = habitsRes.data  ?? []
  const logs    = logsRes.data    ?? []

  const taskLines = tasks.length
    ? tasks.map(t => {
        const client = (t.clients as { name: string } | null)?.name
        return `- [${t.category}/${t.priority}] ${t.title}${client ? ` · ${client}` : ''}`
      }).join('\n')
    : 'None recorded'

  const eventLines = events.length
    ? events.map(ev => {
        const client = (ev.clients as { name: string } | null)?.name
        const note   = trunc(ev.notes, 100)
        return `- [${ev.event_date}] ${ev.event_type}: ${ev.title}${client ? ` · ${client}` : ''}${note ? ` — ${note}` : ''}`
      }).join('\n')
    : 'None recorded'

  const goalLines = goals.length
    ? goals.map(g => {
        const items = (g.goal_items ?? []) as { is_completed: boolean }[]
        const done  = items.filter(i => i.is_completed).length
        return `- [${g.category ?? 'general'}] ${g.title} (${g.status}, ${done}/${items.length} milestones)`
      }).join('\n')
    : 'None recorded'

  const habitLines = habits.length
    ? habits.map(h => {
        const n = logs.filter(l => l.habit_id === h.id).length
        return `- [${h.category}] ${h.name}: ${n} completions in period`
      }).join('\n')
    : 'No habits tracked'

  // Journal: truncate every field hard at 150 chars to prevent prompt overflow
  const journalLines = journal.length
    ? journal.map(j => [
        `[${j.entry_date}]${j.mood ? ` (${j.mood})` : ''}`,
        j.wins             && `W: ${trunc(j.wins)}`,
        j.challenges       && `C: ${trunc(j.challenges)}`,
        j.skills_learned   && `S: ${trunc(j.skills_learned)}`,
        j.growth_reflections && `G: ${trunc(j.growth_reflections)}`,
        j.goals_hit        && `Goals: ${trunc(j.goals_hit, 80)}`,
      ].filter(Boolean).join(' | ')).join('\n')
    : 'No journal entries this period'

  return `PERIOD: ${start} → ${end}

COMPLETED TASKS (${tasks.length}):
${taskLines}

CLIENT EVENTS (${events.length}):
${eventLines}

GOALS (status snapshot, not filtered by date):
${goalLines}

HABIT COMPLETIONS IN PERIOD:
${habitLines}

JOURNAL ENTRIES — most recent ${journal.length} (W=wins C=challenges S=skills G=growth):
${journalLines}`
}

// Week in Review — tight date range so no truncation needed for volume,
// but we still trunc fields in case of long entries. Adds client events.
async function buildWeekContext(): Promise<string> {
  const { start, end } = getWeekRange()

  const [completedRes, rolledRes, journalRes, habitsRes, logsRes, eventsRes] = await Promise.all([
    supabase.from('tasks')
      .select('title, category, priority, clients(name)')
      .eq('status', 'done')
      .gte('completed_at', `${start}T00:00:00`)
      .lte('completed_at', `${end}T23:59:59`),

    supabase.from('tasks')
      .select('title, category, priority, rollover_count, original_due_date, due_date, clients(name)')
      .neq('status', 'done')
      .gt('rollover_count', 0)
      .order('rollover_count', { ascending: false })
      .limit(15),

    supabase.from('journal_entries')
      .select('wins, challenges, skills_learned, growth_reflections, goals_hit, entry_date, mood')
      .gte('entry_date', start)
      .lte('entry_date', end)
      .order('entry_date', { ascending: false }),

    supabase.from('habits')
      .select('id, name, category')
      .eq('is_active', true),

    supabase.from('habit_logs')
      .select('habit_id, completed_at')
      .gte('completed_at', start)
      .lte('completed_at', end),

    supabase.from('client_events')
      .select('event_type, title, notes, event_date, clients(name)')
      .gte('event_date', start)
      .lte('event_date', end)
      .order('event_date', { ascending: false }),
  ])

  const completed = completedRes.data ?? []
  const rolled    = rolledRes.data    ?? []
  const journal   = journalRes.data   ?? []
  const habits    = habitsRes.data    ?? []
  const logs      = logsRes.data      ?? []
  const events    = eventsRes.data    ?? []

  const completedLines = completed.length
    ? completed.map(t => {
        const client = (t.clients as { name: string } | null)?.name
        return `- [${t.category}/${t.priority}] ${t.title}${client ? ` · ${client}` : ''}`
      }).join('\n')
    : 'None'

  const rolledLines = rolled.length
    ? rolled.map(t => {
        const client = (t.clients as { name: string } | null)?.name
        return `- [${t.priority}] ${t.title}${client ? ` · ${client}` : ''} — rolled ${t.rollover_count}× (originally due ${t.original_due_date})`
      }).join('\n')
    : 'None'

  const eventLines = events.length
    ? events.map(ev => {
        const client = (ev.clients as { name: string } | null)?.name
        const note   = trunc(ev.notes, 100)
        return `- [${ev.event_date}] ${ev.event_type}: ${ev.title}${client ? ` · ${client}` : ''}${note ? ` — ${note}` : ''}`
      }).join('\n')
    : 'None'

  const habitLines = habits.length
    ? habits.map(h => {
        const n = logs.filter(l => l.habit_id === h.id).length
        return `- [${h.category}] ${h.name}: ${n}/7 days`
      }).join('\n')
    : 'No habits tracked'

  const journalLines = journal.length
    ? journal.map(j => [
        `[${j.entry_date}]${j.mood ? ` (${j.mood})` : ''}`,
        j.wins             && `W: ${trunc(j.wins)}`,
        j.challenges       && `C: ${trunc(j.challenges)}`,
        j.skills_learned   && `S: ${trunc(j.skills_learned)}`,
        j.growth_reflections && `G: ${trunc(j.growth_reflections)}`,
      ].filter(Boolean).join(' | ')).join('\n')
    : 'No journal entries this week'

  return `WEEK: ${start} → ${end}

COMPLETED TASKS THIS WEEK:
${completedLines}

CLIENT-FACING EVENTS THIS WEEK:
${eventLines}

ROLLED-OVER TASKS (still pending, carried from previous weeks):
${rolledLines}

HABIT COMPLETION (count out of 7 possible days):
${habitLines}

JOURNAL ENTRIES:
${journalLines}`
}

// Spare Time — open tasks, goals with next milestone, habits done today,
// recent client events for work context, and last 5 journal entries for mood.
async function buildSpareTimeContext(): Promise<string> {
  const today         = isoDate(new Date())
  const twoWeeksAgo  = isoDate(new Date(Date.now() - 14 * 86400000))

  const [tasksRes, goalsRes, remindersRes, journalRes, habitsRes, todayLogsRes, recentEventsRes] =
    await Promise.all([
      supabase.from('tasks')
        .select('title, category, priority, due_date, rollover_count, clients(name)')
        .neq('status', 'done')
        .order('due_date', { ascending: true })
        .limit(25),

      supabase.from('goals')
        .select('title, status, goal_items(title, is_completed)')
        .eq('status', 'active')
        .limit(8),

      supabase.from('reminders')
        .select('title, remind_at')
        .eq('is_sent', false)
        .gte('remind_at', new Date().toISOString())
        .order('remind_at', { ascending: true })
        .limit(8),

      // Last 5 entries for mood/energy context
      supabase.from('journal_entries')
        .select('entry_date, mood, wins, challenges, growth_reflections')
        .order('entry_date', { ascending: false })
        .limit(5),

      supabase.from('habits')
        .select('id, name, category')
        .eq('is_active', true),

      // Which habits have already been done today
      supabase.from('habit_logs')
        .select('habit_id')
        .gte('completed_at', today)
        .lte('completed_at', `${today}T23:59:59`),

      // Recent client events for work context
      supabase.from('client_events')
        .select('event_type, title, event_date, clients(name)')
        .gte('event_date', twoWeeksAgo)
        .order('event_date', { ascending: false })
        .limit(8),
    ])

  const tasks        = tasksRes.data        ?? []
  const goals        = goalsRes.data        ?? []
  const reminders    = remindersRes.data    ?? []
  const journal      = journalRes.data      ?? []
  const habits       = habitsRes.data       ?? []
  const todayLogs    = todayLogsRes.data    ?? []
  const recentEvents = recentEventsRes.data ?? []

  const overdue  = tasks.filter(t => t.due_date && t.due_date < today)
  const dueToday = tasks.filter(t => t.due_date === today)
  const upcoming = tasks.filter(t => t.due_date && t.due_date > today)
  const noDate   = tasks.filter(t => !t.due_date)

  const taskFmt = (t: typeof tasks[0]) => {
    const roll   = (t.rollover_count ?? 0) > 0 ? ` (rolled ${t.rollover_count}×)` : ''
    const client = (t.clients as { name: string } | null)?.name
    return `  - [${t.priority}] ${t.title}${client ? ` · ${client}` : ''}${roll}`
  }

  const sections = [
    overdue.length  && `OVERDUE (${overdue.length}):\n${overdue.map(taskFmt).join('\n')}`,
    dueToday.length && `DUE TODAY (${dueToday.length}):\n${dueToday.map(taskFmt).join('\n')}`,
    upcoming.length && `UPCOMING (${upcoming.length}):\n${upcoming.slice(0, 6).map(taskFmt).join('\n')}`,
    noDate.length   && `NO DUE DATE — good for spare time (${noDate.length}):\n${noDate.slice(0, 6).map(taskFmt).join('\n')}`,
  ].filter(Boolean).join('\n\n')

  const goalLines = goals.map(g => {
    const items = (g.goal_items ?? []) as { title: string; is_completed: boolean }[]
    const done  = items.filter(i => i.is_completed).length
    const next  = items.find(i => !i.is_completed)
    return `- ${g.title} [${done}/${items.length} done]${next ? ` — next: "${trunc(next.title, 80)}"` : ' ✓ all milestones done'}`
  }).join('\n') || 'None'

  const reminderLines = reminders
    .map(r => `- ${r.title} (${r.remind_at.split('T')[0]})`)
    .join('\n') || 'None upcoming'

  const habitStatus = habits.length
    ? habits.map(h => {
        const done = todayLogs.some(l => l.habit_id === h.id)
        return `- [${h.category}] ${h.name}: ${done ? '✓ done today' : '○ not yet'}`
      }).join('\n')
    : 'No habits tracked'

  const recentEventLines = recentEvents.length
    ? recentEvents.map(ev => {
        const client = (ev.clients as { name: string } | null)?.name
        return `- [${ev.event_date}] ${ev.event_type}: ${ev.title}${client ? ` · ${client}` : ''}`
      }).join('\n')
    : 'None'

  const moodContext = journal.length
    ? journal.map(j =>
        `[${j.entry_date}]${j.mood ? ` ${j.mood}` : ''}${j.wins ? ` | W: ${trunc(j.wins, 80)}` : ''}${j.challenges ? ` | C: ${trunc(j.challenges, 80)}` : ''}`
      ).join('\n')
    : 'No recent entries'

  return `TODAY: ${today}

OPEN TASKS:
${sections || 'No open tasks — inbox zero!'}

ACTIVE GOALS (with next milestone):
${goalLines}

HABITS TODAY:
${habitStatus}

UPCOMING REMINDERS:
${reminderLines}

RECENT CLIENT EVENTS (last 14 days — for work context):
${recentEventLines}

RECENT JOURNAL MOOD/ENERGY (last 5 entries):
${moodContext}`
}

// ── Synthesis instruction appended to every prompt ─────────────────
// Placed here so it's easy to tune in one place.
const SYNTHESIS_INSTRUCTION = `
Cross-reference the data domains — don't just list each section back. Specifically look for:
- Connections between client work and journal mood (rough client weeks often show in mood scores)
- Links between habit completion rates and task rollover (missed habits often correlate with task avoidance)
- Skills logged in the journal that explain client wins or challenges
- Goals that are active but have no matching completed tasks (stalled goals)
- Any pattern that a flat-list view wouldn't reveal

Mention these connections by name when you find them.`

// ── Card definitions ───────────────────────────────────────────────
type CardDef = {
  id: string
  title: string
  kicker: () => string
  description: string
  kickerColor?: string     // CSS var; defaults to neutral-500
  prompt: (ctx: string) => string
  range?: () => { start: string; end: string }
  contextFn?: () => Promise<string>
}

const CARDS: CardDef[] = [
  // id 'week' is stable — future Sunday planning view can deep-link here
  {
    id: 'week',
    title: 'Week in Review',
    kicker: () => {
      const { start, end } = getWeekRange()
      return `${shortDate(start)} – ${shortDate(end)}`
    },
    description: 'Tasks, habits, rollover — what slipped and next week\'s focus.',
    kickerColor: 'var(--color-accent)',
    contextFn: buildWeekContext,
    prompt: ctx => `You are Jonny Caron's productivity assistant. Write a tight Week in Review with four sections:

**What got done** — highlight the most meaningful completed tasks and any client-facing work logged as events. Note which client each piece of work was for.
**Habit & energy pattern** — how consistent were habits this week? Cross-reference: if habits dipped, did task rollover or low mood scores cluster on the same days?
**Rolled-over tasks** — name each rolled task explicitly, how many times it's rolled, and give a one-sentence honest assessment of why it keeps slipping.
**Focus for next week** — 2–3 specific, named recommendations. Prefer tasks that are both overdue and linked to an active client or goal.
${SYNTHESIS_INSTRUCTION}

${ctx}

Write the Week in Review:`,
  },

  {
    id: 'spare-time',
    title: 'I Have Spare Time',
    kicker: () => new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' }),
    description: 'Three specific things worth doing with this unplanned window.',
    kickerColor: 'var(--color-accent-2)',
    contextFn: buildSpareTimeContext,
    prompt: ctx => `You are Jonny Caron's productivity assistant. Jonny has unplanned free time right now. Give three precise recommendations:

**Best use of the next hour** — one specific task or goal milestone, named explicitly. Factor in today's habit status and recent journal mood to calibrate how demanding the task should be. If energy looks low (bad/awful mood streaks or missed habits), recommend something restorative or low-friction. If energy looks high, recommend something high-leverage.
**Quick wins** — 2–3 tasks that can be cleared in under 15 minutes each. Prefer overdue or rolled-over items.
**If feeling ambitious** — one high-effort item that would meaningfully advance a goal or client relationship, with a one-sentence rationale.
${SYNTHESIS_INSTRUCTION}

${ctx}

Give the recommendations:`,
  },

  {
    id: 'year',
    title: 'Year in Review',
    kicker: () => `${new Date().getFullYear()}`,
    description: 'Key clients, goals advanced, skills developed — the full arc.',
    range: () => getRange('year'),
    prompt: ctx => `You are helping Jonny Caron, a senior UX designer/strategist, write a professional year-end review. Write 3–4 paragraphs covering: key client work and events delivered, major personal goals advanced, skills developed (connect journal skill-logs to client work where visible), and personal growth. Be specific — name clients, projects, and skills. Suitable for a performance review or LinkedIn post.
${SYNTHESIS_INSTRUCTION}

${ctx}

Write the year review:`,
  },

  {
    id: 'month',
    title: 'Month in Review',
    kicker: () => new Date().toLocaleDateString('en', { month: 'long', year: 'numeric' }),
    description: 'What moved, what held, and momentum into next month.',
    range: () => getRange('month'),
    prompt: ctx => `Write a concise monthly progress summary (2–3 paragraphs) covering: what was delivered (name the tasks and client events), how habits held up, challenges navigated, and momentum going into next month. Note any visible pattern between mood and productivity this month.
${SYNTHESIS_INSTRUCTION}

${ctx}

Write the monthly review:`,
  },

  {
    id: 'quarter',
    title: 'Quarter in Review',
    kicker: () => `Q${Math.floor(new Date().getMonth() / 3) + 1} ${new Date().getFullYear()}`,
    description: 'The 13-week story across tasks, clients, habits, and goals.',
    range: () => getRange('quarter'),
    prompt: ctx => `Write a professional quarterly review (2–3 paragraphs) covering: output delivered (specific tasks + client events), goal progress, habit consistency, and priorities for next quarter. Identify any cross-domain pattern — e.g. weeks with strong habit completion that correlated with high client output.
${SYNTHESIS_INSTRUCTION}

${ctx}

Write the quarterly review:`,
  },

  {
    id: 'interview-accomplishments',
    title: 'Accomplishments',
    kicker: () => 'Interview prep',
    description: 'Five STAR-method stories from the last 12 months.',
    kickerColor: 'var(--color-accent-2-700)',
    range: () => getRange('year'),
    prompt: ctx => `Based on the data below, write 5 strong accomplishments for a senior UX designer/strategist job interview using the STAR method (Situation, Task, Action, Result). Draw from client events, completed tasks, and journal skill-logs together — the best STAR stories often combine a client milestone with a skill developed and a challenge overcome in the same period.
${SYNTHESIS_INSTRUCTION}

${ctx}

Write 5 STAR accomplishments:`,
  },

  {
    id: 'interview-challenge',
    title: 'Challenge',
    kicker: () => 'Interview prep',
    description: 'One "biggest challenge" answer, told honestly with outcome.',
    kickerColor: 'var(--color-accent-2-700)',
    range: () => getRange('year'),
    prompt: ctx => `Based on the challenges logged below, write one strong "biggest challenge" interview answer using the STAR method. Look for a challenge in the journal that coincided with a demanding client period or a habit consistency dip — that kind of multi-front pressure makes the most credible and human interview stories.
${SYNTHESIS_INSTRUCTION}

${ctx}

Write the challenge answer:`,
  },

  {
    id: 'interview-growth',
    title: 'Growth',
    kicker: () => 'Interview prep',
    description: 'Professional development tied to specific client work.',
    kickerColor: 'var(--color-accent-2-700)',
    range: () => getRange('year'),
    prompt: ctx => `Based on the skills and growth reflections logged below, write a compelling "professional development" interview answer. Connect journal skill entries to specific client work where visible — e.g. "I learned X in [month] and applied it to [client event]." That specificity is what separates strong growth stories from generic ones.
${SYNTHESIS_INSTRUCTION}

${ctx}

Write the growth answer:`,
  },
]

// ── Individual card ────────────────────────────────────────────────
function ReviewCard({ card }: { card: CardDef }) {
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState<string | null>(null)

  async function generate() {
    setLoading(true)
    setError(null)
    try {
      let ctx: string
      if (card.contextFn) {
        ctx = await card.contextFn()
      } else {
        const range = card.range!()
        ctx = await buildContext(range.start, range.end)
      }
      const text = await generateReview(card.prompt(ctx))
      setContent(text)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error')
    }
    setLoading(false)
  }

  const kickerColor = card.kickerColor ?? 'var(--color-neutral-500)'

  return (
    <div style={{
      background: 'var(--color-surface)',
      borderRadius: 'calc(var(--radius-lg) * 1.15)',
      boxShadow: 'var(--shadow-sm)',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column',
    }}>
      {/* Card top: kicker, title, description, generate button */}
      <div style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {/* Kicker */}
        <p style={{
          margin: 0,
          fontSize: 11,
          fontFamily: 'var(--font-heading)',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: kickerColor,
          lineHeight: 1,
        }}>
          {card.kicker()}
        </p>

        {/* Title */}
        <h3 style={{
          margin: 0,
          fontFamily: 'var(--font-heading)',
          fontSize: 17,
          fontWeight: 400,
          color: 'var(--color-text)',
          letterSpacing: '-0.01em',
          lineHeight: 1.2,
        }}>
          {card.title}
        </h3>

        {/* Description */}
        <p style={{
          margin: 0,
          fontSize: 12,
          color: 'var(--color-neutral-500)',
          lineHeight: 1.5,
        }}>
          {card.description}
        </p>

        {/* Generate button */}
        <div style={{ paddingTop: 'var(--space-1)' }}>
          <button
            onClick={generate}
            disabled={loading || !API_KEY_SET}
            style={{
              fontSize: 13,
              fontWeight: 600,
              padding: '7px 18px',
              borderRadius: 999,
              background: 'var(--color-accent)',
              color: 'var(--color-bg)',
              border: 'none',
              cursor: loading || !API_KEY_SET ? 'default' : 'pointer',
              opacity: !API_KEY_SET ? 0.5 : 1,
            }}
          >
            {loading ? 'Generating…' : content ? 'Regenerate' : 'Generate'}
          </button>
        </div>
      </div>

      {/* Generated content / loading / error — only rendered when there's something to show */}
      {(loading || error || content) && (
        <div style={{
          borderTop: '1px solid var(--color-divider)',
          padding: 'var(--space-4)',
          background: 'var(--color-bg)',
          flex: 1,
        }}>
          {loading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--color-neutral-500)' }}>
              <svg
                className="animate-spin"
                style={{ width: 16, height: 16, flexShrink: 0, color: 'var(--color-accent)' }}
                viewBox="0 0 24 24"
                fill="none"
              >
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              Pulling data and generating…
            </div>
          )}
          {error && (
            <div style={{
              background: 'var(--color-accent-100)',
              border: '1px solid var(--color-accent-200)',
              borderRadius: 'var(--radius-md)',
              padding: 'var(--space-3)',
            }}>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--color-accent-800)', wordBreak: 'break-word' }}>
                {error}
              </p>
            </div>
          )}
          {!loading && !error && content && (
            <p style={{
              margin: 0,
              fontSize: 13,
              color: 'var(--color-text)',
              whiteSpace: 'pre-wrap',
              lineHeight: 1.7,
              wordBreak: 'break-word',
            }}>
              {content}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

// ── Page ───────────────────────────────────────────────────────────
export default function Review360() {
  return (
    <div style={{ maxWidth: 1024, margin: '0 auto', padding: 'var(--space-6) var(--space-4) var(--space-8)' }}>

      {/* Page header */}
      <div style={{ marginBottom: 'var(--space-5)' }}>
        <h1 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 28, fontWeight: 400, color: 'var(--color-text)', letterSpacing: '-0.02em', lineHeight: 1.2 }}>
          A first draft, so you're not starting blank.
        </h1>
        <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--color-neutral-500)', lineHeight: 1.5 }}>
          Synthesised across tasks, clients, habits, and journal — ready to edit.
        </p>
      </div>

      {/* API key warning */}
      {!API_KEY_SET && (
        <div style={{
          background: 'var(--color-accent-100)',
          border: '1px solid var(--color-accent-200)',
          borderRadius: 'calc(var(--radius-lg) * 1.15)',
          padding: 'var(--space-4)',
          marginBottom: 'var(--space-4)',
          fontSize: 13,
          color: 'var(--color-accent-800)',
        }}>
          <strong>Claude API key not set.</strong>{' '}Add{' '}
          <code style={{ fontFamily: 'monospace', background: 'var(--color-accent-200)', padding: '1px 5px', borderRadius: 4 }}>
            VITE_ANTHROPIC_API_KEY=sk-ant-…
          </code>{' '}
          to your{' '}
          <code style={{ fontFamily: 'monospace', background: 'var(--color-accent-200)', padding: '1px 5px', borderRadius: 4 }}>
            .env.local
          </code>{' '}
          file and restart the dev server.
        </div>
      )}

      {/* 3-column card grid — stacks to 1 column on mobile */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {CARDS.map(card => <ReviewCard key={card.id} card={card} />)}
      </div>
    </div>
  )
}
