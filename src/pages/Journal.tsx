import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { JournalEntry } from '../types/database'

const TODAY = new Date().toISOString().split('T')[0]
const MOODS: { emoji: string; value: JournalEntry['mood'] }[] = [
  { emoji: '😄', value: 'great'   },
  { emoji: '🙂', value: 'good'    },
  { emoji: '😐', value: 'neutral' },
  { emoji: '😔', value: 'bad'     },
  { emoji: '😞', value: 'awful'   },
]

const FIELDS: { key: keyof Pick<JournalEntry, 'wins'|'challenges'|'skills_learned'|'growth_reflections'|'goals_hit'>; label: string; placeholder: string }[] = [
  { key: 'wins',               label: 'Wins',               placeholder: 'What went well today?' },
  { key: 'challenges',         label: 'Challenges',         placeholder: 'What was difficult?' },
  { key: 'skills_learned',     label: 'Skills Learned',     placeholder: 'What did you learn?' },
  { key: 'growth_reflections', label: 'Growth Reflections', placeholder: 'How did you grow?' },
  { key: 'goals_hit',          label: 'Goals Hit',          placeholder: 'Which goals did you achieve?' },
]

type FormState = {
  wins: string; challenges: string; skills_learned: string
  growth_reflections: string; goals_hit: string
  mood: JournalEntry['mood']
}
const empty = (): FormState => ({ wins: '', challenges: '', skills_learned: '', growth_reflections: '', goals_hit: '', mood: null })

function addDays(dateStr: string, n: number) {
  const d = new Date(dateStr)
  d.setDate(d.getDate() + n)
  return d.toISOString().split('T')[0]
}

function displayDate(dateStr: string) {
  return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })
}

export default function Journal() {
  const { user } = useAuth()
  const [date, setDate] = useState(TODAY)
  const [form, setForm] = useState<FormState>(empty())
  const [entryId, setEntryId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [recent, setRecent] = useState<JournalEntry[]>([])

  useEffect(() => { if (user) fetchRecent() }, [user])
  useEffect(() => { if (user) loadEntry(date) }, [date, user])

  async function fetchRecent() {
    const { data } = await supabase
      .from('journal_entries')
      .select('*')
      .order('entry_date', { ascending: false })
      .limit(5)
    setRecent(data ?? [])
  }

  async function loadEntry(d: string) {
    if (!user) return
    setForm(empty())
    setEntryId(null)
    const { data } = await supabase
      .from('journal_entries')
      .select('*')
      .eq('entry_date', d)
      .maybeSingle()
    if (data) {
      setEntryId(data.id)
      setForm({
        wins:               data.wins ?? '',
        challenges:         data.challenges ?? '',
        skills_learned:     data.skills_learned ?? '',
        growth_reflections: data.growth_reflections ?? '',
        goals_hit:          data.goals_hit ?? '',
        mood:               data.mood,
      })
    }
  }

  async function save() {
    if (!user) return
    setSaving(true)
    const payload = {
      user_id: user.id,
      entry_date: date,
      content: form.wins || '',
      mood: form.mood,
      wins: form.wins || null,
      challenges: form.challenges || null,
      skills_learned: form.skills_learned || null,
      growth_reflections: form.growth_reflections || null,
      goals_hit: form.goals_hit || null,
    }
    const { data } = await supabase
      .from('journal_entries')
      .upsert(payload, { onConflict: 'user_id,entry_date' })
      .select()
      .single()
    if (data) {
      setEntryId(data.id)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
      fetchRecent()
    }
    setSaving(false)
  }

  // Shared entry card renderer (used in both carousel and sidebar)
  function EntryCard({ e }: { e: JournalEntry }) {
    const active = e.entry_date === date
    return (
      <button
        onClick={() => setDate(e.entry_date)}
        className={`w-full text-left bg-white border rounded-xl px-4 py-3 hover:border-indigo-300 hover:bg-indigo-50 transition-colors ${active ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200'}`}
      >
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-medium text-slate-600">
            {new Date(e.entry_date + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
          </span>
          <span className="text-lg leading-none">
            {MOODS.find(m => m.value === e.mood)?.emoji ?? ''}
          </span>
        </div>
        <p className="text-xs text-slate-500 line-clamp-2">
          {e.wins ?? e.content ?? 'No wins logged'}
        </p>
      </button>
    )
  }

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold text-slate-900 mb-4 md:mb-6">Journal</h1>

      {/* Recent entries — horizontal carousel, mobile only */}
      {recent.length > 0 && (
        <div className="md:hidden mb-4">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Recent</p>
          <div
            className="flex gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden"
            style={{ scrollbarWidth: 'none' }}
          >
            {recent.map(e => {
              const active = e.entry_date === date
              return (
                <button
                  key={e.id}
                  onClick={() => setDate(e.entry_date)}
                  className={`shrink-0 text-left bg-white border rounded-xl px-3 py-2.5 transition-colors w-36 ${active ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 hover:border-indigo-200'}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-medium text-slate-600">
                      {new Date(e.entry_date + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </span>
                    <span className="text-base leading-none">
                      {MOODS.find(m => m.value === e.mood)?.emoji ?? ''}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 line-clamp-2">
                    {e.wins ?? e.content ?? '—'}
                  </p>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="flex flex-col md:flex-row gap-4 md:gap-6">

        {/* Form — full width on mobile, left column on desktop */}
        <div className="flex-1 min-w-0">

          {/* Date navigation */}
          <div className="mb-5">
            <div className="flex items-center gap-2 mb-1">
              <button
                onClick={() => setDate(d => addDays(d, -1))}
                className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-500 shrink-0"
              >‹</button>
              <input
                type="date"
                value={date}
                max={TODAY}
                onChange={e => setDate(e.target.value)}
                className="text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 min-w-0"
              />
              <button
                onClick={() => setDate(d => addDays(d, 1))}
                disabled={date >= TODAY}
                className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-500 disabled:opacity-30 shrink-0"
              >›</button>
              {entryId && <span className="text-xs text-emerald-600 font-medium shrink-0">• Saved</span>}
            </div>
            <p className="text-sm text-slate-500 pl-1">{displayDate(date)}</p>
          </div>

          {/* Mood selector */}
          <div className="flex gap-2 mb-4">
            {MOODS.map(m => (
              <button
                key={m.value}
                onClick={() => setForm(f => ({ ...f, mood: f.mood === m.value ? null : m.value }))}
                className={`text-2xl rounded-xl p-2 transition-all ${form.mood === m.value ? 'bg-indigo-100 scale-110 ring-2 ring-indigo-400' : 'hover:bg-slate-100'}`}
                title={m.value ?? ''}
              >
                {m.emoji}
              </button>
            ))}
          </div>

          {/* Five textareas */}
          <div className="space-y-4">
            {FIELDS.map(({ key, label, placeholder }) => (
              <div key={key}>
                <label className="block text-sm font-semibold text-slate-700 mb-1">{label}</label>
                <textarea
                  value={form[key] as string}
                  onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                  placeholder={placeholder}
                  rows={3}
                  className="w-full text-sm px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none bg-white"
                />
              </div>
            ))}
          </div>

          <button
            onClick={save}
            disabled={saving}
            className={`mt-5 px-5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
              saved
                ? 'bg-emerald-500 text-white'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50'
            }`}
          >
            {saved ? '✓ Saved' : saving ? 'Saving…' : 'Save entry'}
          </button>
        </div>

        {/* Recent entries — vertical sidebar, desktop only */}
        <div className="hidden md:block w-72 shrink-0">
          <h2 className="text-sm font-semibold text-slate-600 mb-3">Recent entries</h2>
          <div className="space-y-2">
            {recent.length === 0 && <p className="text-sm text-slate-400 italic">No entries yet</p>}
            {recent.map(e => <EntryCard key={e.id} e={e} />)}
          </div>
        </div>

      </div>
    </div>
  )
}
