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

const POC_COLORS: Record<string, string> = {
  'Discovery':   'bg-blue-100 text-blue-700',
  'Active POC':  'bg-indigo-100 text-indigo-700',
  'POV':         'bg-purple-100 text-purple-700',
  'Proposal':    'bg-amber-100 text-amber-700',
  'Closed Won':  'bg-emerald-100 text-emerald-700',
  'Closed Lost': 'bg-red-100 text-red-700',
  'Nurture':     'bg-slate-100 text-slate-600',
}

const EVENT_TYPES = [
  'call', 'milestone', 'stakeholder_update', 'task_completed', 'next_steps',
] as const

const EVENT_META: Record<string, { label: string; color: string; dot: string }> = {
  call:               { label: 'Call',               color: 'bg-sky-100 text-sky-700',          dot: 'bg-sky-500'       },
  milestone:          { label: 'Milestone',           color: 'bg-emerald-100 text-emerald-700',  dot: 'bg-emerald-500'   },
  stakeholder_update: { label: 'Stakeholder Update',  color: 'bg-purple-100 text-purple-700',    dot: 'bg-purple-500'    },
  task_completed:     { label: 'Task Completed',      color: 'bg-indigo-100 text-indigo-700',    dot: 'bg-indigo-500'    },
  next_steps:         { label: 'Next Steps',          color: 'bg-amber-100 text-amber-700',      dot: 'bg-amber-500'     },
}

const TODAY = new Date().toISOString().split('T')[0]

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
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-semibold text-slate-900">Salesforce Activity Log</h3>
            <p className="text-xs text-slate-400 mt-0.5">AI-generated · ready to paste</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-lg leading-none">✕</button>
        </div>

        {loading ? (
          <div className="py-10 text-center text-slate-400 text-sm">Generating summary…</div>
        ) : (
          <>
            <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 rounded-xl p-4 whitespace-pre-wrap">
              {text}
            </p>
            <div className="flex justify-end gap-2 mt-4">
              <button
                onClick={onClose}
                className="text-sm text-slate-500 hover:text-slate-700 px-3 py-2"
              >
                Close
              </button>
              <button
                onClick={copy}
                className="text-sm bg-indigo-600 text-white px-4 py-2 rounded-xl hover:bg-indigo-700 transition-colors"
              >
                {copied ? '✓ Copied!' : 'Copy to Clipboard'}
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
  client, userId, onStatusChange, onDelete,
}: {
  client: Client
  userId: string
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

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      {/* ── Card header ── */}
      <button
        onClick={toggle}
        className="w-full flex items-center gap-4 px-5 py-4 hover:bg-slate-50 text-left transition-colors"
      >
        <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center shrink-0">
          <span className="text-sm font-bold text-indigo-700">
            {client.name[0].toUpperCase()}
          </span>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-slate-900 text-sm">{client.name}</span>
            {client.company && (
              <span className="text-xs text-slate-400">· {client.company}</span>
            )}
          </div>
          {(client.email || client.phone) && (
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              {[client.email, client.phone].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${POC_COLORS[pocStatus] ?? 'bg-slate-100 text-slate-600'}`}>
            {pocStatus}
          </span>
          <span className="text-slate-300 text-xs">{expanded ? '▲' : '▼'}</span>
        </div>
      </button>

      {/* ── Expanded section ── */}
      {expanded && (
        <div className="border-t border-slate-100">

          {/* Stage selector + Delete */}
          <div className="px-5 py-3 bg-slate-50 border-b border-slate-100 flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider mr-1">Stage</span>
            {POC_STATUSES.map(s => (
              <button
                key={s}
                onClick={() => updateStatus(s)}
                className={`text-xs px-2.5 py-1 rounded-full font-medium transition-all ${
                  pocStatus === s
                    ? POC_COLORS[s]
                    : 'bg-white border border-slate-200 text-slate-400 hover:border-slate-300 hover:text-slate-600'
                }`}
              >
                {s}
              </button>
            ))}
            <button
              onClick={deleteClient}
              className="ml-auto text-xs text-red-400 hover:text-red-600 transition-colors shrink-0 font-medium"
            >
              Delete client
            </button>
          </div>

          {/* Tab bar */}
          <div className="flex border-b border-slate-100">
            {(['timeline', 'stakeholders'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-5 py-3 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === tab
                    ? 'border-indigo-500 text-indigo-700'
                    : 'border-transparent text-slate-400 hover:text-slate-600'
                }`}
              >
                {tab === 'timeline' ? 'Timeline' : 'Stakeholders'}
              </button>
            ))}
          </div>

          {/* Tab content */}
          {loadingDetail ? (
            <div className="px-5 py-10 text-center text-sm text-slate-400">Loading…</div>

          ) : activeTab === 'timeline' ? (
            /* ── Timeline tab ── */
            <div className="p-4">
              {/* Action bar — Log Event and Generate Summary are independent */}
              <div className="flex items-center gap-2 mb-4 flex-wrap">
                {!showLogForm && (
                  <button
                    onClick={() => setShowLogForm(true)}
                    className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors"
                  >
                    + Log Event
                  </button>
                )}
                {events.length > 0 && (
                  <button
                    onClick={generateSummary}
                    className="px-4 py-2 bg-slate-100 text-slate-700 text-sm font-medium rounded-xl hover:bg-slate-200 transition-colors"
                  >
                    Generate Summary
                  </button>
                )}
              </div>

              {/* Log event form */}
              {showLogForm && (
                <div className="mb-5 p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex gap-3 flex-wrap">
                    <select
                      value={logForm.event_type}
                      onChange={e => setLogForm(f => ({ ...f, event_type: e.target.value }))}
                      className="text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white"
                    >
                      {EVENT_TYPES.map(t => (
                        <option key={t} value={t}>{EVENT_META[t].label}</option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={logForm.event_date}
                      onChange={e => setLogForm(f => ({ ...f, event_date: e.target.value }))}
                      className="text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                  <input
                    autoFocus
                    placeholder="Event title *"
                    value={logForm.title}
                    onChange={e => setLogForm(f => ({ ...f, title: e.target.value }))}
                    className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <textarea
                    placeholder="Notes (outcome, discussion points…)"
                    value={logForm.notes}
                    onChange={e => setLogForm(f => ({ ...f, notes: e.target.value }))}
                    rows={3}
                    className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none"
                  />
                  <input
                    placeholder="Stakeholders (e.g. John Smith, Jane Doe)"
                    value={logForm.stakeholders}
                    onChange={e => setLogForm(f => ({ ...f, stakeholders: e.target.value }))}
                    className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <div className="flex gap-2 justify-end">
                    <button
                      onClick={() => setShowLogForm(false)}
                      className="text-sm text-slate-500 hover:text-slate-700 px-3 py-2"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={saveEvent}
                      disabled={saving || !logForm.title.trim()}
                      className="text-sm bg-indigo-600 text-white px-4 py-2 rounded-xl hover:bg-indigo-700 disabled:opacity-50 transition-colors"
                    >
                      {saving ? 'Saving…' : 'Log Event'}
                    </button>
                  </div>
                </div>
              )}

              {/* Timeline */}
              {events.length === 0 ? (
                <p className="text-sm text-slate-400 italic py-4">No events logged yet. Use "+ Log Event" to record calls, milestones, and updates.</p>
              ) : (
                <div className="space-y-0">
                  {events.map((ev, i) => (
                    <div key={ev.id} className="flex gap-3">
                      <div className="flex flex-col items-center pt-1">
                        <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${EVENT_META[ev.event_type]?.dot ?? 'bg-slate-400'}`} />
                        {i < events.length - 1 && (
                          <div className="w-px flex-1 bg-slate-100 my-1" />
                        )}
                      </div>
                      <div className="pb-5 flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-0.5">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${EVENT_META[ev.event_type]?.color ?? 'bg-slate-100 text-slate-600'}`}>
                            {EVENT_META[ev.event_type]?.label ?? ev.event_type}
                          </span>
                          <span className="text-xs text-slate-400">{ev.event_date}</span>
                        </div>
                        <p className="text-sm font-medium text-slate-800">{ev.title}</p>
                        {ev.notes && (
                          <p className="text-xs text-slate-500 mt-1 leading-relaxed">{ev.notes}</p>
                        )}
                        {ev.stakeholders && (
                          <p className="text-xs text-slate-400 mt-1">
                            <span className="font-medium">Stakeholders:</span> {ev.stakeholders}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          ) : (
            /* ── Stakeholders tab ── */
            <div className="p-4">
              {showAddContact ? (
                <div className="mb-4 p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                  <input
                    autoFocus
                    placeholder="Name *"
                    value={contactForm.name}
                    onChange={e => setContactForm(f => ({ ...f, name: e.target.value }))}
                    className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <input
                    placeholder="Role (e.g. Champion, Economic Buyer, Technical Evaluator)"
                    value={contactForm.role}
                    onChange={e => setContactForm(f => ({ ...f, role: e.target.value }))}
                    className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <textarea
                    placeholder="Notes"
                    value={contactForm.notes}
                    onChange={e => setContactForm(f => ({ ...f, notes: e.target.value }))}
                    rows={2}
                    className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none"
                  />
                  <div className="flex gap-2 justify-end">
                    <button
                      onClick={() => setShowAddContact(false)}
                      className="text-sm text-slate-500 hover:text-slate-700 px-3 py-2"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={saveContact}
                      disabled={!contactForm.name.trim()}
                      className="text-sm bg-indigo-600 text-white px-4 py-2 rounded-xl hover:bg-indigo-700 disabled:opacity-50 transition-colors"
                    >
                      Add Contact
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setShowAddContact(true)}
                  className="mb-4 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors"
                >
                  + Add Contact
                </button>
              )}

              {contacts.length === 0 ? (
                <p className="text-sm text-slate-400 italic py-4">No contacts yet. Add stakeholders to track who's involved in this deal.</p>
              ) : (
                <div className="space-y-2">
                  {contacts.map(c => (
                    <div
                      key={c.id}
                      className="flex items-start gap-3 px-4 py-3 rounded-xl border border-slate-100 bg-slate-50 group"
                    >
                      <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center shrink-0 mt-0.5">
                        <span className="text-xs font-bold text-indigo-700">{c.name[0].toUpperCase()}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-800">{c.name}</p>
                        {c.role && (
                          <p className="text-xs text-indigo-600 font-medium mt-0.5">{c.role}</p>
                        )}
                        {c.notes && (
                          <p className="text-xs text-slate-500 mt-0.5">{c.notes}</p>
                        )}
                      </div>
                      <button
                        onClick={() => deleteContact(c.id)}
                        className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-red-400 text-xs transition-opacity mt-0.5"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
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
    <div className="mb-5 p-5 bg-white rounded-2xl border border-slate-200 space-y-3">
      <h3 className="font-semibold text-slate-800 text-sm">New Client</h3>
      <div className="grid grid-cols-2 gap-3">
        <input
          autoFocus
          placeholder="Name *"
          value={form.name}
          onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
          onKeyDown={e => e.key === 'Enter' && save()}
          className="text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
        <input
          placeholder="Company"
          value={form.company}
          onChange={e => setForm(f => ({ ...f, company: e.target.value }))}
          className="text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
        <input
          placeholder="Email"
          type="email"
          value={form.email}
          onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
          className="text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
        <input
          placeholder="Phone"
          value={form.phone}
          onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
          className="text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
      </div>
      <div className="flex gap-2 justify-end">
        <button onClick={onCancel} className="text-sm text-slate-500 hover:text-slate-700 px-3 py-2">
          Cancel
        </button>
        <button
          onClick={save}
          disabled={!form.name.trim() || saving}
          className="text-sm bg-indigo-600 text-white px-4 py-2 rounded-xl hover:bg-indigo-700 disabled:opacity-50 transition-colors"
        >
          {saving ? 'Saving…' : 'Add Client'}
        </button>
      </div>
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

  const statusCounts = clients.reduce<Record<string, number>>((acc, c) => {
    const s = c.poc_status ?? 'Discovery'
    acc[s] = (acc[s] ?? 0) + 1
    return acc
  }, {})

  return (
    <div className="p-8 max-w-3xl mx-auto">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Clients</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {clients.length} client{clients.length !== 1 ? 's' : ''}
          </p>
        </div>
        {!showAddForm && (
          <button
            onClick={() => setShowAddForm(true)}
            className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors"
          >
            + Add Client
          </button>
        )}
      </div>

      {/* Pipeline summary bar */}
      {clients.length > 0 && (
        <div className="mb-5 flex gap-2 flex-wrap">
          {POC_STATUSES.filter(s => statusCounts[s]).map(s => (
            <span
              key={s}
              className={`text-xs px-2.5 py-1 rounded-full font-medium ${POC_COLORS[s]}`}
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
        <div className="py-20 text-center text-slate-400 text-sm">Loading…</div>
      ) : clients.length === 0 ? (
        <div className="py-20 text-center">
          <p className="text-slate-400 text-sm italic">No clients yet. Add your first client to get started.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {clients.map(c => (
            <ClientCard
              key={c.id}
              client={c}
              userId={user!.id}
              onStatusChange={handleStatusChange}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </div>
  )
}
