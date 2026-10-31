import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

// ── Audio capture via MediaRecorder + Supabase Storage + Whisper ───────────
//
// Why MediaRecorder instead of webkitSpeechRecognition:
//   iOS Safari in standalone PWA mode does not reliably sustain a
//   webkitSpeechRecognition session beyond one utterance boundary (~5-10s).
//   Programmatic restarts from onend fire outside a user-gesture scope and are
//   denied silently in PWA mode.  MediaRecorder with a single getUserMedia call
//   holds the audio session open for as long as the user wants.
//
// Why Supabase Storage instead of direct upload to /api/transcribe:
//   Vercel serverless functions have a ~4.5 MB body limit.  We upload the audio
//   blob to Supabase Storage (private bucket, owner-only RLS) and pass the path
//   to /api/transcribe, which downloads server-side using the service-role key
//   before forwarding to Whisper.
//
// Bitrate + practical length limit:
//   audioBitsPerSecond: 32_000 (32 kbps, good for voice recognition).
//   At 32 kbps: Whisper's 25 MB limit ≈ 104 minutes of continuous recording.
//   The 20-minute hard stop is conservative headroom.  iOS may honour the hint
//   or round up slightly — even at 48 kbps the limit is ~70 minutes.
//
// MIME type:
//   iOS Safari MediaRecorder produces audio/mp4 (AAC-LC in MPEG-4, .m4a).
//   Chrome/Android produces audio/webm.  Both are accepted by Whisper.
//
// iOS screen lock behaviour:
//   When the screen locks, visibilitychange fires (hidden = true), JS execution
//   is suspended within a few seconds, and MediaRecorder stops receiving data.
//   onstop does NOT fire automatically — we must call recorder.stop() ourselves.
//   On visibilitychange → hidden:
//     1. Current chunks are flushed to IndexedDB immediately.
//     2. recorder.stop() is called, which fires onstop and starts the upload
//        + transcription pipeline before iOS can suspend the app.
//   If suspension happens mid-upload, the IDB blob is the recovery path on
//   next launch.
//
// Incremental IDB persistence:
//   The assembled blob is also written to IDB every 5 ondataavailable events
//   (~5s), so a mid-recording crash always has a checkpoint to recover from.
//
// IndexedDB schema: { blob: Blob, field: string, mimeType: string }
//   field is stored so Retry button only appears on the correct input.

// ── IndexedDB helpers ──────────────────────────────────────────────────────

const IDB_DB    = 'voice-capture'
const IDB_STORE = 'blobs'
const IDB_KEY   = 'pending'

type IDBEntry = { blob: Blob; field: string; mimeType: string }

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_DB, 2)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror   = () => reject(req.error)
  })
}

async function idbStore(entry: IDBEntry): Promise<void> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(IDB_STORE, 'readwrite')
    const req = tx.objectStore(IDB_STORE).put(entry, IDB_KEY)
    req.onsuccess = () => resolve()
    req.onerror   = () => reject(req.error)
  })
}

async function idbGet(): Promise<IDBEntry | undefined> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(IDB_STORE, 'readonly')
    const req = tx.objectStore(IDB_STORE).get(IDB_KEY) as IDBRequest<IDBEntry | undefined>
    req.onsuccess = () => resolve(req.result)
    req.onerror   = () => reject(req.error)
  })
}

async function idbClear(): Promise<void> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(IDB_STORE, 'readwrite')
    const req = tx.objectStore(IDB_STORE).delete(IDB_KEY)
    req.onsuccess = () => resolve()
    req.onerror   = () => reject(req.error)
  })
}

// ── MIME helpers ───────────────────────────────────────────────────────────

function pickMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ]
  for (const t of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) return t
  }
  return ''
}

function extForMime(mime: string): string {
  if (mime.startsWith('audio/webm')) return 'webm'
  if (mime.startsWith('audio/mp4'))  return 'm4a'
  if (mime.startsWith('audio/ogg'))  return 'ogg'
  if (mime.startsWith('audio/wav'))  return 'wav'
  return 'm4a'  // iOS default
}

// ── Hook ───────────────────────────────────────────────────────────────────

const MAX_RECORD_SECONDS  = 20 * 60   // hard stop at 20 min
const IDB_FLUSH_INTERVAL  = 5         // flush to IDB every N ondataavailable events

export function useSpeechToText() {
  const supported = typeof MediaRecorder !== 'undefined'
    && typeof navigator?.mediaDevices?.getUserMedia === 'function'

  // ── Visible state ──────────────────────────────────────────────
  const [recordingField,  setRecordingField]  = useState<string | null>(null)
  const [processingField, setProcessingField] = useState<string | null>(null)
  const [elapsedSeconds,  setElapsedSeconds]  = useState(0)
  const [audioLevel,      setAudioLevel]      = useState(0)
  const [retryField,      setRetryField]      = useState<string | null>(null)
  const [retryReason,     setRetryReason]     = useState<string | null>(null)
  const [errorField,      setErrorField]      = useState<string | null>(null)
  const [errorMessage,    setErrorMessage]    = useState<string | null>(null)

  // ── Refs ───────────────────────────────────────────────────────
  const recorderRef     = useRef<MediaRecorder | null>(null)
  const streamRef       = useRef<MediaStream | null>(null)
  const audioCtxRef     = useRef<AudioContext | null>(null)   // closed on stop + unmount
  const analyserRef     = useRef<AnalyserNode | null>(null)
  const animFrameRef    = useRef<number | null>(null)
  const timerRef        = useRef<ReturnType<typeof setInterval> | null>(null)
  const chunksRef       = useRef<BlobPart[]>([])
  const chunkCountRef   = useRef(0)
  const fieldRef        = useRef<string | null>(null)
  const onChunkRef      = useRef<((text: string) => void) | null>(null)
  const mimeTypeRef     = useRef<string>('')

  // Pending retry state — populated when transcription fails
  const retryBlobRef    = useRef<Blob | null>(null)
  const retryFieldRef   = useRef<string | null>(null)
  const retryMimeRef    = useRef<string | null>(null)
  const retryOnChunkRef = useRef<((text: string) => void) | null>(null)

  // ── Internal helpers ───────────────────────────────────────────
  function stopTimerAndAnalyser() {
    if (timerRef.current)    { clearInterval(timerRef.current);           timerRef.current    = null }
    if (animFrameRef.current){ cancelAnimationFrame(animFrameRef.current); animFrameRef.current = null }
    if (analyserRef.current) { analyserRef.current = null }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
  }

  function releaseStream() {
    streamRef.current?.getTracks().forEach(t => t.stop())
    streamRef.current = null
  }

  function resetRecordingState() {
    stopTimerAndAnalyser()
    releaseStream()
    recorderRef.current  = null
    chunksRef.current    = []
    chunkCountRef.current = 0
    fieldRef.current     = null
    onChunkRef.current   = null
    mimeTypeRef.current  = ''
    setRecordingField(null)
    setElapsedSeconds(0)
    setAudioLevel(0)
  }

  function startLevelPolling(stream: MediaStream) {
    try {
      const ctx      = new AudioContext()
      audioCtxRef.current = ctx
      const src      = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      src.connect(analyser)
      analyserRef.current = analyser
      const buf = new Uint8Array(analyser.frequencyBinCount)

      function poll() {
        if (!analyserRef.current) return
        analyserRef.current.getByteTimeDomainData(buf)
        let sum = 0
        for (const v of buf) { const x = (v - 128) / 128; sum += x * x }
        setAudioLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4))
        animFrameRef.current = requestAnimationFrame(poll)
      }
      animFrameRef.current = requestAnimationFrame(poll)
    } catch { /* AudioContext not available — level stays 0 */ }
  }

  // ── Supabase Storage upload ────────────────────────────────────
  // userId is passed in from runTranscription (already obtained from getSession).
  async function uploadToStorage(blob: Blob, field: string, mimeType: string, userId: string): Promise<string> {
    const ext  = extForMime(mimeType)
    const path = `${userId}/${Date.now()}-${field}.${ext}`
    const { error } = await supabase.storage
      .from('voice-recordings')
      .upload(path, blob, { contentType: mimeType, upsert: true })
    if (error) {
      if (error.message.includes('Bucket not found') || error.message.includes('not found')) {
        throw new Error('Storage bucket not found — run supabase/migrations/20261031000001_voice_recordings_storage.sql in the Supabase SQL Editor first.')
      }
      throw new Error(`Upload failed: ${error.message}`)
    }
    return path
  }

  // Sets retry state AND a "session expired" error message so MicButton can
  // show both the error explanation and the Retry button simultaneously.
  function setSessionExpiredRetry(
    blob: Blob, field: string, mimeType: string,
    onChunk: (text: string) => void,
  ) {
    retryBlobRef.current    = blob
    retryFieldRef.current   = field
    retryMimeRef.current    = mimeType
    retryOnChunkRef.current = onChunk
    setRetryField(field)
    setErrorField(field)
    setErrorMessage('Session expired — please sign in again. Your audio is saved and can be retried afterwards.')
    setProcessingField(null)
  }

  // ── Transcription pipeline ─────────────────────────────────────
  async function runTranscription(
    blob: Blob,
    field: string,
    onChunk: (text: string) => void,
    mimeType: string,
  ) {
    setProcessingField(field)
    // Write to IDB before uploading — ensures recovery if upload is interrupted
    try { await idbStore({ blob, field, mimeType }) } catch { /* non-fatal */ }

    // Get fresh session token once — used for path ownership and auth header.
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) {
      setSessionExpiredRetry(blob, field, mimeType, onChunk)
      return
    }
    const authHeader = `Bearer ${session.access_token}`

    let storagePath: string
    try {
      storagePath = await uploadToStorage(blob, field, mimeType, session.user.id)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Upload failed'
      retryBlobRef.current    = blob
      retryFieldRef.current   = field
      retryMimeRef.current    = mimeType
      retryOnChunkRef.current = onChunk
      setRetryField(field)
      setRetryReason('Upload failed')
      setProcessingField(null)
      console.warn('[Voice] Upload failed — blob kept in IDB for retry:', msg)
      return
    }

    try {
      const res = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': authHeader },
        body: JSON.stringify({ path: storagePath }),
        signal: AbortSignal.timeout(120_000),
      })

      // 401 means the session expired between upload and API call.
      // Keep IDB so the user can retry after signing back in.
      if (res.status === 401) {
        setSessionExpiredRetry(blob, field, mimeType, onChunk)
        return
      }

      let json: { text?: string; error?: string }
      try { json = await res.json() as { text?: string; error?: string } }
      catch { throw new Error(`Invalid server response (HTTP ${res.status})`) }

      if (!res.ok) throw new Error(json.error ?? `Server error ${res.status}`)
      if (json.text == null) throw new Error('Server returned no transcript')

      await idbClear()
      if (json.text.trim()) onChunk(json.text.trim())
      setProcessingField(null)
      setErrorField(null)
      setErrorMessage(null)
      setRetryReason(null)
      if (retryFieldRef.current === field) {
        retryBlobRef.current    = null
        retryFieldRef.current   = null
        retryMimeRef.current    = null
        retryOnChunkRef.current = null
        setRetryField(null)
      }
    } catch (e) {
      const raw = e instanceof Error ? e.message : 'Transcription failed'
      const short = raw.length > 60 ? raw.slice(0, 57) + '…' : raw
      retryBlobRef.current    = blob
      retryFieldRef.current   = field
      retryMimeRef.current    = mimeType
      retryOnChunkRef.current = onChunk
      setRetryField(field)
      setRetryReason(`Transcription failed: ${short}`)
      setProcessingField(null)
      console.warn('[Voice] Transcription failed — blob kept in IDB for retry:', raw)
    }
  }

  // ── Public: retry ──────────────────────────────────────────────
  // freshOnChunk is required for cross-session recovery (retryOnChunkRef is null
  // after app restart).  For same-session retries, it falls back to the stored ref.
  async function retryTranscribe(freshOnChunk?: (text: string) => void) {
    // Read from IDB (authoritative, survives restarts), fall back to in-memory refs
    const entry = await idbGet().catch(() => null)
    const blob    = entry?.blob    ?? retryBlobRef.current
    const field   = entry?.field   ?? retryFieldRef.current
    const mime    = entry?.mimeType ?? retryMimeRef.current
    const onChunk = freshOnChunk   ?? retryOnChunkRef.current
    if (!blob || !field || !mime || !onChunk) return
    setRetryField(null)
    setRetryReason(null)
    await runTranscription(blob, field, onChunk, mime)
  }

  // ── Public: start ──────────────────────────────────────────────
  async function startRecording(fieldKey: string, onChunk: (text: string) => void) {
    if (!supported) return
    setErrorField(null)
    setErrorMessage(null)
    setRetryField(null)

    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (e) {
      const msg = e instanceof Error && e.name === 'NotAllowedError'
        ? 'Microphone permission denied. Allow mic access in iOS Settings → Safari and try again.'
        : `Could not access microphone: ${e instanceof Error ? e.message : String(e)}`
      setErrorField(fieldKey)
      setErrorMessage(msg)
      return
    }

    chunksRef.current     = []
    chunkCountRef.current = 0
    streamRef.current     = stream
    fieldRef.current      = fieldKey
    onChunkRef.current    = onChunk

    const mimeType = pickMimeType()
    mimeTypeRef.current = mimeType || 'audio/mp4'

    const recorder = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      audioBitsPerSecond: 32_000,
    })
    recorderRef.current = recorder

    recorder.ondataavailable = (e: BlobEvent) => {
      if (e.data.size === 0) return
      chunksRef.current.push(e.data)
      chunkCountRef.current++
      // Incremental IDB flush every 5 chunks (~5s) — checkpoint in case of crash
      if (chunkCountRef.current % IDB_FLUSH_INTERVAL === 0) {
        const snapField = fieldRef.current ?? fieldKey
        const snapMime  = mimeTypeRef.current
        const snapBlob  = new Blob(chunksRef.current.slice(), { type: snapMime })
        idbStore({ blob: snapBlob, field: snapField, mimeType: snapMime }).catch(() => {})
      }
    }

    recorder.onstop = () => {
      // Snapshot before resetRecordingState clears chunksRef
      const chunks  = chunksRef.current.slice()
      const field   = fieldRef.current
      const onChunk = onChunkRef.current
      const mime    = mimeTypeRef.current
      resetRecordingState()
      if (!field || !onChunk) return
      const blob = new Blob(chunks.length ? chunks : [], { type: mime || 'audio/mp4' })
      void runTranscription(blob, field, onChunk, mime || 'audio/mp4')
    }

    recorder.onerror = () => {
      const field = fieldRef.current
      resetRecordingState()
      if (field) {
        setErrorField(field)
        setErrorMessage('Recording error — tap Dictate to try again.')
      }
    }

    recorder.start(1000)
    setRecordingField(fieldKey)
    setElapsedSeconds(0)
    startLevelPolling(stream)

    const startTime = Date.now()
    timerRef.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000)
      setElapsedSeconds(elapsed)
      if (elapsed >= MAX_RECORD_SECONDS) stopRecordingInternal()
    }, 500)
  }

  function stopRecordingInternal() {
    stopTimerAndAnalyser()
    const recorder = recorderRef.current
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop()   // triggers onstop → runTranscription
    } else {
      resetRecordingState()
    }
    releaseStream()
  }

  // ── Public: stop ───────────────────────────────────────────────
  function stopRecording() { stopRecordingInternal() }

  // ── Public: cancel ─────────────────────────────────────────────
  function cancelRecording() {
    stopTimerAndAnalyser()
    const recorder = recorderRef.current
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null    // detach so transcription is not triggered
      recorder.stop()
    }
    resetRecordingState()
    setProcessingField(null)
  }

  // ── Lifecycle ──────────────────────────────────────────────────
  useEffect(() => {
    // Cross-session recovery: if a previous session left a blob in IDB, surface
    // a retry button on the correct field (field key is stored in IDB).
    idbGet().then(entry => {
      if (entry && entry.blob.size > 0) {
        retryBlobRef.current    = entry.blob
        retryFieldRef.current   = entry.field
        retryMimeRef.current    = entry.mimeType
        retryOnChunkRef.current = null   // caller must provide onChunk on retry
        setRetryField(entry.field)
        setRetryReason('Unsent recording from previous session')
      }
    }).catch(() => {})

    // iOS screen lock: flush current chunks and stop recording cleanly so the
    // upload + transcription pipeline can start before JS is suspended.
    function onVisibilityChange() {
      if (!document.hidden) return
      const recorder = recorderRef.current
      if (!recorder || recorder.state !== 'recording') return

      const snapField = fieldRef.current ?? '__unknown__'
      const snapMime  = mimeTypeRef.current
      const chunks    = chunksRef.current.slice()
      if (chunks.length > 0) {
        const snapBlob = new Blob(chunks, { type: snapMime })
        idbStore({ blob: snapBlob, field: snapField, mimeType: snapMime }).catch(() => {})
      }
      stopRecordingInternal()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      stopTimerAndAnalyser()
      releaseStream()
      if (recorderRef.current?.state !== 'inactive') {
        recorderRef.current?.onstop && (recorderRef.current.onstop = null)
        recorderRef.current?.stop()
      }
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return {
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
  }
}
