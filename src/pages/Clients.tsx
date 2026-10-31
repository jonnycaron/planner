import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { generateReview } from '../lib/claude'
import type { Client, ClientEvent, ClientContact } from '../types/database'

// ── Constants ──────────────────────────────────────────────

const POC_STATUSES = [
  'Discovery', 'Active POC', 'POV', 'Proposal',
  'Closed Won', 'Closed Lost', 'Nurture',
] as const

const AVATAR_PALETTES = [
  { bg: 'bg-organic-accent-200',   text: 'text-organic-accent-800'   },
  { bg: 'bg-organic-accent-2-200', text: 'text-organic-accent-2-800' },
  { bg: 'bg-organic-neutral-200',  text: 'text-organic-neutral-800'  },
]

// Status tag displayed in card header row (border variant for Discovery is fine as a span)
const ORG_POC: Record<string, string> = {
  'Active POC':  'bg-organic-accent-100 text-organic-accent-800',
  'POV':         'bg-organic-accent-100 text-organic-accent-800',
  'Proposal':    'bg-organic-neutral-100 text-organic-neutral-800',
  'Closed Won':  'bg-organic-accent-2-100 text-organic-accent-2-800',
  'Nurture':     'bg-organic-accent-2-100 text-organic-accent-2-800',
  'Closed Lost': 'bg-organic-neutral-200 text-organic-neutral-700',
  'Discovery':   'border border-organic-accent text-organic-accent',
}

// Stage selector active state — background-only (no border class so inline border:none works cleanly)
const STAGE_ACTIVE: Record<string, string> = {
  'Discovery':   'bg-organic-accent-100 text-organic-accent-700',
  'Active POC':  'bg-organic-accent-100 text-organic-accent-800',
  'POV':         'bg-organic-accent-100 text-organic-accent-800',
  'Proposal':    'bg-organic-neutral-100 text-organic-neutral-800',
  'Closed Won':  'bg-organic-accent-2-100 text-organic-accent-2-800',
  'Nurture':     'bg-organic-accent-2-100 text-organic-accent-2-800',
  'Closed Lost': 'bg-organic-neutral-200 text-organic-neutral-700',
}

const EVENT_TYPES = [
  'call', 'milestone', 'stakeholder_update', 'task_completed', 'next_steps',
] as const

const EVENT_META: Record<string, { label: string; tagCls: string; dotColor: string }> = {
  call:               { label: 'Call',               tagCls: 'bg-organic-accent-100 text-organic-accent-800',     dotColor: 'var(--color-accent)'       },
  milestone:          { label: 'Milestone',           tagCls: 'bg-organic-accent-2-100 text-organic-accent-2-800', dotColor: 'var(--color-accent-2)'     },
  stakeholder_update: { label: 'Stakeholder Update',  tagCls: 'bg-organic-accent-100 text-organic-accent-700',     dotColor: 'var(--color-accent-300)'   },
  task_completed:     { label: 'Task Completed',      tagCls: 'bg-organic-accent-2-100 text-organic-accent-2-700', dotColor: 'var(--color-accent-2-400)' },
  next_steps:         { label: 'Next Steps',          tagCls: 'bg-organic-neutral-100 text-organic-neutral-700',   dotColor: 'var(--color-neutral-400)'  },
}

const TODAY = new Date().toISOString().split('T')[0]

const INPUT_STYLE: React.CSSProperties = {
  fontSize: 13,
  padding: '7px 12px',
  borderRadius: 999,
  border: '1px solid var(--color-divider)',
  background: 'var(--color-bg)',
  color: 'var(--color-text)',
  outline: 'none',
  width: '100%',
  boxSizing: 'border-box',
}

// ── AI Summary Modal ───────────────────────────────────────

function AiSummaryModal({
  text, loading, onClose,
}: { text: string; loading: boolean; onClose: () => void }) {
  const [copied, setCopied] = useState(false)

  function copy() {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--space-4)' }}
      onClick={onClose}
    >
      <div
        style={{
          background: 'var(--color-bg)',
          borderRadius: 'calc(var(--radius-lg) * 1.15)',
          boxShadow: 'var(--shadow-md, var(--shadow-sm))',
          maxWidth: 520,
          width: '100%',
          padding: 'var(--space-5)',
        }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 'var(--space-4)', gap: 'var(--space-3)' }}>
          <div>
            <h3 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 18, fontWeight: 400, color: 'var(--color-text)' }}>
              Activity Log
            </h3>
            <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--color-neutral-500)' }}>AI-generated · ready to paste</p>
          </div>
          <button
            onClick={onClose}
            style={{ fontSize: 16, color: 'var(--color-neutral-400)', background: 'none', border: 'none', cursor: 'pointer', lineHeight: 1, padding: 4 }}
          >
            ✕
          </button>
        </div>

        {loading ? (
          <div style={{ padding: 'var(--space-8)', textAlign: 'center', fontSize: 13, color: 'var(--color-neutral-400)' }}>
            Generating summary…
          </div>
        ) : (
          <>
            <p style={{
              fontSize: 13,
              color: 'var(--color-text)',
              lineHeight: 1.7,
              background: 'var(--color-surface)',
              borderRadius: 'var(--radius-md)',
              padding: 'var(--space-4)',
              whiteSpace: 'pre-wrap',
              margin: 0,
            }}>
              {text}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
              <button
                onClick={onClose}
                style={{ fontSize: 13, color: 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 12px' }}
              >
                Close
              </button>
              <button
                onClick={copy}
                style={{ fontSize: 13, fontWeight: 600, padding: '7px 18px', borderRadius: 999, background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none', cursor: 'pointer' }}
              >
                {copied ? '✓ Copied!' : 'Copy'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// ── Client card ────────────────────────────────────────────

function ClientCard({
  client, userId, idx, onStatusChange, onDelete,
}: {
  client: Client
  userId: string
  idx: number
  onStatusChange: (id: string, status: string) => void
  onDelete: (id: string) => void
}) {
  const [expanded, setExpanded]           = useState(false)
  const [activeTab, setActiveTab]         = useState<'timeline' | 'stakeholders'>('timeline')
  const [events, setEvents]               = useState<ClientEvent[]>([])
  const [contacts, setContacts]           = useState<ClientContact[]>([])
  const [loadingDetail, setLoadingDetail] = useState(false)

  // Log event form
  const [showLogForm, setShowLogForm] = useState(false)
  const [logForm, setLogForm] = useState({
    event_type: 'call' as string,
    title: '',
    notes: '',
    stakeholders: '',
    event_date: TODAY,
  })
  const [saving, setSaving] = useState(false)

  // AI modal
  const [aiText, setAiText]           = useState('')
  const [aiLoading, setAiLoading]     = useState(false)
  const [showAiModal, setShowAiModal] = useState(false)

  // Add contact form
  const [showAddContact, setShowAddContact] = useState(false)
  const [contactForm, setContactForm]       = useState({ name: '', role: '', notes: '' })

  async function loadDetail() {
    setLoadingDetail(true)
    const [evRes, coRes] = await Promise.all([
      supabase
        .from('client_events')
        .select('*')
        .eq('client_id', client.id)
        .order('event_date', { ascending: false }),
      supabase
        .from('client_contacts')
        .select('*')
        .eq('client_id', client.id)
        .order('created_at', { ascending: true }),
    ])
    setEvents(evRes.data ?? [])
    setContacts(coRes.data ?? [])
    setLoadingDetail(false)
  }

  function toggle() {
    if (!expanded) loadDetail()
    setExpanded(e => !e)
  }

  // Saves the event only — no AI involved
  async function saveEvent() {
    if (!logForm.title.trim()) return
    setSaving(true)

    const payload = {
      client_id:    client.id,
      user_id:      userId,
      event_type:   logForm.event_type,
      title:        logForm.title.trim(),
      notes:        logForm.notes.trim() || null,
      stakeholders: logForm.stakeholders.trim() || null,
      event_date:   logForm.event_date,
    }

    const { error } = await supabase.from('client_events').insert(payload)

    if (error) {
      alert(`Failed to log event: ${error.message}`)
      setSaving(false)
      return
    }

    // Build the display object locally — don't depend on select-after-insert
    const newEvent: ClientEvent = {
      id:           crypto.randomUUID(),
      created_at:   new Date().toISOString(),
      ...payload,
    }
    setEvents(prev => [newEvent, ...prev])
    setShowLogForm(false)
    setLogForm({ event_type: 'call', title: '', notes: '', stakeholders: '', event_date: TODAY })
    setSaving(false)
  }

  // Summarises the client's full event history — separate deliberate action
  async function generateSummary() {
    if (events.length === 0) return
    setAiLoading(true)
    setShowAiModal(true)
    try {
      const timeline = events
        .slice()
        .sort((a, b) => a.event_date.localeCompare(b.event_date))
        .map(ev => [
          `[${ev.event_date}] ${EVENT_META[ev.event_type]?.label ?? ev.event_type}: ${ev.title}`,
          ev.notes        && `Notes: ${ev.notes}`,
          ev.stakeholders && `Stakeholders: ${ev.stakeholders}`,
        ].filter(Boolean).join(' | '))
        .join('\n')

      const prompt =
        `Write a Salesforce activity log entry summarising the full engagement history for client "${client.name}". ` +
        `Format: 3–4 sentences, professional tone, past tense, covering key milestones, outcomes, and current deal status. ` +
        `Events:\n${timeline}`

      const text = await generateReview(prompt)
      setAiText(text)
    } catch {
      setAiText('Failed to generate summary. Check that VITE_ANTHROPIC_API_KEY is set.')
    }
    setAiLoading(false)
  }

  async function deleteClient() {
    // Fetch event count for accurate confirmation message
    const { count } = await supabase
      .from('client_events')
      .select('*', { count: 'exact', head: true })
      .eq('client_id', client.id)

    const n = count ?? 0
    const confirmed = window.confirm(
      `Delete "${client.name}"?\n\n` +
      `This will permanently delete this client and ${n} logged event${n !== 1 ? 's' : ''}. ` +
      `This cannot be undone.`
    )
    if (!confirmed) return

    // Delete dependents before the client to avoid FK errors
    await supabase.from('client_events').delete().eq('client_id', client.id)
    await supabase.from('client_contacts').delete().eq('client_id', client.id)
    await supabase.from('clients').delete().eq('id', client.id)
    onDelete(client.id)
  }

  async function saveContact() {
    if (!contactForm.name.trim()) return

    const payload = {
      client_id: client.id,
      user_id:   userId,
      name:      contactForm.name.trim(),
      role:      contactForm.role.trim() || null,
      notes:     contactForm.notes.trim() || null,
    }

    const { error } = await supabase.from('client_contacts').insert(payload)

    if (error) {
      alert(`Failed to add contact: ${error.message}`)
      return
    }

    const newContact: ClientContact = {
      id:         crypto.randomUUID(),
      created_at: new Date().toISOString(),
      ...payload,
    }
    setContacts(prev => [...prev, newContact])
    setShowAddContact(false)
    setContactForm({ name: '', role: '', notes: '' })
  }

  async function deleteContact(id: string) {
    await supabase.from('client_contacts').delete().eq('id', id)
    setContacts(prev => prev.filter(c => c.id !== id))
  }

  async function updateStatus(status: string) {
    await supabase.from('clients').update({ poc_status: status }).eq('id', client.id)
    onStatusChange(client.id, status)
  }

  const pocStatus = client.poc_status ?? 'Discovery'
  const pal = AVATAR_PALETTES[idx % AVATAR_PALETTES.length]

  return (
    <div style={{ background: 'var(--color-surface)', borderRadius: 'calc(var(--radius-lg) * 1.15)', boxShadow: 'var(--shadow-sm)', overflow: 'hidden' }}>

      {/* ── Card header ── */}
      <button
        onClick={toggle}
        className="hover:bg-organic-neutral-100 transition-colors"
        style={{ width: '100%', textAlign: 'left', padding: 'var(--space-3) var(--space-4)', background: 'none', border: 'none', cursor: 'pointer' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>

          {/* Avatar */}
          <div
            className={`flex items-center justify-center shrink-0 font-semibold ${pal.bg} ${pal.text}`}
            style={{ width: 40, height: 40, borderRadius: '50%', fontSize: 15 }}
          >
            {client.name[0].toUpperCase()}
          </div>

          {/* Name + contact info */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--color-text)', lineHeight: 1.3 }}>
                {client.name}
              </span>
              {client.company && (
                <span style={{ fontSize: 12, color: 'var(--color-neutral-500)' }}>· {client.company}</span>
              )}
            </div>
            {(client.email || client.phone) && (
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-neutral-400)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {[client.email, client.phone].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>

          {/* Status tag + chevron */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <span
              className={ORG_POC[pocStatus] ?? 'bg-organic-neutral-100 text-organic-neutral-700'}
              style={{ fontSize: 11, padding: '3px 10px', borderRadius: 999, fontWeight: 600, whiteSpace: 'nowrap' }}
            >
              {pocStatus}
            </span>
            <span style={{ fontSize: 10, color: 'var(--color-neutral-400)' }}>{expanded ? '▲' : '▼'}</span>
          </div>
        </div>
      </button>

      {/* ── Expanded section ── */}
      {expanded && (
        <div style={{ borderTop: '1px solid var(--color-divider)' }}>

          {/* Stage selector + Delete */}
          <div style={{
            padding: 'var(--space-3) var(--space-4)',
            background: 'var(--color-bg)',
            borderBottom: '1px solid var(--color-divider)',
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            flexWrap: 'wrap',
          }}>
            <span style={{
              fontSize: 11,
              fontFamily: 'var(--font-heading)',
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--color-neutral-400)',
              flexShrink: 0,
            }}>
              Stage
            </span>
            {POC_STATUSES.map(s => (
              <button
                key={s}
                onClick={() => updateStatus(s)}
                className={pocStatus === s
                  ? (STAGE_ACTIVE[s] ?? 'bg-organic-neutral-100 text-organic-neutral-800')
                  : 'bg-organic-neutral-100 text-organic-neutral-500 hover:bg-organic-neutral-200 transition-colors'}
                style={{
                  fontSize: 11,
                  padding: '3px 10px',
                  borderRadius: 999,
                  border: 'none',
                  cursor: 'pointer',
                  fontWeight: pocStatus === s ? 600 : 400,
                }}
              >
                {s}
              </button>
            ))}
            <button
              onClick={deleteClient}
              style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--color-accent-600)', background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0, padding: '3px 0' }}
              onMouseEnter={e => (e.currentTarget.style.color = '#b91c1c')}
              onMouseLeave={e => (e.currentTarget.style.color = 'var(--color-accent-600)')}
            >
              Delete
            </button>
          </div>

          {/* Tab bar */}
          <div style={{ display: 'flex', borderBottom: '1px solid var(--color-divider)' }}>
            {(['timeline', 'stakeholders'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                style={{
                  padding: 'var(--space-3) var(--space-4)',
                  fontSize: 13,
                  fontWeight: activeTab === tab ? 600 : 400,
                  border: 'none',
                  borderBottom: activeTab === tab ? '2px solid var(--color-accent)' : '2px solid transparent',
                  background: 'none',
                  cursor: 'pointer',
                  color: activeTab === tab ? 'var(--color-accent)' : 'var(--color-neutral-500)',
                  transition: 'color 0.12s',
                }}
              >
                {tab === 'timeline' ? 'Timeline' : 'Stakeholders'}
              </button>
            ))}
          </div>

          {/* Tab content */}
          {loadingDetail ? (
            <div style={{ padding: 'var(--space-8)', textAlign: 'center', fontSize: 13, color: 'var(--color-neutral-400)' }}>
              Loading…
            </div>

          ) : activeTab === 'timeline' ? (
            /* ── Timeline tab ── */
            <div style={{ padding: 'var(--space-4)' }}>

              {/* Action buttons — Log Event and Generate Summary are independent */}
              <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-4)', flexWrap: 'wrap' }}>
                {!showLogForm && (
                  <button
                    onClick={() => setShowLogForm(true)}
                    style={{
                      fontSize: 13, fontWeight: 600, padding: '7px 16px', borderRadius: 999,
                      background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none', cursor: 'pointer',
                    }}
                  >
                    + Log Event
                  </button>
                )}
                {events.length > 0 && (
                  <button
                    onClick={generateSummary}
                    style={{
                      fontSize: 13, fontWeight: 500, padding: '7px 16px', borderRadius: 999,
                      background: 'var(--color-bg)', color: 'var(--color-text)',
                      border: '1px solid var(--color-divider)', cursor: 'pointer',
                    }}
                  >
                    Generate Summary
                  </button>
                )}
              </div>

              {/* Log event form */}
              {showLogForm && (
                <div style={{
                  marginBottom: 'var(--space-5)',
                  padding: 'var(--space-4)',
                  background: 'var(--color-bg)',
                  borderRadius: 'calc(var(--radius-lg) * 1.15)',
                  border: '1px solid var(--color-divider)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--space-3)',
                }}>
                  <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                    <select
                      value={logForm.event_type}
                      onChange={e => setLogForm(f => ({ ...f, event_type: e.target.value }))}
                      style={{ ...INPUT_STYLE, width: 'auto', flex: 1, minWidth: 140 }}
                    >
                      {EVENT_TYPES.map(t => (
                        <option key={t} value={t}>{EVENT_META[t].label}</option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={logForm.event_date}
                      onChange={e => setLogForm(f => ({ ...f, event_date: e.target.value }))}
                      style={{ ...INPUT_STYLE, width: 'auto', flex: 1, minWidth: 130 }}
                    />
                  </div>
                  <input
                    autoFocus
                    placeholder="Event title *"
                    value={logForm.title}
                    onChange={e => setLogForm(f => ({ ...f, title: e.target.value }))}
                    style={INPUT_STYLE}
                  />
                  <textarea
                    placeholder="Notes (outcome, discussion points…)"
                    value={logForm.notes}
                    onChange={e => setLogForm(f => ({ ...f, notes: e.target.value }))}
                    rows={3}
                    style={{
                      fontSize: 13,
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--color-divider)',
                      background: 'var(--color-bg)',
                      color: 'var(--color-text)',
                      outline: 'none',
                      resize: 'none',
                      width: '100%',
                      boxSizing: 'border-box',
                    }}
                  />
                  <input
                    placeholder="Stakeholders (e.g. John Smith, Jane Doe)"
                    value={logForm.stakeholders}
                    onChange={e => setLogForm(f => ({ ...f, stakeholders: e.target.value }))}
                    style={INPUT_STYLE}
                  />
                  <div style={{ display: 'flex', gap: 'var(--space-2)', justifyContent: 'flex-end' }}>
                    <button
                      onClick={() => setShowLogForm(false)}
                      style={{ fontSize: 13, color: 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 12px' }}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={saveEvent}
                      disabled={saving || !logForm.title.trim()}
                      style={{
                        fontSize: 13, fontWeight: 600, padding: '7px 18px', borderRadius: 999,
                        background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none',
                        cursor: saving || !logForm.title.trim() ? 'default' : 'pointer',
                        opacity: saving || !logForm.title.trim() ? 0.5 : 1,
                      }}
                    >
                      {saving ? 'Saving…' : 'Log Event'}
                    </button>
                  </div>
                </div>
              )}

              {/* Timeline */}
              {events.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--color-neutral-500)', fontStyle: 'italic', padding: 'var(--space-4) 0', margin: 0 }}>
                  No events logged yet. Use "+ Log Event" to record calls, milestones, and updates.
                </p>
              ) : (
                <div>
                  {events.map((ev, i) => {
                    const meta = EVENT_META[ev.event_type]
                    return (
                      <div key={ev.id} style={{ display: 'flex', gap: 'var(--space-3)' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 3 }}>
                          <div style={{ width: 10, height: 10, borderRadius: '50%', background: meta?.dotColor ?? 'var(--color-neutral-400)', flexShrink: 0 }} />
                          {i < events.length - 1 && (
                            <div style={{ width: 1, flex: 1, background: 'var(--color-divider)', margin: '4px 0' }} />
                          )}
                        </div>
                        <div style={{ paddingBottom: 'var(--space-4)', flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 3 }}>
                            <span
                              className={meta?.tagCls ?? 'bg-organic-neutral-100 text-organic-neutral-700'}
                              style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, fontWeight: 500 }}
                            >
                              {meta?.label ?? ev.event_type}
                            </span>
                            <span style={{ fontSize: 11, color: 'var(--color-neutral-400)' }}>{ev.event_date}</span>
                          </div>
                          <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: 'var(--color-text)' }}>{ev.title}</p>
                          {ev.notes && (
                            <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--color-neutral-500)', lineHeight: 1.5 }}>{ev.notes}</p>
                          )}
                          {ev.stakeholders && (
                            <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--color-neutral-400)' }}>
                              <span style={{ fontWeight: 500 }}>Stakeholders:</span> {ev.stakeholders}
                            </p>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

          ) : (
            /* ── Stakeholders tab ── */
            <div style={{ padding: 'var(--space-4)' }}>
              {showAddContact ? (
                <div style={{
                  marginBottom: 'var(--space-4)',
                  padding: 'var(--space-4)',
                  background: 'var(--color-bg)',
                  borderRadius: 'calc(var(--radius-lg) * 1.15)',
                  border: '1px solid var(--color-divider)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--space-3)',
                }}>
                  <input
                    autoFocus
                    placeholder="Name *"
                    value={contactForm.name}
                    onChange={e => setContactForm(f => ({ ...f, name: e.target.value }))}
                    style={INPUT_STYLE}
                  />
                  <input
                    placeholder="Role (e.g. Champion, Economic Buyer, Technical Evaluator)"
                    value={contactForm.role}
                    onChange={e => setContactForm(f => ({ ...f, role: e.target.value }))}
                    style={INPUT_STYLE}
                  />
                  <textarea
                    placeholder="Notes"
                    value={contactForm.notes}
                    onChange={e => setContactForm(f => ({ ...f, notes: e.target.value }))}
                    rows={2}
                    style={{
                      fontSize: 13,
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--color-divider)',
                      background: 'var(--color-bg)',
                      color: 'var(--color-text)',
                      outline: 'none',
                      resize: 'none',
                      width: '100%',
                      boxSizing: 'border-box',
                    }}
                  />
                  <div style={{ display: 'flex', gap: 'var(--space-2)', justifyContent: 'flex-end' }}>
                    <button
                      onClick={() => setShowAddContact(false)}
                      style={{ fontSize: 13, color: 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 12px' }}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={saveContact}
                      disabled={!contactForm.name.trim()}
                      style={{
                        fontSize: 13, fontWeight: 600, padding: '7px 18px', borderRadius: 999,
                        background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none',
                        cursor: !contactForm.name.trim() ? 'default' : 'pointer',
                        opacity: !contactForm.name.trim() ? 0.5 : 1,
                      }}
                    >
                      Add Contact
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setShowAddContact(true)}
                  style={{
                    marginBottom: 'var(--space-4)',
                    fontSize: 13, fontWeight: 600, padding: '7px 16px', borderRadius: 999,
                    background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none', cursor: 'pointer',
                  }}
                >
                  + Add Contact
                </button>
              )}

              {contacts.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--color-neutral-500)', fontStyle: 'italic', padding: 'var(--space-2) 0', margin: 0 }}>
                  No contacts yet. Add stakeholders to track who's involved in this deal.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  {contacts.map((c, ci) => {
                    const cPal = AVATAR_PALETTES[ci % AVATAR_PALETTES.length]
                    return (
                      <div
                        key={c.id}
                        className="group"
                        style={{
                          display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)',
                          padding: 'var(--space-3)',
                          borderRadius: 'var(--radius-md)',
                          background: 'var(--color-surface)',
                        }}
                      >
                        <div
                          className={`flex items-center justify-center shrink-0 font-semibold ${cPal.bg} ${cPal.text}`}
                          style={{ width: 32, height: 32, borderRadius: '50%', fontSize: 13, marginTop: 1 }}
                        >
                          {c.name[0].toUpperCase()}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>{c.name}</p>
                          {c.role && (
                            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-accent)', fontWeight: 500 }}>{c.role}</p>
                          )}
                          {c.notes && (
                            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-neutral-500)' }}>{c.notes}</p>
                          )}
                        </div>
                        <button
                          onClick={() => deleteContact(c.id)}
                          className="opacity-0 group-hover:opacity-100 transition-opacity"
                          style={{ fontSize: 12, color: 'var(--color-neutral-400)', background: 'none', border: 'none', cursor: 'pointer', marginTop: 1 }}
                          onMouseEnter={e => (e.currentTarget.style.color = '#ef4444')}
                          onMouseLeave={e => (e.currentTarget.style.color = 'var(--color-neutral-400)')}
                        >
                          ✕
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* AI Summary Modal */}
      {showAiModal && (
        <AiSummaryModal
          text={aiText}
          loading={aiLoading}
          onClose={() => { setShowAiModal(false); setAiText('') }}
        />
      )}
    </div>
  )
}

// ── Add Client Form ────────────────────────────────────────

function AddClientForm({
  userId, onAdd, onCancel,
}: {
  userId: string
  onAdd: (c: Client) => void
  onCancel: () => void
}) {
  const [form, setForm] = useState({ name: '', company: '', email: '', phone: '' })
  const [saving, setSaving] = useState(false)

  async function save() {
    if (!form.name.trim()) return
    setSaving(true)
    const { data } = await supabase
      .from('clients')
      .insert({
        user_id: userId,
        name:    form.name.trim(),
        company: form.company.trim() || null,
        email:   form.email.trim()   || null,
        phone:   form.phone.trim()   || null,
      })
      .select()
      .single()
    if (data) onAdd(data as Client)
    setSaving(false)
  }

  return (
    <div style={{
      marginBottom: 'var(--space-4)',
      padding: 'var(--space-4)',
      background: 'var(--color-surface)',
      borderRadius: 'calc(var(--radius-lg) * 1.15)',
      boxShadow: 'var(--shadow-sm)',
      display: 'flex',
      flexDirection: 'column',
      gap: 'var(--space-3)',
    }}>
      <h3 style={{ margin: 0, fontSize: 15, fontFamily: 'var(--font-heading)', fontWeight: 400, color: 'var(--color-text)' }}>
        New Client
      </h3>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-2)' }}>
        <input
          autoFocus
          placeholder="Name *"
          value={form.name}
          onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
          onKeyDown={e => e.key === 'Enter' && save()}
          style={INPUT_STYLE}
        />
        <input
          placeholder="Company"
          value={form.company}
          onChange={e => setForm(f => ({ ...f, company: e.target.value }))}
          style={INPUT_STYLE}
        />
        <input
          placeholder="Email"
          type="email"
          value={form.email}
          onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
          style={INPUT_STYLE}
        />
        <input
          placeholder="Phone"
          value={form.phone}
          onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
          style={INPUT_STYLE}
        />
      </div>
      <div style={{ display: 'flex', gap: 'var(--space-2)', justifyContent: 'flex-end' }}>
        <button
          onClick={onCancel}
          style={{ fontSize: 13, color: 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 12px' }}
        >
          Cancel
        </button>
        <button
          onClick={save}
          disabled={!form.name.trim() || saving}
          style={{
            fontSize: 13, fontWeight: 600, padding: '7px 18px', borderRadius: 999,
            background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none',
            cursor: !form.name.trim() || saving ? 'default' : 'pointer',
            opacity: !form.name.trim() || saving ? 0.5 : 1,
          }}
        >
          {saving ? 'Saving…' : 'Add Client'}
        </button>
      </div>
    </div>
  )
}

// ── Closed clients collapsible section ─────────────────────

function ClosedSection({ title, clients, userId, tagCls, onStatusChange, onDelete }: {
  title: string
  clients: Client[]
  userId: string
  tagCls: string
  onStatusChange: (id: string, status: string) => void
  onDelete: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  if (clients.length === 0) return null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <button
        onClick={() => setOpen(o => !o)}
        className="hover:bg-organic-neutral-100 transition-colors"
        style={{
          display: 'flex', alignItems: 'center', gap: 8, padding: 'var(--space-2) var(--space-3)',
          background: 'var(--color-surface)', borderRadius: 'calc(var(--radius-lg) * 1.15)',
          boxShadow: 'var(--shadow-sm)', border: 'none', cursor: 'pointer', width: '100%',
        }}
      >
        <span className={tagCls} style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, fontWeight: 600, flexShrink: 0 }}>
          {title}
        </span>
        <span style={{ fontSize: 12, color: 'var(--color-neutral-500)', flex: 1, textAlign: 'left' }}>
          {clients.length} client{clients.length !== 1 ? 's' : ''}
        </span>
        <svg
          style={{ width: 16, height: 16, color: 'var(--color-neutral-400)', flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
          viewBox="0 0 20 20" fill="currentColor"
        >
          <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.09 1.03l-4.25 4.5a.75.75 0 01-1.09 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
        </svg>
      </button>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          {clients.map((c, i) => (
            <ClientCard key={c.id} client={c} userId={userId} idx={i} onStatusChange={onStatusChange} onDelete={onDelete} />
          ))}
        </div>
      )}
    </div>
  )
}

// ── Clients page ───────────────────────────────────────────

export default function Clients() {
  const { user } = useAuth()
  const [clients, setClients]         = useState<Client[]>([])
  const [loading, setLoading]         = useState(true)
  const [showAddForm, setShowAddForm] = useState(false)

  useEffect(() => {
    if (!user) return
    fetchClients()
  }, [user?.id])

  async function fetchClients() {
    const { data } = await supabase
      .from('clients')
      .select('*')
      .order('name')
    setClients((data ?? []) as Client[])
    setLoading(false)
  }

  function handleAdd(c: Client) {
    setClients(prev => [...prev, c].sort((a, b) => a.name.localeCompare(b.name)))
    setShowAddForm(false)
  }

  function handleStatusChange(id: string, status: string) {
    setClients(prev => prev.map(c => c.id === id ? { ...c, poc_status: status } : c))
  }

  function handleDelete(id: string) {
    setClients(prev => prev.filter(c => c.id !== id))
  }

  const activeClients = clients.filter(c => c.poc_status !== 'Closed Won' && c.poc_status !== 'Closed Lost')
  const closedWon     = clients.filter(c => c.poc_status === 'Closed Won')
  const closedLost    = clients.filter(c => c.poc_status === 'Closed Lost')

  const statusCounts = clients.reduce<Record<string, number>>((acc, c) => {
    const s = c.poc_status ?? 'Discovery'
    acc[s] = (acc[s] ?? 0) + 1
    return acc
  }, {})

  return (
    <div style={{ maxWidth: 680, margin: '0 auto', padding: 'var(--space-6) var(--space-4) var(--space-8)' }}>

      {/* Header */}
      <div style={{ marginBottom: 'var(--space-5)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-3)' }}>
          <div>
            <h1 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 28, fontWeight: 400, color: 'var(--color-text)', letterSpacing: '-0.02em' }}>
              Clients
            </h1>
            <p style={{ margin: '5px 0 0', fontSize: 13, color: 'var(--color-neutral-500)', lineHeight: 1.5 }}>
              Every relationship, tracked as reliably as your work.
            </p>
          </div>
          {!showAddForm && (
            <button
              onClick={() => setShowAddForm(true)}
              style={{
                fontSize: 13, fontWeight: 600, padding: '8px 18px', borderRadius: 999,
                background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none',
                cursor: 'pointer', flexShrink: 0,
              }}
            >
              + Add Client
            </button>
          )}
        </div>
      </div>

      {/* Pipeline summary bar */}
      {clients.length > 0 && (
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-4)' }}>
          {POC_STATUSES.filter(s => statusCounts[s]).map(s => (
            <span
              key={s}
              className={ORG_POC[s] ?? 'bg-organic-neutral-100 text-organic-neutral-700'}
              style={{ fontSize: 11, padding: '3px 10px', borderRadius: 999, fontWeight: 500 }}
            >
              {s} · {statusCounts[s]}
            </span>
          ))}
        </div>
      )}

      {/* Add client form */}
      {showAddForm && (
        <AddClientForm
          userId={user!.id}
          onAdd={handleAdd}
          onCancel={() => setShowAddForm(false)}
        />
      )}

      {/* Client list */}
      {loading ? (
        <p style={{ padding: 'var(--space-8)', textAlign: 'center', fontSize: 13, color: 'var(--color-neutral-500)' }}>
          Loading…
        </p>
      ) : clients.length === 0 ? (
        <p style={{ padding: 'var(--space-8)', textAlign: 'center', fontSize: 13, color: 'var(--color-neutral-500)', fontStyle: 'italic' }}>
          No clients yet. Add your first client to get started.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          {activeClients.map((c, i) => (
            <ClientCard
              key={c.id}
              client={c}
              userId={user!.id}
              idx={i}
              onStatusChange={handleStatusChange}
              onDelete={handleDelete}
            />
          ))}
          {(closedWon.length > 0 || closedLost.length > 0) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', marginTop: activeClients.length > 0 ? 'var(--space-2)' : 0 }}>
              <ClosedSection
                title="Closed Won"
                clients={closedWon}
                userId={user!.id}
                tagCls="bg-organic-accent-2-100 text-organic-accent-2-800"
                onStatusChange={handleStatusChange}
                onDelete={handleDelete}
              />
              <ClosedSection
                title="Closed Lost"
                clients={closedLost}
                userId={user!.id}
                tagCls="bg-organic-neutral-100 text-organic-neutral-700"
                onStatusChange={handleStatusChange}
                onDelete={handleDelete}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
