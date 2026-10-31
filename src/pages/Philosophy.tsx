import { useEffect, useState } from 'react'
import { diffWords } from 'diff'
import { supabase } from '../lib/supabase'
import { generateSynthesis } from '../lib/claude'
import { useAuth } from '../contexts/AuthContext'
import type { PhilosophyDoc, PhilosophyReflection, PhilosophyVersion, PhilosophyVersionSource } from '../types/database'
import { useSpeechToText } from '../hooks/useSpeechToText'
import { MicButton } from '../components/MicButton'

const REFLECTION_FIELD    = 'reflection'
const NUDGE_THRESHOLD_KEY = 'philosophy_nudge_threshold'
const NUDGE_DISMISSED_KEY = 'philosophy_nudge_dismissed_ref'

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric',
  })
}

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  })
}

const TEXTAREA_BASE: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  fontSize: 14,
  lineHeight: 1.65,
  padding: 'var(--space-3)',
  borderRadius: 'var(--radius-md)',
  border: '1.5px solid var(--color-divider)',
  background: 'var(--color-bg)',
  color: 'var(--color-text)',
  outline: 'none',
  fontFamily: 'var(--font-body)',
}

// ── Diff panel ─────────────────────────────────────────────────────
// Renders one side of a word-level diff.
// side='left'  → old text: unchanged words + removed words (strikethrough red)
// side='right' → new text: unchanged words + added words (sage highlight)

function DiffPanel({ oldText, newText, side }: {
  oldText: string
  newText: string
  side: 'left' | 'right'
}) {
  const changes = diffWords(oldText, newText)
  const chunks = changes
    .filter(c => side === 'left' ? !c.added : !c.removed)
    .map((c, i) => {
      if (side === 'left' && c.removed) {
        return (
          <mark key={i} style={{
            background: 'var(--color-accent-100)',
            color: 'var(--color-accent-800)',
            textDecoration: 'line-through',
            borderRadius: 3,
            padding: '0 2px',
            fontStyle: 'inherit',
          }}>
            {c.value}
          </mark>
        )
      }
      if (side === 'right' && c.added) {
        return (
          <mark key={i} style={{
            background: 'var(--color-accent-2-100)',
            color: 'var(--color-accent-2-800)',
            borderRadius: 3,
            padding: '0 2px',
            fontStyle: 'inherit',
          }}>
            {c.value}
          </mark>
        )
      }
      return <span key={i}>{c.value}</span>
    })

  return (
    <p style={{
      margin: 0,
      fontSize: 14,
      lineHeight: 1.65,
      whiteSpace: 'pre-wrap',
      wordBreak: 'break-word',
      color: 'var(--color-text)',
      fontFamily: 'var(--font-body)',
    }}>
      {chunks}
    </p>
  )
}

// ── Version view modal ─────────────────────────────────────────────

function VersionViewModal({ version, sources, allReflections, onClose, onCompareWithDraft, onCompare }: {
  version: PhilosophyVersion
  sources: PhilosophyVersionSource[]
  allReflections: PhilosophyReflection[]
  onClose: () => void
  onCompareWithDraft: () => void
  onCompare: () => void
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
      style={{
        position: 'fixed', inset: 0, zIndex: 50,
        background: 'rgba(0,0,0,0.45)',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
        overflowY: 'auto',
        padding: 'var(--space-8) var(--space-4)',
      }}
    >
      <div style={{
        background: 'var(--color-surface)',
        borderRadius: 'calc(var(--radius-lg) * 1.15)',
        boxShadow: '0 8px 40px rgba(0,0,0,0.18)',
        width: '100%',
        maxWidth: 680,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}>
        {/* Header */}
        <div style={{
          padding: 'var(--space-3) var(--space-4)',
          borderBottom: '1px solid var(--color-divider)',
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12,
        }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600, fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
              Version {version.version_number}
            </h2>
            <p style={{ margin: '3px 0 0', fontSize: 11, color: 'var(--color-neutral-400)' }}>
              {formatDate(version.created_at)}
              {version.note && <span> · {version.note}</span>}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{ fontSize: 18, lineHeight: 1, color: 'var(--color-neutral-400)', background: 'none', border: 'none', cursor: 'pointer', padding: '2px 6px', flexShrink: 0 }}
          >
            ×
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: 'var(--space-4)', overflowY: 'auto', maxHeight: '55vh' }}>
          <p style={{
            margin: 0,
            fontSize: 14,
            lineHeight: 1.65,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            color: 'var(--color-text)',
            fontFamily: 'var(--font-body)',
          }}>
            {version.content}
          </p>
        </div>

        {/* Source reflections */}
        {sources.length > 0 && (() => {
          const linked = sources
            .map(s => allReflections.find(r => r.id === s.reflection_id))
            .filter(Boolean) as PhilosophyReflection[]
          if (linked.length === 0) return null
          return (
            <div style={{ borderTop: '1px solid var(--color-divider)', padding: 'var(--space-3) var(--space-4)' }}>
              <p style={{ margin: '0 0 var(--space-2)', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--color-neutral-400)' }}>
                Source reflections ({linked.length})
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {linked.map(r => (
                  <div key={r.id} style={{
                    padding: 'var(--space-2) var(--space-3)',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--color-accent-2-100)',
                    border: '1px solid var(--color-accent-2-200)',
                  }}>
                    <p style={{ margin: '0 0 2px', fontSize: 10, fontWeight: 600, color: 'var(--color-accent-2-700)' }}>
                      {formatDate(r.created_at)}
                    </p>
                    <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: 'var(--color-text)', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' }}>
                      {r.content}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )
        })()}

        {/* Footer */}
        <div style={{
          padding: 'var(--space-3) var(--space-4)',
          borderTop: '1px solid var(--color-divider)',
          display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 'var(--space-2)', flexWrap: 'wrap',
        }}>
          <button
            onClick={onCompare}
            style={{
              fontSize: 12, fontWeight: 500, padding: '6px 14px', borderRadius: 999,
              border: '1.5px solid var(--color-divider)',
              background: 'transparent', color: 'var(--color-neutral-600)', cursor: 'pointer',
            }}
          >
            Compare versions…
          </button>
          <button
            onClick={onCompareWithDraft}
            style={{
              fontSize: 12, fontWeight: 500, padding: '6px 14px', borderRadius: 999,
              border: '1.5px solid var(--color-accent-2)',
              background: 'transparent', color: 'var(--color-accent-2-700)', cursor: 'pointer',
            }}
          >
            Compare with current draft
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Compare modal ──────────────────────────────────────────────────

function CompareModal({ versions, docContent, defaultA, defaultB, onClose }: {
  versions: PhilosophyVersion[]
  docContent: string
  defaultA: string   // version id or 'draft'
  defaultB: string   // version id or 'draft'
  onClose: () => void
}) {
  const [selA, setSelA] = useState(defaultA)
  const [selB, setSelB] = useState(defaultB)

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  function textFor(id: string): string {
    if (id === 'draft') return docContent
    return versions.find(v => v.id === id)?.content ?? ''
  }

  function labelFor(id: string): string {
    if (id === 'draft') return 'Current draft'
    const v = versions.find(v => v.id === id)
    return v ? `Version ${v.version_number}` : '?'
  }

  const textA = textFor(selA)
  const textB = textFor(selB)
  const changes = diffWords(textA, textB)
  const addedCount   = changes.filter(c => c.added).length
  const removedCount = changes.filter(c => c.removed).length
  const unchanged    = addedCount === 0 && removedCount === 0

  const SELECT_STYLE: React.CSSProperties = {
    fontSize: 12, fontWeight: 500,
    padding: '6px 10px',
    borderRadius: 999,
    border: '1.5px solid var(--color-divider)',
    background: 'var(--color-bg)',
    color: 'var(--color-text)',
    outline: 'none',
    cursor: 'pointer',
    minWidth: 0,
  }

  // Option list: all versions newest-first, then draft
  const options = [
    ...versions.map(v => ({
      value: v.id,
      label: `Version ${v.version_number} — ${shortDate(v.created_at)}${v.note ? ` — ${v.note}` : ''}`,
    })),
    { value: 'draft', label: 'Current draft' },
  ]

  return (
    <div
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
      style={{
        position: 'fixed', inset: 0, zIndex: 50,
        background: 'rgba(0,0,0,0.45)',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
        overflowY: 'auto',
        padding: 'var(--space-6) var(--space-3)',
      }}
    >
      <div style={{
        background: 'var(--color-surface)',
        borderRadius: 'calc(var(--radius-lg) * 1.15)',
        boxShadow: '0 8px 40px rgba(0,0,0,0.18)',
        width: '100%',
        maxWidth: 920,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}>
        {/* Header */}
        <div style={{
          padding: 'var(--space-3) var(--space-4)',
          borderBottom: '1px solid var(--color-divider)',
          display: 'flex', alignItems: 'center', gap: 12,
        }}>
          <h2 style={{ margin: 0, flex: 1, fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>
            Compare versions
          </h2>
          <button
            onClick={onClose}
            style={{ fontSize: 18, lineHeight: 1, color: 'var(--color-neutral-400)', background: 'none', border: 'none', cursor: 'pointer', padding: '2px 6px' }}
          >
            ×
          </button>
        </div>

        {/* Selectors */}
        <div style={{
          padding: 'var(--space-3) var(--space-4)',
          borderBottom: '1px solid var(--color-divider)',
          display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 180 }}>
            <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--color-neutral-400)', letterSpacing: '0.07em', textTransform: 'uppercase', flexShrink: 0 }}>From</span>
            <select value={selA} onChange={e => setSelA(e.target.value)} style={{ ...SELECT_STYLE, flex: 1 }}>
              {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>

          {/* Swap */}
          <button
            onClick={() => { setSelA(selB); setSelB(selA) }}
            title="Swap"
            style={{ fontSize: 14, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-neutral-500)', padding: '4px 2px', flexShrink: 0 }}
          >
            ⇄
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 180 }}>
            <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--color-neutral-400)', letterSpacing: '0.07em', textTransform: 'uppercase', flexShrink: 0 }}>To</span>
            <select value={selB} onChange={e => setSelB(e.target.value)} style={{ ...SELECT_STYLE, flex: 1 }}>
              {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>

          {/* Change summary */}
          <div style={{ fontSize: 11, color: 'var(--color-neutral-400)', flexShrink: 0, marginLeft: 'auto' }}>
            {unchanged
              ? 'Identical'
              : [
                  addedCount   > 0 && <span key="a" style={{ color: 'var(--color-accent-2-700)' }}>+{addedCount}</span>,
                  addedCount   > 0 && removedCount > 0 && <span key="sep"> · </span>,
                  removedCount > 0 && <span key="r" style={{ color: 'var(--color-accent-700)' }}>−{removedCount}</span>,
                ]}
          </div>
        </div>

        {/* Diff panels — 2-col on md, 1-col on mobile */}
        {unchanged ? (
          <div style={{ padding: 'var(--space-6) var(--space-4)', textAlign: 'center', fontSize: 13, color: 'var(--color-neutral-400)', fontStyle: 'italic' }}>
            These two versions are identical.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2" style={{ maxHeight: '62vh', overflow: 'hidden' }}>
            {/* Left — "From" */}
            <div style={{
              borderRight: '1px solid var(--color-divider)',
              display: 'flex', flexDirection: 'column',
              maxHeight: '62vh',
            }}>
              <div style={{
                padding: 'var(--space-2) var(--space-4)',
                borderBottom: '1px solid var(--color-divider)',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-neutral-500)' }}>
                  {labelFor(selA)}
                </span>
                {removedCount > 0 && (
                  <span style={{ fontSize: 10, color: 'var(--color-accent-700)', background: 'var(--color-accent-100)', padding: '1px 6px', borderRadius: 999 }}>
                    {removedCount} removed
                  </span>
                )}
              </div>
              <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--space-4)' }}>
                <DiffPanel oldText={textA} newText={textB} side="left" />
              </div>
            </div>

            {/* Right — "To" */}
            <div style={{ display: 'flex', flexDirection: 'column', maxHeight: '62vh' }}>
              <div style={{
                padding: 'var(--space-2) var(--space-4)',
                borderBottom: '1px solid var(--color-divider)',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-neutral-500)' }}>
                  {labelFor(selB)}
                </span>
                {addedCount > 0 && (
                  <span style={{ fontSize: 10, color: 'var(--color-accent-2-700)', background: 'var(--color-accent-2-100)', padding: '1px 6px', borderRadius: 999 }}>
                    {addedCount} added
                  </span>
                )}
              </div>
              <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--space-4)' }}>
                <DiffPanel oldText={textA} newText={textB} side="right" />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Synthesis modal ───────────────────────────────────────────────
// Walks through: select reflections → generating → diff result + accept/edit/discard

function SynthesisModal({ reflections, latestVersion, currentDraft, onAccept, onClose }: {
  reflections: PhilosophyReflection[]
  latestVersion: PhilosophyVersion | null
  currentDraft: string
  onAccept: (proposedDraft: string, usedRefIds: string[]) => void
  onClose: () => void
}) {
  type Phase = 'select' | 'generating' | 'result'

  const cutoff = latestVersion ? new Date(latestVersion.created_at) : null

  const [phase, setPhase]             = useState<Phase>('select')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() =>
    new Set(reflections.filter(r => !cutoff || new Date(r.created_at) > cutoff).map(r => r.id))
  )
  const [result, setResult]     = useState<{ draft: string; changes: string } | null>(null)
  const [editing, setEditing]   = useState(false)
  const [editText, setEditText] = useState('')
  const [error, setError]       = useState<string | null>(null)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && phase !== 'generating') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, phase])

  const selectedReflections = reflections.filter(r => selectedIds.has(r.id))

  async function generate() {
    if (selectedReflections.length === 0) return
    setPhase('generating')
    setError(null)
    try {
      const data = await generateSynthesis(
        currentDraft,
        selectedReflections.map(r => ({ date: formatDate(r.created_at), content: r.content }))
      )
      setResult(data)
      setEditText(data.draft)
      setPhase('result')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
      setPhase('select')
    }
  }

  const BTN_OUTLINE: React.CSSProperties = {
    fontSize: 13, fontWeight: 500, padding: '6px 14px', borderRadius: 999,
    border: '1.5px solid var(--color-divider)',
    background: 'transparent', color: 'var(--color-neutral-600)', cursor: 'pointer',
  }

  return (
    <div
      onClick={e => { if (e.target === e.currentTarget && phase !== 'generating') onClose() }}
      style={{
        position: 'fixed', inset: 0, zIndex: 50,
        background: 'rgba(0,0,0,0.45)',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
        overflowY: 'auto',
        padding: 'var(--space-6) var(--space-3)',
      }}
    >
      <div style={{
        background: 'var(--color-surface)',
        borderRadius: 'calc(var(--radius-lg) * 1.15)',
        boxShadow: '0 8px 40px rgba(0,0,0,0.18)',
        width: '100%',
        maxWidth: phase === 'result' ? 920 : 560,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}>

        {/* Header */}
        <div style={{
          padding: 'var(--space-3) var(--space-4)',
          borderBottom: '1px solid var(--color-divider)',
          display: 'flex', alignItems: 'center', gap: 12,
        }}>
          <h2 style={{ margin: 0, flex: 1, fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>
            {phase === 'select' ? 'Synthesise reflections'
              : phase === 'generating' ? 'Synthesising…'
              : 'Proposed draft'}
          </h2>
          {phase !== 'generating' && (
            <button
              onClick={onClose}
              style={{ fontSize: 18, lineHeight: 1, color: 'var(--color-neutral-400)', background: 'none', border: 'none', cursor: 'pointer', padding: '2px 6px' }}
            >
              ×
            </button>
          )}
        </div>

        {/* ── Select phase ── */}
        {phase === 'select' && (
          <>
            <div style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--color-neutral-500)', lineHeight: 1.5 }}>
                {latestVersion
                  ? `Reflections since Version ${latestVersion.version_number} are pre-selected. Adjust as needed.`
                  : 'Select which reflections to incorporate into the synthesis.'}
              </p>

              {reflections.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--color-neutral-400)', fontStyle: 'italic', margin: 0 }}>
                  No reflections yet — add some first.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 300, overflowY: 'auto' }}>
                  {reflections.map(r => {
                    const checked = selectedIds.has(r.id)
                    const isNew   = !cutoff || new Date(r.created_at) > cutoff
                    return (
                      <label key={r.id} style={{
                        display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer',
                        padding: '6px 8px', borderRadius: 'var(--radius-md)',
                        background: checked ? 'var(--color-accent-2-100)' : 'var(--color-surface)',
                        border: `1px solid ${checked ? 'var(--color-accent-2-300)' : 'var(--color-divider)'}`,
                        transition: 'background 0.1s, border-color 0.1s',
                      }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setSelectedIds(prev => {
                            const next = new Set(prev)
                            if (next.has(r.id)) next.delete(r.id); else next.add(r.id)
                            return next
                          })}
                          style={{ marginTop: 2, accentColor: 'var(--color-accent-2)', flexShrink: 0 }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 1 }}>
                            <p style={{ margin: 0, fontSize: 10, fontWeight: 600, color: checked ? 'var(--color-accent-2-700)' : 'var(--color-neutral-400)' }}>
                              {shortDate(r.created_at)}
                            </p>
                            {isNew && (
                              <span style={{
                                fontSize: 9, fontWeight: 700, padding: '0 4px', borderRadius: 999,
                                background: 'var(--color-accent-2-200)', color: 'var(--color-accent-2-800)',
                                textTransform: 'uppercase', letterSpacing: '0.06em',
                              }}>
                                New
                              </span>
                            )}
                          </div>
                          <p style={{ margin: 0, fontSize: 12, lineHeight: 1.45, color: 'var(--color-text)', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                            {r.content}
                          </p>
                        </div>
                      </label>
                    )
                  })}
                </div>
              )}

              {error && (
                <p style={{
                  margin: 0, fontSize: 12, color: 'var(--color-accent-700)',
                  background: 'var(--color-accent-100)', padding: '8px 12px',
                  borderRadius: 'var(--radius-md)', lineHeight: 1.5,
                }}>
                  {error}
                </p>
              )}
            </div>

            <div style={{
              padding: 'var(--space-3) var(--space-4)',
              borderTop: '1px solid var(--color-divider)',
              display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)',
            }}>
              <button onClick={onClose} style={{ fontSize: 13, color: 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 12px' }}>
                Cancel
              </button>
              <button
                onClick={generate}
                disabled={selectedReflections.length === 0 || !currentDraft.trim()}
                style={{
                  fontSize: 13, fontWeight: 600, padding: '7px 18px', borderRadius: 999,
                  background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none',
                  cursor: selectedReflections.length === 0 || !currentDraft.trim() ? 'not-allowed' : 'pointer',
                  opacity: selectedReflections.length === 0 || !currentDraft.trim() ? 0.5 : 1,
                }}
              >
                Generate ({selectedReflections.length})
              </button>
            </div>
          </>
        )}

        {/* ── Generating phase ── */}
        {phase === 'generating' && (
          <div style={{ padding: 'var(--space-8) var(--space-4)', textAlign: 'center' }}>
            <p style={{ margin: '0 0 var(--space-2)', fontSize: 13, color: 'var(--color-neutral-500)', fontStyle: 'italic' }}>
              Synthesising {selectedReflections.length} reflection{selectedReflections.length !== 1 ? 's' : ''}…
            </p>
            <p style={{ margin: 0, fontSize: 11, color: 'var(--color-neutral-400)' }}>
              Usually takes 15–30 seconds.
            </p>
          </div>
        )}

        {/* ── Result phase ── */}
        {phase === 'result' && result && (
          <>
            {/* What changed */}
            {result.changes && (
              <div style={{
                padding: 'var(--space-3) var(--space-4)',
                borderBottom: '1px solid var(--color-divider)',
                background: 'var(--color-accent-2-100)',
              }}>
                <p style={{ margin: '0 0 var(--space-2)', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--color-accent-2-700)' }}>
                  What changed
                </p>
                <p style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: 'var(--color-accent-2-900)', whiteSpace: 'pre-wrap' }}>
                  {result.changes}
                </p>
              </div>
            )}

            {/* Diff panels */}
            <div className="grid grid-cols-1 md:grid-cols-2" style={{ maxHeight: '55vh', overflow: 'hidden' }}>
              {/* Left — current */}
              <div style={{ borderRight: '1px solid var(--color-divider)', display: 'flex', flexDirection: 'column', maxHeight: '55vh' }}>
                <div style={{ padding: 'var(--space-2) var(--space-4)', borderBottom: '1px solid var(--color-divider)' }}>
                  <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-neutral-500)' }}>
                    {editing ? 'Current draft (reference)' : 'Current draft'}
                  </span>
                </div>
                <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--space-4)' }}>
                  {editing ? (
                    <p style={{ margin: 0, fontSize: 14, lineHeight: 1.65, whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: 'var(--color-neutral-600)', fontFamily: 'var(--font-body)' }}>
                      {currentDraft}
                    </p>
                  ) : (
                    <DiffPanel oldText={currentDraft} newText={result.draft} side="left" />
                  )}
                </div>
              </div>

              {/* Right — proposal / edit textarea */}
              <div style={{ display: 'flex', flexDirection: 'column', maxHeight: '55vh' }}>
                <div style={{ padding: 'var(--space-2) var(--space-4)', borderBottom: '1px solid var(--color-divider)' }}>
                  <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-neutral-500)' }}>
                    {editing ? 'Edit proposal' : 'Proposed draft'}
                  </span>
                </div>
                <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--space-4)' }}>
                  {editing ? (
                    <textarea
                      autoFocus
                      value={editText}
                      onChange={e => setEditText(e.target.value)}
                      style={{ ...TEXTAREA_BASE, resize: 'none', minHeight: 220, height: '100%', border: '1.5px solid var(--color-accent-2-300)', background: 'var(--color-bg)' }}
                    />
                  ) : (
                    <DiffPanel oldText={currentDraft} newText={result.draft} side="right" />
                  )}
                </div>
              </div>
            </div>

            {/* Action row */}
            <div style={{
              padding: 'var(--space-3) var(--space-4)',
              borderTop: '1px solid var(--color-divider)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)', flexWrap: 'wrap',
            }}>
              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                <button onClick={onClose} style={{ fontSize: 13, color: 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 10px' }}>
                  Discard
                </button>
                {editing ? (
                  <button onClick={() => { setEditing(false); setEditText(result.draft) }} style={BTN_OUTLINE}>
                    Cancel editing
                  </button>
                ) : (
                  <button onClick={() => { setEditing(true); setEditText(result.draft) }} style={BTN_OUTLINE}>
                    Edit
                  </button>
                )}
              </div>
              <button
                onClick={() => onAccept(editing ? editText : result.draft, [...selectedIds])}
                disabled={editing && !editText.trim()}
                style={{
                  fontSize: 13, fontWeight: 600, padding: '7px 20px', borderRadius: 999,
                  background: 'var(--color-accent-2)', color: 'var(--color-bg)', border: 'none',
                  cursor: editing && !editText.trim() ? 'not-allowed' : 'pointer',
                  opacity: editing && !editText.trim() ? 0.5 : 1,
                }}
              >
                {editing ? 'Accept edited version' : 'Accept'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// ── Philosophy page ────────────────────────────────────────────────

export default function Philosophy() {
  const { user } = useAuth()

  const [doc, setDoc]               = useState<PhilosophyDoc | null>(null)
  const [docContent, setDocContent] = useState('')
  const [docSaving, setDocSaving]   = useState(false)
  const [docSaved, setDocSaved]     = useState(false)

  const [reflections, setReflections]         = useState<PhilosophyReflection[]>([])
  const [showAddRef, setShowAddRef]           = useState(false)
  const [newRefContent, setNewRefContent]     = useState('')
  const [refSaving, setRefSaving]             = useState(false)

  const [versions, setVersions]               = useState<PhilosophyVersion[]>([])
  const [versionSources, setVersionSources]   = useState<PhilosophyVersionSource[]>([])
  const [showVersionForm, setShowVersionForm] = useState(false)
  const [versionNote, setVersionNote]         = useState('')
  const [versionSaving, setVersionSaving]     = useState(false)
  const [versionSavedNum, setVersionSavedNum] = useState<number | null>(null)
  const [selectedRefIds, setSelectedRefIds]   = useState<Set<string>>(new Set())

  // Version history panel
  const [showVersionHistory, setShowVersionHistory] = useState(false)

  // View modal
  const [viewingVersion, setViewingVersion] = useState<PhilosophyVersion | null>(null)

  // Compare modal — null = closed, object = open with these defaults
  const [compareState, setCompareState] = useState<{ a: string; b: string } | null>(null)

  // Synthesis modal
  const [showSynthesis, setShowSynthesis] = useState(false)

  // Nudge
  const [nudgeThreshold, setNudgeThreshold] = useState(() =>
    parseInt(localStorage.getItem(NUDGE_THRESHOLD_KEY) ?? '5', 10) || 5
  )
  const [nudgeDismissedRef, setNudgeDismissedRef] = useState(() =>
    localStorage.getItem(NUDGE_DISMISSED_KEY)
  )

  const [loading, setLoading] = useState(true)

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

  const isRecordingRef  = recordingField  === REFLECTION_FIELD
  const isProcessingRef = processingField === REFLECTION_FIELD
  const refDisplayValue = newRefContent

  useEffect(() => { if (user) fetchAll() }, [user?.id])

  async function fetchAll() {
    const [docRes, reflRes, verRes, srcRes] = await Promise.all([
      supabase.from('philosophy_doc').select('*').maybeSingle(),
      supabase
        .from('philosophy_reflections')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('philosophy_versions')
        .select('*')
        .order('version_number', { ascending: false })
        .limit(50),
      supabase.from('philosophy_version_sources').select('*'),
    ])
    if (docRes.data) {
      setDoc(docRes.data as PhilosophyDoc)
      setDocContent(docRes.data.content)
    }
    setReflections((reflRes.data ?? []) as PhilosophyReflection[])
    setVersions((verRes.data ?? []) as PhilosophyVersion[])
    setVersionSources((srcRes.data ?? []) as PhilosophyVersionSource[])
    setLoading(false)
  }

  async function saveDoc() {
    if (!user) return
    setDocSaving(true)
    const now = new Date().toISOString()
    const { data } = await supabase
      .from('philosophy_doc')
      .upsert({ user_id: user.id, content: docContent, updated_at: now }, { onConflict: 'user_id' })
      .select()
      .single()
    if (data) {
      setDoc(data as PhilosophyDoc)
      setDocSaved(true)
      setTimeout(() => setDocSaved(false), 2000)
    }
    setDocSaving(false)
  }

  async function saveVersion() {
    if (!user || !docContent.trim()) return
    setVersionSaving(true)
    const nextNum = versions.length > 0 ? versions[0].version_number + 1 : 1
    const { data } = await supabase
      .from('philosophy_versions')
      .insert({
        user_id:        user.id,
        version_number: nextNum,
        content:        docContent,
        note:           versionNote.trim() || null,
      })
      .select()
      .single()
    if (data) {
      const saved = data as PhilosophyVersion
      setVersions(prev => [saved, ...prev])
      setVersionSavedNum(nextNum)
      setVersionNote('')
      setShowVersionForm(false)
      setTimeout(() => setVersionSavedNum(null), 4000)
      if (selectedRefIds.size > 0) {
        const rows = [...selectedRefIds].map(rid => ({ version_id: saved.id, reflection_id: rid }))
        await supabase.from('philosophy_version_sources').insert(rows)
        setVersionSources(prev => [...prev, ...rows as PhilosophyVersionSource[]])
        setSelectedRefIds(new Set())
      }
    }
    setVersionSaving(false)
  }

  async function addReflection() {
    if (!user || !newRefContent.trim()) return
    setRefSaving(true)
    const { data } = await supabase
      .from('philosophy_reflections')
      .insert({ user_id: user.id, content: newRefContent.trim() })
      .select()
      .single()
    if (data) {
      setReflections(prev => [data as PhilosophyReflection, ...prev])
      cancelRecording()
      setNewRefContent('')
      setShowAddRef(false)
    }
    setRefSaving(false)
  }

  async function deleteReflection(id: string) {
    setReflections(prev => prev.filter(r => r.id !== id))
    await supabase.from('philosophy_reflections').delete().eq('id', id)
  }

  function handleAcceptSynthesis(proposedDraft: string, usedRefIds: string[]) {
    setDocContent(proposedDraft)
    setSelectedRefIds(new Set(usedRefIds))
    setShowSynthesis(false)
  }

  // Open compare with sensible defaults based on what triggered it.
  // If two or more versions exist, default is latest vs previous.
  // If only one version, default is that version vs current draft.
  function openCompareDefault() {
    if (versions.length >= 2) {
      setCompareState({ a: versions[1].id, b: versions[0].id })
    } else if (versions.length === 1) {
      setCompareState({ a: versions[0].id, b: 'draft' })
    }
  }

  const latestVersion      = versions.length > 0 ? versions[0] : null
  const draftMatchesLatest = latestVersion !== null && docContent.trim() === latestVersion.content.trim()

  const newSinceVersion = latestVersion
    ? reflections.filter(r => new Date(r.created_at) > new Date(latestVersion.created_at)).length
    : 0
  const nudgeActive = latestVersion !== null
    && newSinceVersion >= nudgeThreshold
    && nudgeDismissedRef !== reflections[0]?.id

  function dismissNudge() {
    const id = reflections[0]?.id ?? null
    if (id) {
      localStorage.setItem(NUDGE_DISMISSED_KEY, id)
      setNudgeDismissedRef(id)
    }
  }

  function handleNudgeThreshold(n: number) {
    const clamped = Math.max(1, Math.min(20, n))
    localStorage.setItem(NUDGE_THRESHOLD_KEY, String(clamped))
    setNudgeThreshold(clamped)
  }

  if (loading) return (
    <p style={{ padding: 'var(--space-8)', fontSize: 13, color: 'var(--color-neutral-500)' }}>Loading…</p>
  )

  return (
    <div style={{ maxWidth: 680, margin: '0 auto', padding: 'var(--space-6) var(--space-4) var(--space-8)' }}>

      {/* Header */}
      <div style={{ marginBottom: 'var(--space-6)' }}>
        <h1 style={{
          margin: 0,
          fontFamily: 'var(--font-heading)',
          fontSize: 28,
          fontWeight: 400,
          color: 'var(--color-text)',
          letterSpacing: '-0.02em',
          lineHeight: 1.2,
        }}>
          How I want to show up.
        </h1>
        <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--color-neutral-500)', lineHeight: 1.5 }}>
          Values, direction, and the kind of person I'm building toward.
        </p>
      </div>

      {/* ── Nudge banner ───────────────────────────────────── */}
      {nudgeActive && (
        <div style={{
          marginBottom: 'var(--space-3)',
          padding: 'var(--space-3) var(--space-4)',
          borderRadius: 'calc(var(--radius-lg) * 1.15)',
          background: 'var(--color-accent-2-100)',
          border: '1px solid var(--color-accent-2-300)',
          display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap',
        }}>
          <p style={{ margin: 0, flex: 1, fontSize: 13, color: 'var(--color-accent-2-800)', lineHeight: 1.5, minWidth: 200 }}>
            <strong>{newSinceVersion}</strong> new reflection{newSinceVersion !== 1 ? 's' : ''} since Version {latestVersion!.version_number}. Ready to synthesise?
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexShrink: 0 }}>
            <button
              onClick={() => setShowSynthesis(true)}
              style={{
                fontSize: 12, fontWeight: 600, padding: '5px 14px', borderRadius: 999,
                background: 'var(--color-accent-2)', color: 'var(--color-bg)', border: 'none', cursor: 'pointer',
              }}
            >
              ✦ Synthesise
            </button>
            <button
              onClick={dismissNudge}
              title="Dismiss until next reflection"
              style={{ fontSize: 16, lineHeight: 1, color: 'var(--color-accent-2-700)', background: 'none', border: 'none', cursor: 'pointer', padding: '2px 6px' }}
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* ── Core document ──────────────────────────────────── */}
      <div style={{
        background: 'var(--color-surface)',
        borderRadius: 'calc(var(--radius-lg) * 1.15)',
        boxShadow: 'var(--shadow-sm)',
        padding: 'var(--space-4)',
        marginBottom: 'var(--space-4)',
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 'var(--space-3)', gap: 8 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>
              Core document
            </h2>
            <p style={{ margin: '3px 0 0', fontSize: 11, color: 'var(--color-neutral-400)' }}>
              {doc ? `Last updated ${formatDate(doc.updated_at)}` : 'Not saved yet'}
            </p>
          </div>
          <span
            className="bg-organic-accent-2-100 text-organic-accent-2-800"
            style={{ fontSize: 10, padding: '2px 8px', borderRadius: 999, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', flexShrink: 0 }}
          >
            Living doc
          </span>
        </div>

        <textarea
          value={docContent}
          onChange={e => setDocContent(e.target.value)}
          placeholder="Write about who you are, what you value, and how you want to show up in your life and relationships — with Nicky, at work, and in yourself. Revise freely; this is yours alone."
          rows={14}
          style={{ ...TEXTAREA_BASE, resize: 'vertical' }}
        />

        {/* Version status line */}
        {latestVersion && (
          <p style={{ margin: 'var(--space-3) 0 0', fontSize: 11, color: 'var(--color-neutral-400)' }}>
            Version {latestVersion.version_number} · saved {formatDate(latestVersion.created_at)}
            {latestVersion.note && <span> · {latestVersion.note}</span>}
          </p>
        )}

        {/* Save-as-version confirmation flash */}
        {versionSavedNum !== null && (
          <p style={{ margin: 'var(--space-2) 0 0', fontSize: 12, fontWeight: 600, color: 'var(--color-accent-2-700)' }}>
            ✓ Saved as Version {versionSavedNum}
          </p>
        )}

        {/* Save as version — inline form */}
        {showVersionForm && (
          <div style={{
            marginTop: 'var(--space-3)',
            padding: 'var(--space-3)',
            borderRadius: 'var(--radius-md)',
            background: 'var(--color-bg)',
            border: '1.5px solid var(--color-divider)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-2)',
          }}>
            <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color: 'var(--color-neutral-500)', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              Save as Version {latestVersion ? latestVersion.version_number + 1 : 1}
            </p>
            <input
              autoFocus
              type="text"
              placeholder="Optional note — what changed or prompted this?"
              value={versionNote}
              onChange={e => setVersionNote(e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape') { setShowVersionForm(false); setVersionNote(''); setSelectedRefIds(new Set()) } }}
              style={{
                fontSize: 13,
                padding: '7px 12px',
                borderRadius: 999,
                border: '1px solid var(--color-divider)',
                background: 'var(--color-surface)',
                color: 'var(--color-text)',
                outline: 'none',
                width: '100%',
                boxSizing: 'border-box',
              }}
            />

            {/* Reflection picker */}
            {reflections.length > 0 && (
              <div>
                <p style={{ margin: '0 0 var(--space-2)', fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--color-neutral-400)' }}>
                  Tag reflections that informed this version
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 196, overflowY: 'auto' }}>
                  {reflections.map(r => {
                    const checked = selectedRefIds.has(r.id)
                    return (
                      <label
                        key={r.id}
                        style={{
                          display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer',
                          padding: '6px 8px', borderRadius: 'var(--radius-md)',
                          background: checked ? 'var(--color-accent-2-100)' : 'var(--color-surface)',
                          border: `1px solid ${checked ? 'var(--color-accent-2-300)' : 'var(--color-divider)'}`,
                          transition: 'background 0.1s, border-color 0.1s',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setSelectedRefIds(prev => {
                            const next = new Set(prev)
                            if (next.has(r.id)) next.delete(r.id); else next.add(r.id)
                            return next
                          })}
                          style={{ marginTop: 2, accentColor: 'var(--color-accent-2)', flexShrink: 0 }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <p style={{ margin: '0 0 1px', fontSize: 10, fontWeight: 600, color: checked ? 'var(--color-accent-2-700)' : 'var(--color-neutral-400)' }}>
                            {shortDate(r.created_at)}
                          </p>
                          <p style={{ margin: 0, fontSize: 12, lineHeight: 1.45, color: 'var(--color-text)', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                            {r.content}
                          </p>
                        </div>
                      </label>
                    )
                  })}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
              <button
                onClick={() => { setShowVersionForm(false); setVersionNote(''); setSelectedRefIds(new Set()) }}
                style={{ fontSize: 13, color: 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 10px' }}
              >
                Cancel
              </button>
              <button
                onClick={saveVersion}
                disabled={versionSaving}
                style={{
                  fontSize: 13, fontWeight: 600, padding: '7px 16px', borderRadius: 999,
                  background: 'var(--color-accent-2)', color: 'var(--color-bg)', border: 'none',
                  cursor: versionSaving ? 'not-allowed' : 'pointer', opacity: versionSaving ? 0.6 : 1,
                }}
              >
                {versionSaving ? 'Saving…' : 'Save version'}
              </button>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'var(--space-3)', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          {/* Left: synthesise + save as version + compare */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            {reflections.length > 0 && !showVersionForm && (
              <button
                onClick={() => setShowSynthesis(true)}
                style={{
                  fontSize: 12, fontWeight: 500, padding: '6px 14px', borderRadius: 999,
                  border: '1.5px solid var(--color-accent)',
                  background: 'transparent', color: 'var(--color-accent-700)', cursor: 'pointer',
                }}
              >
                ✦ Synthesise
              </button>
            )}
            {!showVersionForm && (
              <button
                onClick={() => setShowVersionForm(true)}
                disabled={draftMatchesLatest}
                title={draftMatchesLatest ? 'Draft is identical to the latest version' : 'Permanently save this draft as a new version'}
                style={{
                  fontSize: 12, fontWeight: 500, padding: '6px 14px', borderRadius: 999,
                  border: `1.5px solid ${draftMatchesLatest ? 'var(--color-divider)' : 'var(--color-accent-2)'}`,
                  background: 'transparent',
                  color: draftMatchesLatest ? 'var(--color-neutral-400)' : 'var(--color-accent-2-700)',
                  cursor: draftMatchesLatest ? 'default' : 'pointer',
                  transition: 'all 0.15s',
                }}
              >
                {draftMatchesLatest ? '✓ Up to date' : '⊕ Save as version'}
              </button>
            )}
            {versions.length >= 1 && !showVersionForm && (
              <button
                onClick={openCompareDefault}
                style={{
                  fontSize: 12, fontWeight: 500, padding: '6px 14px', borderRadius: 999,
                  border: '1.5px solid var(--color-divider)',
                  background: 'transparent', color: 'var(--color-neutral-500)', cursor: 'pointer',
                }}
              >
                Compare…
              </button>
            )}
          </div>

          {/* Right: draft save */}
          <button
            onClick={saveDoc}
            disabled={docSaving}
            style={{
              padding: '8px 22px', borderRadius: 999, fontSize: 13, fontWeight: 600, border: 'none',
              cursor: docSaving ? 'not-allowed' : 'pointer', opacity: docSaving ? 0.6 : 1,
              background: docSaved ? 'var(--color-accent-2)' : 'var(--color-accent)',
              color: 'var(--color-bg)', transition: 'all 0.2s',
            }}
          >
            {docSaved ? '✓ Saved' : docSaving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>

      {/* ── Version history ─────────────────────────────────── */}
      {versions.length > 0 && (
        <div style={{
          background: 'var(--color-surface)',
          borderRadius: 'calc(var(--radius-lg) * 1.15)',
          boxShadow: 'var(--shadow-sm)',
          overflow: 'hidden',
          marginBottom: 'var(--space-4)',
        }}>
          {/* Collapsible header */}
          <button
            onClick={() => setShowVersionHistory(v => !v)}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: 'var(--space-3) var(--space-4)',
              background: 'none', border: 'none', cursor: 'pointer',
              borderBottom: showVersionHistory ? '1px solid var(--color-divider)' : 'none',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>
                Version history
              </h2>
              <span style={{
                fontSize: 10, fontWeight: 600, padding: '1px 7px', borderRadius: 999,
                background: 'var(--color-accent-2-100)', color: 'var(--color-accent-2-800)',
              }}>
                {versions.length}
              </span>
            </div>
            <span style={{ fontSize: 12, color: 'var(--color-neutral-400)' }}>
              {showVersionHistory ? '▲' : '▼'}
            </span>
          </button>

          {/* Version rows */}
          {showVersionHistory && (
            <div>
              {versions.map((v, i) => (
                <div
                  key={v.id}
                  style={{
                    borderTop: i === 0 ? 'none' : '1px solid var(--color-divider)',
                    padding: 'var(--space-3) var(--space-4)',
                    background: 'var(--color-bg)',
                    display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12,
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2, flexWrap: 'wrap' }}>
                      <span style={{
                        fontSize: 11, fontWeight: 700, padding: '1px 7px', borderRadius: 999,
                        background: 'var(--color-accent-2-200)', color: 'var(--color-accent-2-900)',
                        flexShrink: 0,
                      }}>
                        v{v.version_number}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--color-neutral-500)' }}>
                        {formatDate(v.created_at)}
                      </span>
                    </div>
                    {v.note && (
                      <p style={{ margin: 0, fontSize: 12, color: 'var(--color-neutral-500)', fontStyle: 'italic', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {v.note}
                      </p>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 'var(--space-2)', flexShrink: 0 }}>
                    <button
                      onClick={() => setViewingVersion(v)}
                      style={{
                        fontSize: 12, padding: '4px 12px', borderRadius: 999,
                        border: '1.5px solid var(--color-divider)',
                        background: 'transparent', color: 'var(--color-neutral-600)', cursor: 'pointer',
                      }}
                    >
                      View
                    </button>
                    <button
                      onClick={() => {
                        // Compare this version against the next newer (index i-1), or draft if it's the latest
                        const b = i === 0 ? 'draft' : versions[i - 1].id
                        setCompareState({ a: v.id, b })
                      }}
                      style={{
                        fontSize: 12, padding: '4px 12px', borderRadius: 999,
                        border: '1.5px solid var(--color-divider)',
                        background: 'transparent', color: 'var(--color-neutral-600)', cursor: 'pointer',
                      }}
                    >
                      Compare
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Nudge threshold setting ────────────────────────── */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end',
        marginBottom: 'var(--space-4)',
      }}>
        <span style={{ fontSize: 11, color: 'var(--color-neutral-400)' }}>Nudge after</span>
        <input
          type="number"
          min={1} max={20}
          value={nudgeThreshold}
          onChange={e => handleNudgeThreshold(parseInt(e.target.value, 10))}
          style={{
            width: 44, fontSize: 12, textAlign: 'center',
            padding: '3px 6px', borderRadius: 999,
            border: '1px solid var(--color-divider)',
            background: 'var(--color-surface)', color: 'var(--color-text)', outline: 'none',
          }}
        />
        <span style={{ fontSize: 11, color: 'var(--color-neutral-400)' }}>new reflections</span>
      </div>

      {/* ── Reflections ────────────────────────────────────── */}
      <div style={{
        background: 'var(--color-surface)',
        borderRadius: 'calc(var(--radius-lg) * 1.15)',
        boxShadow: 'var(--shadow-sm)',
        overflow: 'hidden',
      }}>
        {/* Section header */}
        <div style={{
          padding: 'var(--space-3) var(--space-4)',
          borderBottom: '1px solid var(--color-divider)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>
              Reflections
            </h2>
            {reflections.length > 0 && (
              <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--color-neutral-400)' }}>
                {reflections.length} entr{reflections.length !== 1 ? 'ies' : 'y'}
              </p>
            )}
          </div>
          {!showAddRef && (
            <button
              onClick={() => setShowAddRef(true)}
              style={{ fontSize: 13, fontWeight: 600, padding: '6px 14px', borderRadius: 999, background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none', cursor: 'pointer' }}
            >
              + Add
            </button>
          )}
        </div>

        {/* Add reflection form */}
        {showAddRef && (
          <div style={{ padding: 'var(--space-4)', borderBottom: '1px solid var(--color-divider)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-2)' }}>
              <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color: 'var(--color-neutral-500)', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
              {supported && (
                <MicButton
                  isRecording={isRecordingRef}
                  isProcessing={isProcessingRef}
                  elapsedSeconds={isRecordingRef ? elapsedSeconds : 0}
                  audioLevel={isRecordingRef ? audioLevel : 0}
                  isRetry={retryField === REFLECTION_FIELD}
                  retryReason={retryField === REFLECTION_FIELD ? retryReason : null}
                  isError={errorField === REFLECTION_FIELD}
                  errorMessage={errorField === REFLECTION_FIELD ? errorMessage : null}
                  onStart={() => startRecording(REFLECTION_FIELD, text => {
                    setNewRefContent(prev => prev ? `${prev} ${text}` : text)
                  })}
                  onStop={stopRecording}
                  onRetry={retryField === REFLECTION_FIELD ? () => retryTranscribe(text => setNewRefContent(prev => prev ? `${prev} ${text}` : text)) : undefined}
                />
              )}
            </div>
            <textarea
              autoFocus
              value={refDisplayValue}
              onChange={e => { setNewRefContent(e.target.value) }}
              placeholder={isRecordingRef ? 'Recording…' : 'A reflection on where you are, where you\'re headed, or what\'s shifting in how you think about yourself and your life…'}
              rows={6}
              style={{
                ...TEXTAREA_BASE,
                resize: 'none',
                marginBottom: 'var(--space-3)',
                border: `1.5px solid ${isRecordingRef || isProcessingRef ? 'var(--color-accent-300)' : 'var(--color-divider)'}`,
                background: isRecordingRef ? 'var(--color-accent-100)' : 'var(--color-bg)',
                transition: 'border-color 0.15s, background 0.15s',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
              <button
                onClick={() => { cancelRecording(); setShowAddRef(false); setNewRefContent('') }}
                style={{ fontSize: 13, color: 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 12px' }}
              >
                Cancel
              </button>
              <button
                onClick={addReflection}
                disabled={refSaving || !newRefContent.trim()}
                style={{
                  fontSize: 13, fontWeight: 600, padding: '7px 18px', borderRadius: 999,
                  background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none',
                  cursor: refSaving || !newRefContent.trim() ? 'not-allowed' : 'pointer',
                  opacity: refSaving || !newRefContent.trim() ? 0.5 : 1,
                }}
              >
                {refSaving ? 'Saving…' : 'Save reflection'}
              </button>
            </div>
          </div>
        )}

        {/* Reflection list */}
        {reflections.length === 0 && !showAddRef ? (
          <p style={{ padding: 'var(--space-4)', fontSize: 13, color: 'var(--color-neutral-500)', fontStyle: 'italic', margin: 0 }}>
            No reflections yet. Add one when something shifts.
          </p>
        ) : (
          <div>
            {reflections.map((r, i) => (
              <div
                key={r.id}
                style={{
                  borderTop: i === 0 && !showAddRef ? 'none' : '1px solid var(--color-divider)',
                  padding: 'var(--space-4)',
                  background: 'var(--color-bg)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 'var(--space-2)' }}>
                  <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-neutral-500)' }}>
                    {formatDate(r.created_at)}
                  </span>
                  <button
                    onClick={() => deleteReflection(r.id)}
                    style={{ fontSize: 12, color: 'var(--color-neutral-400)', background: 'none', border: 'none', cursor: 'pointer', padding: '0 4px', flexShrink: 0 }}
                    title="Delete reflection"
                  >
                    ✕
                  </button>
                </div>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.65, color: 'var(--color-text)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {r.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Synthesis modal ────────────────────────────────── */}
      {showSynthesis && (
        <SynthesisModal
          reflections={reflections}
          latestVersion={latestVersion}
          currentDraft={docContent}
          onAccept={handleAcceptSynthesis}
          onClose={() => setShowSynthesis(false)}
        />
      )}

      {/* ── View modal ─────────────────────────────────────── */}
      {viewingVersion && (
        <VersionViewModal
          version={viewingVersion}
          sources={versionSources.filter(s => s.version_id === viewingVersion.id)}
          allReflections={reflections}
          onClose={() => setViewingVersion(null)}
          onCompareWithDraft={() => {
            setViewingVersion(null)
            setCompareState({ a: viewingVersion.id, b: 'draft' })
          }}
          onCompare={() => {
            setViewingVersion(null)
            // Default: this version vs the one before it, or vs draft if it's the oldest
            const idx = versions.findIndex(v => v.id === viewingVersion.id)
            const b = idx > 0 ? versions[idx - 1].id : 'draft'
            setCompareState({ a: viewingVersion.id, b })
          }}
        />
      )}

      {/* ── Compare modal ──────────────────────────────────── */}
      {compareState && (
        <CompareModal
          versions={versions}
          docContent={docContent}
          defaultA={compareState.a}
          defaultB={compareState.b}
          onClose={() => setCompareState(null)}
        />
      )}
    </div>
  )
}
