// Shared mic button — states: idle / recording (timer + level bar) / transcribing / retry / error

function MicSVG({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
         stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
         style={{ flexShrink: 0 }}>
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <line x1="12" y1="17" x2="12" y2="22" />
      <line x1="8" y1="22" x2="16" y2="22" />
    </svg>
  )
}

function StopSVG({ size = 11 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
      <rect x="4" y="4" width="16" height="16" rx="2" />
    </svg>
  )
}

function SpinnerSVG({ size = 12 }: { size?: number }) {
  return (
    <svg className="animate-spin" width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" opacity="0.25" />
      <path fill="currentColor" opacity="0.75" d="M4 12a8 8 0 018-8v8H4z" />
    </svg>
  )
}

function fmtSeconds(s: number): string {
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${String(r).padStart(2, '0')}`
}

export function MicButton({
  isRecording,
  isProcessing,
  elapsedSeconds = 0,
  audioLevel = 0,
  isError = false,
  errorMessage,
  isRetry = false,
  retryReason,
  onStart,
  onStop,
  onRetry,
}: {
  isRecording:     boolean
  isProcessing:    boolean
  elapsedSeconds?: number
  audioLevel?:     number
  isError?:        boolean
  errorMessage?:   string | null
  isRetry?:        boolean
  retryReason?:    string | null
  onStart:         () => void
  onStop:          () => void
  onRetry?:        () => void
}) {
  const nearLimit = elapsedSeconds >= 19 * 60

  // ── Transcribing ──
  if (isProcessing) {
    return (
      <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--color-neutral-500)', padding: '4px 0' }}>
        <SpinnerSVG />
        Transcribing…
      </span>
    )
  }

  // ── Error + Retry (e.g. session expired) — show message AND retry button ──
  if (isError && errorMessage && isRetry) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
        <span style={{
          display: 'flex', alignItems: 'flex-start', gap: 5,
          fontSize: 11, color: 'var(--color-accent-700)',
          lineHeight: 1.4, maxWidth: 260,
        }}>
          <span style={{ flexShrink: 0, marginTop: 1 }}>⚠</span>
          {errorMessage}
        </span>
        <button
          type="button"
          onClick={onRetry}
          title="Retry transcription after signing back in"
          style={{
            display: 'flex', alignItems: 'center', gap: 5,
            padding: '3px 10px', borderRadius: 999,
            fontSize: 12, fontWeight: 500,
            background: 'var(--color-accent-100)',
            color: 'var(--color-accent-800)',
            border: '1px solid var(--color-accent-300)',
            cursor: 'pointer',
          }}
        >
          <span style={{ fontSize: 13, lineHeight: 1 }}>↺</span>
          Retry transcription
        </button>
      </div>
    )
  }

  // ── Retry only ──
  if (isRetry) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-start' }}>
        {retryReason && (
          <span style={{ fontSize: 11, color: 'var(--color-neutral-500)', lineHeight: 1.4 }}>
            {retryReason}
          </span>
        )}
        <button
          type="button"
          onClick={onRetry}
          title="Tap to retry transcription without re-recording"
          style={{
            display: 'flex', alignItems: 'center', gap: 5,
            padding: '4px 10px', borderRadius: 999,
            fontSize: 12, fontWeight: 500,
            background: 'var(--color-accent-100)',
            color: 'var(--color-accent-800)',
            border: '1px solid var(--color-accent-300)',
            cursor: 'pointer',
          }}
        >
          <span style={{ fontSize: 13, lineHeight: 1 }}>↺</span>
          Retry transcription
        </button>
      </div>
    )
  }

  // ── Error only ──
  if (isError && errorMessage) {
    return (
      <span style={{
        display: 'flex', alignItems: 'flex-start', gap: 5,
        fontSize: 11, color: 'var(--color-accent-700)',
        padding: '4px 0', lineHeight: 1.4, maxWidth: 260,
      }}>
        <span style={{ flexShrink: 0, marginTop: 1 }}>⚠</span>
        {errorMessage}
      </span>
    )
  }

  // ── Recording ──
  if (isRecording) {
    // Level bar: 4 segments, filled proportionally to audioLevel
    const segments = 4
    const filled   = Math.round(audioLevel * segments)

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
        {/* Timer + stop button row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {/* Pulsing red dot */}
          <span style={{
            width: 7, height: 7, borderRadius: '50%', flexShrink: 0,
            background: nearLimit ? 'var(--color-accent)' : 'var(--color-accent)',
            boxShadow: `0 0 0 2px var(--color-accent-200)`,
            animation: 'pulse 1.2s cubic-bezier(0.4,0,0.6,1) infinite',
          }} />
          <span style={{
            fontSize: 12, fontWeight: 600, fontVariantNumeric: 'tabular-nums',
            color: nearLimit ? 'var(--color-accent-700)' : 'var(--color-text)',
          }}>
            {fmtSeconds(elapsedSeconds)}
            {nearLimit && <span style={{ fontWeight: 400, marginLeft: 4, fontSize: 11, color: 'var(--color-accent-600)' }}>· almost at limit</span>}
          </span>
          <button
            type="button"
            onClick={onStop}
            title="Stop and transcribe"
            style={{
              display: 'flex', alignItems: 'center', gap: 4,
              padding: '3px 9px', borderRadius: 999,
              fontSize: 12, fontWeight: 500,
              background: 'var(--color-accent-100)',
              color: 'var(--color-accent-700)',
              border: '1px solid var(--color-accent-300)',
              cursor: 'pointer',
            }}
          >
            <StopSVG size={9} />
            Stop
          </button>
        </div>

        {/* Audio level bar */}
        <div style={{ display: 'flex', gap: 2, paddingLeft: 13 }}>
          {Array.from({ length: segments }, (_, i) => (
            <div
              key={i}
              style={{
                width: 14, height: 3, borderRadius: 2,
                background: i < filled ? 'var(--color-accent)' : 'var(--color-neutral-300)',
                transition: 'background 0.1s',
              }}
            />
          ))}
        </div>
      </div>
    )
  }

  // ── Idle ──
  return (
    <button
      type="button"
      onClick={onStart}
      title="Dictate"
      style={{
        display: 'flex', alignItems: 'center', gap: 5,
        padding: '4px 10px', borderRadius: 999,
        fontSize: 12, fontWeight: 500,
        background: 'transparent',
        color: 'var(--color-accent)',
        border: 'none',
        cursor: 'pointer',
      }}
    >
      <MicSVG />
      <span>Dictate</span>
    </button>
  )
}
