import { useEffect, useRef, useState } from 'react'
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

// ── Speech-to-text hook ────────────────────────────────────────────
//
// iOS Safari quirks addressed:
//
// 1. continuous:true is ignored → we restart with a fresh instance on every onend.
//    Reusing the same instance and calling .start() again in onend causes iOS to
//    silently ignore subsequent .abort() calls, leaving the mic stuck on.
//
// 2. Transcript persistence: final results are committed to form state immediately
//    via onChunk(). interimText is a display-only preview. On stop(), we commit
//    interimTextRef synchronously before killing instances. On onend/onerror we
//    also commit interimTextRef before clearing it, so a partial sentence is never
//    lost when the OS kills the mic (screen lock, backgrounding).
//
// 3. Backgrounding/screen-lock: a visibilitychange listener detects when iOS
//    suspends the page. It commits any pending interim, stops cleanly, and sets
//    interruptedField so the UI can show a "Resume" prompt instead of leaving the
//    mic in a broken "still recording" state.
//
// 4. cancelRecording() is used for silent cancellation (date navigation) — it
//    discards interim text and skips the processing state entirely.
function useSpeechToText() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const SR: ((new () => any) | undefined) =
    typeof window !== 'undefined'
      ? ((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition)
      : undefined

  const supported = Boolean(SR)

  const [recordingField, setRecordingField]     = useState<string | null>(null)
  const [processingField, setProcessingField]   = useState<string | null>(null)
  const [interimText, setInterimText]           = useState('')
  const [processing, setProcessing]             = useState(false)
  // Which field had its recording interrupted by the OS (screen lock / backgrounding).
  // Null when not interrupted. Cleared when the user manually starts recording again.
  const [interruptedField, setInterruptedField] = useState<string | null>(null)

  const sessionIdRef     = useRef(0)
  const currentSessionId = useRef(0)

  // Ref mirrors — safe to read inside callbacks/timeouts without stale-closure risk.
  const recordingFieldRef = useRef<string | null>(null)
  // interimTextRef mirrors interimText state so stop/interrupt handlers can read
  // the current value synchronously (useState is async — can't read in event handlers).
  const interimTextRef    = useRef('')
  // onChunkRef stores the latest appendToField closure so any handler can commit
  // pending interim text without needing it passed as an argument.
  const onChunkRef        = useRef<((text: string) => void) | null>(null)

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const instancesRef       = useRef<any[]>([])
  const processingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  function clearProcessingTimer() {
    if (processingTimerRef.current) {
      clearTimeout(processingTimerRef.current)
      processingTimerRef.current = null
    }
  }

  function setInterimTextBoth(val: string) {
    interimTextRef.current = val
    setInterimText(val)
  }

  function killInstances() {
    currentSessionId.current = 0
    const live = instancesRef.current.splice(0)
    for (const r of live) try { r.abort() } catch { /* ignore */ }
  }

  // Commit whatever is in interimTextRef and clear it. Safe to call multiple times
  // (no-op when ref is already empty). Returns the committed text for callers that
  // need to branch on whether anything was pending.
  function commitPendingInterim(): string {
    const pending = interimTextRef.current
    const onChunk = onChunkRef.current
    if (pending && onChunk) onChunk(pending)
    interimTextRef.current = ''  // clear ref immediately so callers can't double-commit
    return pending
  }

  function stopRecording() {
    clearProcessingTimer()

    // Commit any in-progress interim text synchronously before it's cleared.
    // Reliable path: we don't depend on post-abort onresult callbacks, which
    // iOS Safari fires inconsistently.
    const pending = commitPendingInterim()

    killInstances()

    const wasField = recordingFieldRef.current
    recordingFieldRef.current = null
    onChunkRef.current        = null
    setRecordingField(null)
    setInterimText('')        // ref already cleared by commitPendingInterim
    setInterruptedField(null) // user-initiated stop — not an interruption

    if (!pending) {
      // No interim to commit — show a brief processing spinner in case there's a
      // buffered final result we didn't have interim preview for yet.
      setProcessingField(wasField)
      setProcessing(true)
      processingTimerRef.current = setTimeout(() => {
        setProcessing(false)
        setProcessingField(null)
        processingTimerRef.current = null
      }, 500)
    }
  }

  function cancelRecording() {
    clearProcessingTimer()
    killInstances()
    recordingFieldRef.current = null
    onChunkRef.current        = null
    setProcessing(false)
    setProcessingField(null)
    setRecordingField(null)
    setInterimTextBoth('')
    setInterruptedField(null)
  }

  function startRecording(fieldKey: string, onChunk: (text: string) => void) {
    if (!SR) return
    clearProcessingTimer()
    killInstances()

    const sessionId = ++sessionIdRef.current
    currentSessionId.current  = sessionId
    recordingFieldRef.current = fieldKey
    onChunkRef.current        = onChunk
    setRecordingField(fieldKey)
    setProcessingField(null)
    setInterimTextBoth('')
    setProcessing(false)
    setInterruptedField(null) // clear interrupted banner when user taps to resume

    function spawnInstance() {
      if (currentSessionId.current !== sessionId) return

      // Don't try to start recognition while the page is hidden — iOS would reject
      // it immediately and we'd loop. The visibilitychange handler marks the session
      // as interrupted; the user must tap to resume when the page is visible again.
      if (document.hidden) {
        const wasField = recordingFieldRef.current
        killInstances()
        recordingFieldRef.current = null
        onChunkRef.current        = null
        setRecordingField(null)
        setInterruptedField(wasField)
        return
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rec = new SR!() as any
      rec.continuous     = false
      rec.interimResults = true
      rec.lang           = 'en-US'
      instancesRef.current.push(rec)

      rec.onresult = (event: SpeechRecognitionEvent) => {
        if (currentSessionId.current !== sessionId) return

        const finals: string[] = []
        let currentInterim     = ''
        for (let i = event.resultIndex; i < event.results.length; i++) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const r = (event.results as any)[i]
          const transcript = ((r[0].transcript as string) ?? '').trim()
          if (r.isFinal) finals.push(transcript)
          else           currentInterim = transcript
        }

        const finalText = finals.filter(Boolean).join(' ')
        if (finalText) onChunk(finalText)
        setInterimTextBoth(currentInterim)
      }

      rec.onend = () => {
        if (currentSessionId.current !== sessionId) return
        instancesRef.current = instancesRef.current.filter((r: unknown) => r !== rec)

        // Commit any in-flight interim before clearing. In normal iOS operation this
        // is a no-op (a final result arrives before onend). Under OS interruption
        // (screen lock, backgrounding) onend can fire with no preceding final result,
        // making this the only chance to rescue the partial sentence.
        commitPendingInterim()
        setInterimText('') // ref already cleared by commitPendingInterim

        spawnInstance()
      }

      rec.onerror = (event: SpeechRecognitionErrorEvent) => {
        // aborted = we called .abort() ourselves; no-speech = silence timeout, restart normally
        if (event.error === 'aborted' || event.error === 'no-speech') return
        // For all other errors (not-allowed, network, interrupted…) commit interim then cancel
        commitPendingInterim()
        cancelRecording()
      }

      try { rec.start() } catch { cancelRecording() }
    }

    spawnInstance()
  }

  useEffect(() => {
    function onVisibilityChange() {
      // Only act when page is going hidden and we are actively recording
      if (!document.hidden || currentSessionId.current === 0) return

      // Commit the partial sentence before the OS kills the mic.
      // commitPendingInterim clears the ref immediately, so the onend/onerror
      // handlers that fire shortly after cannot double-commit.
      commitPendingInterim()

      // Remember which field was interrupted before we clear the recording state
      const wasField = recordingFieldRef.current
      setInterruptedField(wasField)

      // Stop everything cleanly
      clearProcessingTimer()
      killInstances()
      recordingFieldRef.current = null
      onChunkRef.current        = null
      setRecordingField(null)
      setInterimText('')
      setProcessing(false)
      setProcessingField(null)
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      killInstances()
      clearProcessingTimer()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return {
    supported,
    recordingField,
    processingField,
    interimText,
    processing,
    interruptedField,
    startRecording,
    stopRecording,
    cancelRecording,
  }
}

// ── Mic button ─────────────────────────────────────────────────────
function MicButton({
  isRecording, isProcessing, isInterrupted, onStart, onStop,
}: {
  isRecording: boolean
  isProcessing: boolean
  isInterrupted: boolean
  onStart: () => void
  onStop: () => void
}) {
  if (isProcessing) {
    return (
      <span className="flex items-center gap-1 px-2 py-0.5 text-xs font-medium text-slate-400">
        <svg className="animate-spin h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
        </svg>
        Processing…
      </span>
    )
  }
  if (isInterrupted) {
    return (
      <button
        type="button"
        onClick={onStart}
        title="Recording was interrupted (screen locked or app backgrounded). Tap to resume — your text is safe."
        className="flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-medium bg-amber-100 text-amber-700 transition-all hover:bg-amber-200"
      >
        <span className="text-sm leading-none">⚠</span>
        <span>Resume</span>
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={isRecording ? onStop : onStart}
      title={isRecording ? 'Stop recording' : 'Dictate'}
      className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-medium transition-all ${
        isRecording
          ? 'bg-red-100 text-red-600 animate-pulse'
          : 'text-slate-400 hover:text-slate-600 hover:bg-slate-100'
      }`}
    >
      <span className="text-sm leading-none">{isRecording ? '⏹' : '🎙'}</span>
      <span>{isRecording ? 'Stop' : 'Dictate'}</span>
    </button>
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
    interimText,
    interruptedField,
    startRecording,
    stopRecording,
    cancelRecording,
  } = useSpeechToText()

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

  function EntryCard({ e }: { e: JournalEntry }) {
    const active = e.entry_date === date
    return (
      <button
        onClick={() => setDate(e.entry_date)}
        className={`w-full text-left bg-white border rounded-xl px-4 py-3 hover:border-indigo-300 hover:bg-indigo-50 transition-colors ${
          active ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200'
        }`}
      >
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-medium text-slate-600">
            {new Date(e.entry_date + 'T00:00:00').toLocaleDateString('en-GB', {
              day: 'numeric', month: 'short',
            })}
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
                  className={`shrink-0 text-left bg-white border rounded-xl px-3 py-2.5 transition-colors w-36 ${
                    active ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 hover:border-indigo-200'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-medium text-slate-600">
                      {new Date(e.entry_date + 'T00:00:00').toLocaleDateString('en-GB', {
                        day: 'numeric', month: 'short',
                      })}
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

        {/* Form */}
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
                className={`text-2xl rounded-xl p-2 transition-all ${
                  form.mood === m.value ? 'bg-indigo-100 scale-110 ring-2 ring-indigo-400' : 'hover:bg-slate-100'
                }`}
                title={m.value ?? ''}
              >
                {m.emoji}
              </button>
            ))}
          </div>

          {/* Five textareas */}
          <div className="space-y-4">
            {FIELDS.map(({ key, label, placeholder }) => {
              const isRecordingThis   = recordingField   === key
              const isProcessingThis  = processingField  === key
              const isInterruptedThis = interruptedField === key

              // Show live interim preview inside the textarea while actively recording.
              // The interim portion is displayed but not committed to form state —
              // appendToField is only called with finalized transcript chunks.
              const displayValue = isRecordingThis && interimText
                ? `${form[key] as string}${form[key] ? ' ' : ''}${interimText}`
                : form[key] as string

              return (
                <div key={key}>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-sm font-semibold text-slate-700">{label}</label>
                    {supported && (
                      <MicButton
                        isRecording={isRecordingThis}
                        isProcessing={isProcessingThis}
                        isInterrupted={isInterruptedThis}
                        onStart={() => startRecording(key, text => appendToField(key, text))}
                        onStop={stopRecording}
                      />
                    )}
                  </div>
                  <textarea
                    value={displayValue}
                    readOnly={isRecordingThis}   // prevent edits while mic is live
                    onChange={e => {
                      if (!isRecordingThis) setForm(f => ({ ...f, [key]: e.target.value }))
                    }}
                    placeholder={isRecordingThis ? 'Listening…' : placeholder}
                    rows={3}
                    className={`w-full text-sm px-3 py-2.5 rounded-xl border focus:outline-none focus:ring-2 resize-none bg-white transition-colors ${
                      isRecordingThis || isProcessingThis
                        ? 'border-red-300 focus:ring-red-300'
                        : 'border-slate-200 focus:ring-indigo-500'
                    }`}
                  />
                </div>
              )
            })}
          </div>

          {/* ORGANIC TOKEN DEMO — only element using organic-* utilities.
               Before: bg-indigo-600 (Tailwind indigo), text-white, rounded-xl
               After:  bg-organic-accent (terracotta #c67139), text-organic-bg
                       (warm parchment #f5ead8), font-caprasimo, rounded-organic-lg
               Revert by restoring the original classes above. */}
          <button
            onClick={save}
            disabled={saving}
            className={`mt-5 px-5 py-2.5 rounded-organic-lg font-caprasimo font-normal text-sm transition-colors ${
              saved
                ? 'bg-organic-accent-2 text-organic-bg'
                : 'bg-organic-accent hover:bg-organic-accent-600 text-organic-bg disabled:opacity-50'
            }`}
          >
            {saved ? '✓ Saved' : saving ? 'Saving…' : 'Save entry'}
          </button>
        </div>

        {/* Recent entries — vertical sidebar, desktop only */}
        <div className="hidden md:block w-72 shrink-0">
          <h2 className="text-sm font-semibold text-slate-600 mb-3">Recent entries</h2>
          <div className="space-y-2">
            {recent.length === 0 && (
              <p className="text-sm text-slate-400 italic">No entries yet</p>
            )}
            {recent.map(e => <EntryCard key={e.id} e={e} />)}
          </div>
        </div>

      </div>
    </div>
  )
}
