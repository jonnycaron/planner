import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { JournalEntry } from '../types/database'
import { useSpeechToText } from '../hooks/useSpeechToText'
import { MicButton } from '../components/MicButton'

const TODAY = new Date().toISOString().split('T')[0]
const MOODS: { emoji: string; value: JournalEntry['mood'] }[] = [
  { emoji: '😄', value: 'great'   },
  { emoji: '🙂', value: 'good'    },
  { emoji: '😐', value: 'neutral' },
  { emoji: '😔', value: 'bad'     },
  { emoji: '😞', value: 'awful'   },
]

const FIELDS: {
  key: keyof Pick<JournalEntry, 'wins'|'challenges'|'skills_learned'|'growth_reflections'|'goals_hit'>
  label: string
  placeholder: string
}[] = [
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
const empty = (): FormState => ({
  wins: '', challenges: '', skills_learned: '', growth_reflections: '', goals_hit: '', mood: null,
})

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

// ── Date circles (5-day picker) ────────────────────────────────────
function DateCircles({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const days = Array.from({ length: 5 }, (_, i) => addDays(TODAY, i - 4))
  return (
    <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 'var(--space-2)' }}>
      {days.map(d => {
        const isSelected = d === date
        const isToday = d === TODAY
        const dt = new Date(d + 'T00:00:00')
        const dayLetter = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'][dt.getDay()]
        const dayNum = dt.getDate()
        return (
          <button
            key={d}
            onClick={() => setDate(d)}
            style={{
              width: 40,
              height: 40,
              borderRadius: '50%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1,
              border: `2px solid ${isSelected ? 'var(--color-accent)' : 'transparent'}`,
              background: isSelected
                ? 'var(--color-accent-100)'
                : isToday
                  ? 'var(--color-accent-200)'
                  : 'var(--color-surface)',
              cursor: 'pointer',
              transition: 'all 0.15s',
              padding: 0,
              flexShrink: 0,
            }}
          >
            <span style={{
              fontSize: 9,
              lineHeight: 1,
              fontFamily: 'var(--font-body)',
              color: isSelected ? 'var(--color-accent-700)' : isToday ? 'var(--color-accent-800)' : 'var(--color-neutral-500)',
            }}>
              {dayLetter}
            </span>
            <span style={{
              fontSize: 13,
              lineHeight: 1,
              fontWeight: 600,
              fontFamily: 'var(--font-body)',
              color: isSelected ? 'var(--color-accent)' : isToday ? 'var(--color-accent-800)' : 'var(--color-text)',
            }}>
              {dayNum}
            </span>
          </button>
        )
      })}
    </div>
  )
}

// ── Journal page ───────────────────────────────────────────────────
export default function Journal() {
  const { user } = useAuth()
  const [date, setDate]       = useState(TODAY)
  const [form, setForm]       = useState<FormState>(empty())
  const [entryId, setEntryId] = useState<string | null>(null)
  const [saving, setSaving]   = useState(false)
  const [saved, setSaved]     = useState(false)
  const [recent, setRecent]   = useState<JournalEntry[]>([])

  const {
    supported,
    recordingField,
    processingField,
    elapsedSeconds,
    audioLevel,
    retryField,
    retryReason,
    retryTranscribe,
    errorField,
    errorMessage,
    startRecording,
    stopRecording,
    cancelRecording,
  } = useSpeechToText()

  useEffect(() => { if (user) fetchRecent() }, [user])
  useEffect(() => { if (user) loadEntry(date) }, [date, user?.id])

  async function fetchRecent() {
    const { data } = await supabase
      .from('journal_entries')
      .select('*')
      .order('entry_date', { ascending: false })
      .limit(7)
    setRecent(data ?? [])
  }

  async function loadEntry(d: string) {
    if (!user) return
    cancelRecording()   // silent cancel — no processing state when navigating dates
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
      user_id:            user.id,
      entry_date:         date,
      content:            form.wins || '',
      mood:               form.mood,
      wins:               form.wins               || null,
      challenges:         form.challenges          || null,
      skills_learned:     form.skills_learned      || null,
      growth_reflections: form.growth_reflections  || null,
      goals_hit:          form.goals_hit           || null,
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

  // Appends finalized transcript text to the given field
  function appendToField(key: keyof FormState, text: string) {
    setForm(f => {
      const current = (f[key] as string) ?? ''
      return { ...f, [key]: current ? `${current} ${text}` : text }
    })
  }

  return (
    <div style={{ maxWidth: 520, margin: '0 auto', padding: 'var(--space-4)' }} className="pb-24 md:pb-8 md:px-6">

      {/* H1 */}
      <h1 style={{
        fontFamily: 'var(--font-heading)',
        fontSize: 'clamp(22px, 5.5vw, 28px)',
        margin: '0 0 var(--space-4)',
        color: 'var(--color-text)',
        lineHeight: 1.12,
      }}>
        Say it, don't carry it.
      </h1>

      {/* Date circles */}
      <DateCircles date={date} setDate={setDate} />

      {/* Full date + saved indicator */}
      <p style={{
        textAlign: 'center',
        fontSize: 12,
        color: 'var(--color-neutral-500)',
        margin: '0 0 var(--space-4)',
      }}>
        {displayDate(date)}
        {entryId && (
          <span style={{ marginLeft: 8, color: 'var(--color-accent-2-600)', fontWeight: 600 }}>
            · Saved
          </span>
        )}
      </p>

      {/* Mood picker */}
      <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-4)', justifyContent: 'center' }}>
        {MOODS.map(m => (
          <button
            key={m.value}
            onClick={() => setForm(f => ({ ...f, mood: f.mood === m.value ? null : m.value }))}
            style={{
              fontSize: 22,
              padding: 'var(--space-2)',
              borderRadius: 'calc(var(--radius-lg) * 1.15)',
              background: form.mood === m.value ? 'var(--color-accent-100)' : 'transparent',
              border: `2px solid ${form.mood === m.value ? 'var(--color-accent-300)' : 'transparent'}`,
              transform: form.mood === m.value ? 'scale(1.1)' : 'scale(1)',
              cursor: 'pointer',
              transition: 'all 0.15s',
            }}
            title={m.value ?? ''}
          >
            {m.emoji}
          </button>
        ))}
      </div>

      {/* Five journal fields */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        {FIELDS.map(({ key, label, placeholder }) => {
          const isRecordingThis  = recordingField  === key
          const isProcessingThis = processingField === key
          const displayValue     = form[key] as string

          return (
            <div
              key={key}
              style={{
                background: 'var(--color-surface)',
                borderRadius: 'calc(var(--radius-lg) * 1.15)',
                boxShadow: 'var(--shadow-sm)',
                padding: 'var(--space-3) var(--space-4)',
              }}
            >
              {/* Label row */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-2)' }}>
                <h6 style={{ margin: 0, fontSize: 11 }}>{label}</h6>
                {supported && (
                  <MicButton
                    isRecording={isRecordingThis}
                    isProcessing={isProcessingThis}
                    elapsedSeconds={isRecordingThis ? elapsedSeconds : 0}
                    audioLevel={isRecordingThis ? audioLevel : 0}
                    isRetry={retryField === key}
                    retryReason={retryField === key ? retryReason : null}
                    isError={errorField === key}
                    errorMessage={errorField === key ? errorMessage : null}
                    onStart={() => startRecording(key, text => appendToField(key, text))}
                    onStop={stopRecording}
                    onRetry={retryField === key ? () => retryTranscribe(text => appendToField(key, text)) : undefined}
                  />
                )}
              </div>

              {/* Textarea */}
              <textarea
                value={displayValue}
                onChange={e => { setForm(f => ({ ...f, [key]: e.target.value })) }}
                placeholder={isRecordingThis ? 'Recording…' : placeholder}
                rows={3}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  fontSize: 14,
                  lineHeight: 1.5,
                  padding: 'var(--space-2) var(--space-3)',
                  borderRadius: 'var(--radius-md)',
                  border: `1.5px solid ${
                    isRecordingThis || isProcessingThis
                      ? 'var(--color-accent-300)'
                      : 'var(--color-divider)'
                  }`,
                  background: isRecordingThis
                    ? 'var(--color-accent-100)'
                    : 'var(--color-bg)',
                  color: 'var(--color-text)',
                  resize: 'none',
                  outline: 'none',
                  transition: 'border-color 0.15s, background 0.15s',
                  fontFamily: 'var(--font-body)',
                }}
              />
            </div>
          )
        })}
      </div>

      {/* Save button */}
      <button
        onClick={save}
        disabled={saving}
        style={{
          marginTop: 'var(--space-4)',
          padding: '11px 24px',
          borderRadius: 999,
          fontFamily: 'var(--font-heading)',
          fontWeight: 400,
          fontSize: 15,
          border: 'none',
          cursor: saving ? 'not-allowed' : 'pointer',
          opacity: saving ? 0.6 : 1,
          background: saved ? 'var(--color-accent-2)' : 'var(--color-accent)',
          color: 'var(--color-bg)',
          transition: 'all 0.2s',
          width: '100%',
        }}
      >
        {saved ? '✓ Saved' : saving ? 'Saving…' : 'Save entry'}
      </button>

      {/* Recent strip */}
      {recent.length > 0 && (
        <div style={{ marginTop: 'var(--space-6)' }}>
          <h6 style={{ margin: '0 0 var(--space-3)', fontSize: 11 }}>Recent</h6>
          <div
            className="[&::-webkit-scrollbar]:hidden"
            style={{ display: 'flex', gap: 'var(--space-3)', overflowX: 'auto', paddingBottom: 4, scrollbarWidth: 'none' }}
          >
            {recent.map(e => {
              const isActive = e.entry_date === date
              const dt = new Date(e.entry_date + 'T00:00:00')
              return (
                <button
                  key={e.id}
                  onClick={() => setDate(e.entry_date)}
                  style={{
                    flexShrink: 0,
                    width: 120,
                    textAlign: 'left',
                    background: isActive ? 'var(--color-accent-100)' : 'var(--color-surface)',
                    borderRadius: 'var(--radius-md)',
                    boxShadow: 'var(--shadow-sm)',
                    padding: 'var(--space-2) var(--space-3)',
                    border: `1.5px solid ${isActive ? 'var(--color-accent-300)' : 'transparent'}`,
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span style={{ fontSize: 11, fontWeight: 600, color: isActive ? 'var(--color-accent)' : 'var(--color-neutral-600)' }}>
                      {dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </span>
                    <span style={{ fontSize: 14, lineHeight: 1 }}>
                      {MOODS.find(m => m.value === e.mood)?.emoji ?? ''}
                    </span>
                  </div>
                  <p style={{
                    margin: 0,
                    fontSize: 11,
                    lineHeight: 1.35,
                    color: 'var(--color-neutral-500)',
                    overflow: 'hidden',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                  } as React.CSSProperties}>
                    {e.wins ?? e.content ?? '—'}
                  </p>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
