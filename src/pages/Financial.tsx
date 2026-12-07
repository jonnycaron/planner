import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type {
  FinancialAccount,
  FinancialNetWorthHistory,
  FinancialNetWorthTarget,
  FinancialSpending,
  FinancialJournalEntry,
} from '../types/database'
import { useSpeechToText } from '../hooks/useSpeechToText'
import { MicButton } from '../components/MicButton'
import { SavingsGoalSummary } from '../components/SavingsGoalSummary'

// ── Constants ──────────────────────────────────────────────────────

const ACCOUNT_TYPES = ['checking', 'savings', 'investment', 'property', 'debt', 'other'] as const
type AccountType = typeof ACCOUNT_TYPES[number]

const ASSET_TYPES = new Set<AccountType>(['checking', 'savings', 'investment', 'property', 'other'])

const TYPE_LABEL: Record<AccountType, string> = {
  checking:   'Current account',
  savings:    'Savings',
  investment: 'Investment',
  property:   'Property',
  debt:       'Debt / loan',
  other:      'Other',
}

const TYPE_SHORT: Record<AccountType, string> = {
  checking:   'Current',
  savings:    'Savings',
  investment: 'Investment',
  property:   'Property',
  debt:       'Debt',
  other:      'Other',
}

const TYPE_BADGE: Record<AccountType, string> = {
  checking:   'bg-organic-neutral-100 text-organic-neutral-700',
  savings:    'bg-organic-accent-2-100 text-organic-accent-2-800',
  investment: 'bg-organic-accent-2-200 text-organic-accent-2-900',
  property:   'bg-organic-neutral-200 text-organic-neutral-800',
  debt:       'bg-organic-accent-100 text-organic-accent-800',
  other:      'bg-organic-neutral-100 text-organic-neutral-600',
}

const SPENDING_CATEGORIES = ['Housing', 'Food', 'Transport', 'Entertainment', 'Personal', 'Other'] as const

const JOURNAL_FIELD = 'finance-journal'

// ── Helpers ────────────────────────────────────────────────────────

function fmt(n: number): string {
  const abs = Math.abs(n)
  const hasDecimals = abs % 1 !== 0
  const str = abs.toLocaleString('en-GB', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })
  return n < 0 ? `-£${str}` : `£${str}`
}

function monthLabel(m: string): string {
  const [y, mo] = m.split('-')
  return new Date(+y, +mo - 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

// ── Shared styles ──────────────────────────────────────────────────

const INPUT_STYLE: React.CSSProperties = {
  fontSize: 13,
  padding: '7px 12px',
  borderRadius: 999,
  border: '1px solid var(--color-divider)',
  background: 'var(--color-bg)',
  color: 'var(--color-text)',
  outline: 'none',
}

const CARD: React.CSSProperties = {
  background: 'var(--color-surface)',
  borderRadius: 'calc(var(--radius-lg) * 1.15)',
  boxShadow: 'var(--shadow-sm)',
  overflow: 'hidden',
  marginBottom: 'var(--space-4)',
}

const CARD_HEADER: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: 'var(--space-3) var(--space-4)',
  borderBottom: '1px solid var(--color-divider)',
}

// ── ProgressRing ───────────────────────────────────────────────────

function ProgressRing({ pct, size = 72 }: { pct: number; size?: number }) {
  const strokeW = 6
  const r = (size - strokeW * 2) / 2
  const circ = 2 * Math.PI * r
  const capped = Math.min(Math.max(pct, 0), 1)
  const offset = circ * (1 - capped)
  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)', display: 'block', flexShrink: 0 }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-divider)" strokeWidth={strokeW} />
      <circle
        cx={size / 2} cy={size / 2} r={r}
        fill="none"
        stroke="var(--color-accent-2)"
        strokeWidth={strokeW}
        strokeDasharray={circ}
        strokeDashoffset={offset}
        strokeLinecap="round"
      />
    </svg>
  )
}

// ── AddAccountForm ─────────────────────────────────────────────────

type AccountFormData = { name: string; type: AccountType; balance: number; target: number | null }

function AddAccountForm({
  onAdd, onCancel,
}: {
  onAdd: (d: AccountFormData) => Promise<void>
  onCancel: () => void
}) {
  const [form, setForm]     = useState({ name: '', type: 'savings' as AccountType, balance: '', target: '' })
  const [saving, setSaving] = useState(false)

  async function submit() {
    if (!form.name.trim()) return
    setSaving(true)
    await onAdd({
      name:    form.name.trim(),
      type:    form.type,
      balance: parseFloat(form.balance) || 0,
      target:  form.target.trim() ? (parseFloat(form.target) || null) : null,
    })
    setSaving(false)
  }

  return (
    <div style={{ padding: 'var(--space-4)', borderBottom: '1px solid var(--color-divider)', background: 'var(--color-bg)' }}>
      <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-2)' }}>
        <select
          value={form.type}
          onChange={e => setForm(f => ({ ...f, type: e.target.value as AccountType }))}
          style={{ ...INPUT_STYLE, minWidth: 140 }}
        >
          {ACCOUNT_TYPES.map(t => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
        </select>
        <input
          autoFocus
          placeholder="Account name"
          value={form.name}
          onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
          onKeyDown={e => e.key === 'Enter' && submit()}
          style={{ ...INPUT_STYLE, flex: 1, minWidth: 120 }}
        />
      </div>
      <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-3)' }}>
        <input
          type="number" min="0" step="0.01" placeholder="Balance"
          value={form.balance}
          onChange={e => setForm(f => ({ ...f, balance: e.target.value }))}
          onKeyDown={e => e.key === 'Enter' && submit()}
          style={{ ...INPUT_STYLE, flex: 1, minWidth: 100 }}
        />
        <input
          type="number" min="0" step="0.01" placeholder="Target (optional)"
          value={form.target}
          onChange={e => setForm(f => ({ ...f, target: e.target.value }))}
          onKeyDown={e => e.key === 'Enter' && submit()}
          style={{ ...INPUT_STYLE, flex: 1, minWidth: 130 }}
        />
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
        <button
          onClick={onCancel}
          style={{ fontSize: 13, color: 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 12px' }}
        >
          Cancel
        </button>
        <button
          onClick={submit}
          disabled={saving || !form.name.trim()}
          style={{
            fontSize: 13, fontWeight: 600, padding: '7px 18px', borderRadius: 999,
            background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none',
            cursor: saving || !form.name.trim() ? 'not-allowed' : 'pointer',
            opacity: saving || !form.name.trim() ? 0.5 : 1,
          }}
        >
          {saving ? 'Adding…' : 'Add account'}
        </button>
      </div>
    </div>
  )
}

// ── AccountCard ────────────────────────────────────────────────────

const ACCOUNT_CARD_BASE: React.CSSProperties = {
  background: 'var(--color-surface)',
  borderRadius: 'calc(var(--radius-lg) * 1.15)',
  boxShadow: 'var(--shadow-sm)',
  overflow: 'hidden',
  padding: 'var(--space-3)',
  display: 'flex',
  flexDirection: 'column',
}

function AccountCard({
  account, isEditing, onEdit, onSave, onCancel, onDelete,
}: {
  account: FinancialAccount
  isEditing: boolean
  onEdit: () => void
  onSave: (d: AccountFormData) => Promise<void>
  onCancel: () => void
  onDelete: () => void
}) {
  const [form, setForm]     = useState({
    name:    account.name,
    type:    account.type as AccountType,
    balance: String(account.balance),
    target:  account.target != null ? String(account.target) : '',
  })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (isEditing) setForm({
      name:    account.name,
      type:    account.type as AccountType,
      balance: String(account.balance),
      target:  account.target != null ? String(account.target) : '',
    })
  }, [isEditing]) // eslint-disable-line react-hooks/exhaustive-deps

  async function submit() {
    setSaving(true)
    await onSave({
      name:    form.name.trim() || account.name,
      type:    form.type,
      balance: parseFloat(form.balance) || 0,
      target:  form.target.trim() ? (parseFloat(form.target) || null) : null,
    })
    setSaving(false)
  }

  const isDebt         = account.type === 'debt'
  const balance        = Number(account.balance)
  const displayBalance = isDebt ? -balance : balance
  const target         = account.target != null ? Number(account.target) : null
  const pct            = target != null && target > 0 ? balance / target : null

  if (isEditing) {
    return (
      <div style={ACCOUNT_CARD_BASE}>
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-2)' }}>
          <select
            value={form.type}
            onChange={e => setForm(f => ({ ...f, type: e.target.value as AccountType }))}
            style={{ ...INPUT_STYLE, flex: 1, minWidth: 130 }}
          >
            {ACCOUNT_TYPES.map(t => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
          </select>
          <input
            placeholder="Name"
            value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
            onKeyDown={e => e.key === 'Enter' && submit()}
            style={{ ...INPUT_STYLE, flex: 1, minWidth: 100 }}
          />
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-3)' }}>
          <input
            type="number" min="0" step="0.01" placeholder="Balance"
            value={form.balance}
            onChange={e => setForm(f => ({ ...f, balance: e.target.value }))}
            onKeyDown={e => e.key === 'Enter' && submit()}
            style={{ ...INPUT_STYLE, flex: 1, minWidth: 80 }}
          />
          <input
            type="number" min="0" step="0.01" placeholder="Target (optional)"
            value={form.target}
            onChange={e => setForm(f => ({ ...f, target: e.target.value }))}
            onKeyDown={e => e.key === 'Enter' && submit()}
            style={{ ...INPUT_STYLE, flex: 1, minWidth: 110 }}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
          <button
            onClick={onCancel}
            style={{ fontSize: 13, color: 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 12px' }}
          >
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={saving}
            style={{
              fontSize: 13, fontWeight: 600, padding: '7px 18px', borderRadius: 999,
              background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none',
              cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.6 : 1,
            }}
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="group" style={ACCOUNT_CARD_BASE}>
      {/* Top row: badge + delete */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 'var(--space-2)' }}>
        <span
          className={TYPE_BADGE[account.type as AccountType] ?? 'bg-organic-neutral-100 text-organic-neutral-700'}
          style={{ fontSize: 10, padding: '2px 7px', borderRadius: 999, fontWeight: 600 }}
        >
          {TYPE_SHORT[account.type as AccountType] ?? account.type}
        </span>
        <button
          onClick={onDelete}
          className="opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
          style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--color-neutral-400)', background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px', lineHeight: 1, flexShrink: 0 }}
          title="Delete account"
        >
          ✕
        </button>
      </div>

      {/* Balance / progress */}
      {pct !== null ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 'var(--space-2) 0' }}>
          <ProgressRing pct={pct} size={72} />
          <p style={{ margin: 'var(--space-2) 0 0', fontFamily: 'var(--font-heading)', fontSize: 22, fontWeight: 400, letterSpacing: '-0.02em', lineHeight: 1, color: isDebt ? 'var(--color-accent)' : 'var(--color-text)', textAlign: 'center' }}>
            {fmt(displayBalance)}
          </p>
          <p style={{ margin: 'var(--space-1) 0 0', fontSize: 13, color: 'var(--color-text)', fontWeight: 500, textAlign: 'center' }}>
            {account.name}
          </p>
          <p style={{ margin: 'var(--space-1) 0 0', fontSize: 12, fontWeight: 600, color: 'var(--color-accent-2)', textAlign: 'center' }}>
            {Math.round(Math.min(pct, 1) * 100)}% to goal
          </p>
          <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--color-neutral-500)', textAlign: 'center' }}>
            of {fmt(target!)}
          </p>
        </div>
      ) : (
        <div style={{ flex: 1, padding: 'var(--space-2) 0' }}>
          <p style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 26, fontWeight: 400, letterSpacing: '-0.025em', lineHeight: 1.1, color: isDebt ? 'var(--color-accent)' : 'var(--color-text)' }}>
            {fmt(displayBalance)}
          </p>
          <p style={{ margin: 'var(--space-1) 0 0', fontSize: 13, color: 'var(--color-neutral-500)' }}>
            {account.name}
          </p>
        </div>
      )}

      {/* Edit button */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-2)' }}>
        <button
          onClick={onEdit}
          className="opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
          style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-accent)', background: 'var(--color-bg)', border: 'none', cursor: 'pointer', padding: '4px 10px', borderRadius: 999 }}
        >
          Edit
        </button>
      </div>
    </div>
  )
}

// ── AccountGrid ────────────────────────────────────────────────────

function AccountGrid({
  accounts, editingId, label, totalLabel, totalColor, onEdit, onSave, onCancel, onDelete,
}: {
  accounts: FinancialAccount[]
  editingId: string | null
  label: string
  totalLabel: string
  totalColor: string
  onEdit: (id: string) => void
  onSave: (id: string, d: AccountFormData) => Promise<void>
  onCancel: () => void
  onDelete: (id: string) => void
}) {
  if (accounts.length === 0) return null

  return (
    <div style={{ padding: 'var(--space-3) var(--space-4)', borderTop: '1px solid var(--color-divider)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-3)' }}>
        <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--color-neutral-400)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>{label}</span>
        <span style={{ fontSize: 12, fontWeight: 600, color: totalColor }}>{totalLabel}</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2" style={{ gap: 'var(--space-3)' }}>
        {accounts.map(a => (
          <AccountCard
            key={a.id}
            account={a}
            isEditing={editingId === a.id}
            onEdit={() => onEdit(a.id)}
            onSave={d => onSave(a.id, d)}
            onCancel={onCancel}
            onDelete={() => onDelete(a.id)}
          />
        ))}
      </div>
    </div>
  )
}

// ── PortfolioBreakdown ─────────────────────────────────────────────

const TYPE_BAR_COLOR: Record<AccountType, string> = {
  checking:   'var(--color-neutral-500)',
  savings:    'var(--color-accent-2)',
  investment: 'var(--color-accent-2-700)',
  property:   'var(--color-neutral-700)',
  debt:       'var(--color-accent)',
  other:      'var(--color-neutral-400)',
}

function PortfolioBreakdown({ accounts, totalAssets, totalLiabs }: {
  accounts: FinancialAccount[]
  totalAssets: number
  totalLiabs: number
}) {
  const byType = (['checking', 'savings', 'investment', 'property', 'other'] as AccountType[])
    .map(t => ({
      type: t,
      total: accounts.filter(a => a.type === t).reduce((s, a) => s + Number(a.balance), 0),
    }))
    .filter(e => e.total > 0)
    .sort((a, b) => b.total - a.total)

  return (
    <div style={{ ...CARD, marginBottom: 0 }}>
      <div style={{ padding: 'var(--space-3) var(--space-4)', borderBottom: '1px solid var(--color-divider)' }}>
        <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color: 'var(--color-neutral-400)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          Portfolio
        </p>
      </div>
      <div style={{ padding: 'var(--space-3) var(--space-4)' }}>
        {byType.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--color-neutral-400)', fontStyle: 'italic' }}>
            Add asset accounts to see breakdown.
          </p>
        ) : (
          <>
            {/* Stacked bar */}
            <div style={{ display: 'flex', height: 6, borderRadius: 999, overflow: 'hidden', marginBottom: 'var(--space-3)', background: 'var(--color-divider)' }}>
              {byType.map(e => (
                <div
                  key={e.type}
                  style={{ width: `${(e.total / Math.max(totalAssets, 1)) * 100}%`, background: TYPE_BAR_COLOR[e.type], transition: 'width 0.4s' }}
                />
              ))}
            </div>

            {/* Per-type rows */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              {byType.map(e => {
                const pct = totalAssets > 0 ? (e.total / totalAssets) * 100 : 0
                return (
                  <div key={e.type}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: TYPE_BAR_COLOR[e.type], flexShrink: 0, display: 'inline-block' }} />
                        <span style={{ fontSize: 12, color: 'var(--color-text)' }}>{TYPE_SHORT[e.type]}</span>
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span style={{ fontSize: 11, color: 'var(--color-neutral-500)' }}>{fmt(e.total)}</span>
                        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-neutral-700)', minWidth: 30, textAlign: 'right' }}>{pct.toFixed(0)}%</span>
                      </div>
                    </div>
                    <div style={{ height: 3, background: 'var(--color-divider)', borderRadius: 999, overflow: 'hidden' }}>
                      <div style={{ height: '100%', background: TYPE_BAR_COLOR[e.type], width: `${pct}%`, transition: 'width 0.4s' }} />
                    </div>
                  </div>
                )
              })}
            </div>

            {totalLiabs > 0 && (
              <p style={{ margin: 'var(--space-3) 0 0', fontSize: 11, color: 'var(--color-accent-700)', paddingTop: 'var(--space-2)', borderTop: '1px solid var(--color-divider)' }}>
                Liabilities: {fmt(-totalLiabs)}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  )
}

// ── Financial page ─────────────────────────────────────────────────

export default function Financial() {
  const { user } = useAuth()

  const [accounts, setAccounts]             = useState<FinancialAccount[]>([])
  const [history, setHistory]               = useState<FinancialNetWorthHistory[]>([])
  const [showAddAccount, setShowAddAccount] = useState(false)
  const [editingId, setEditingId]           = useState<string | null>(null)

  const [nwTarget, setNwTarget]             = useState<FinancialNetWorthTarget | null>(null)
  const [editingNwTarget, setEditingNwTarget] = useState(false)
  const [nwTargetInput, setNwTargetInput]   = useState('')
  const [nwTargetSaving, setNwTargetSaving] = useState(false)

  const [spending, setSpending]             = useState<Record<string, string>>({})
  const [spendingSaving, setSpendingSaving] = useState(false)
  const [spendingSaved, setSpendingSaved]   = useState(false)

  const [displayMonth, setDisplayMonth]     = useState(() => new Date().toISOString().slice(0, 7))
  const [loading, setLoading]               = useState(true)

  const [journalEntries, setJournalEntries]   = useState<FinancialJournalEntry[]>([])
  const [showAddEntry, setShowAddEntry]       = useState(false)
  const [newEntryContent, setNewEntryContent] = useState('')
  const [entrySaving, setEntrySaving]         = useState(false)

  const currentMonth = new Date().toISOString().slice(0, 7)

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

  const isRecordingEntry  = recordingField  === JOURNAL_FIELD
  const isProcessingEntry = processingField === JOURNAL_FIELD
  const entryDisplayValue = newEntryContent

  useEffect(() => { if (user) fetchAll() }, [user?.id])

  useEffect(() => {
    if (!user || loading) return
    fetchSpending(displayMonth)
  }, [displayMonth]) // eslint-disable-line react-hooks/exhaustive-deps

  async function fetchAll() {
    const initMonth = new Date().toISOString().slice(0, 7)
    const [acctRes, histRes, spendRes, nwTargetRes, journalRes] = await Promise.all([
      supabase.from('financial_accounts').select('*').order('sort_order', { ascending: true }),
      supabase.from('financial_net_worth_history').select('*').order('recorded_at', { ascending: false }).limit(6),
      supabase.from('financial_spending').select('*').eq('month', initMonth),
      supabase.from('financial_net_worth_target').select('*').maybeSingle(),
      supabase.from('financial_journal_entries').select('*').order('created_at', { ascending: false }).limit(100),
    ])
    setAccounts((acctRes.data ?? []) as FinancialAccount[])
    setHistory((histRes.data ?? []) as FinancialNetWorthHistory[])
    populateSpending((spendRes.data ?? []) as FinancialSpending[])
    if (nwTargetRes.data) {
      setNwTarget(nwTargetRes.data as FinancialNetWorthTarget)
      setNwTargetInput(String(nwTargetRes.data.target))
    }
    setJournalEntries((journalRes.data ?? []) as FinancialJournalEntry[])
    setLoading(false)
  }

  async function fetchSpending(month: string) {
    const { data } = await supabase.from('financial_spending').select('*').eq('month', month)
    populateSpending((data ?? []) as FinancialSpending[])
  }

  function populateSpending(rows: FinancialSpending[]) {
    const map: Record<string, string> = {}
    for (const cat of SPENDING_CATEGORIES) map[cat] = '0'
    for (const row of rows) map[row.category] = String(Number(row.amount))
    setSpending(map)
  }

  async function recordSnapshot(currentAccounts: FinancialAccount[]) {
    if (!user) return
    const assets = currentAccounts.filter(a => ASSET_TYPES.has(a.type as AccountType)).reduce((s, a) => s + Number(a.balance), 0)
    const liabs  = currentAccounts.filter(a => a.type === 'debt').reduce((s, a) => s + Number(a.balance), 0)
    const total  = assets - liabs
    const today  = new Date().toLocaleDateString('en-CA')
    const { data } = await supabase
      .from('financial_net_worth_history')
      .upsert({ user_id: user.id, recorded_at: today, total }, { onConflict: 'user_id,recorded_at' })
      .select()
      .single()
    if (data) {
      setHistory(prev => {
        const filtered = prev.filter(h => h.recorded_at !== today)
        return [data as FinancialNetWorthHistory, ...filtered]
      })
    }
  }

  async function saveNwTarget() {
    if (!user) return
    const t = parseFloat(nwTargetInput)
    if (!t || t <= 0) { setEditingNwTarget(false); return }
    setNwTargetSaving(true)
    const now = new Date().toISOString()
    const { data } = await supabase
      .from('financial_net_worth_target')
      .upsert({ user_id: user.id, target: t, updated_at: now }, { onConflict: 'user_id' })
      .select()
      .single()
    if (data) setNwTarget(data as FinancialNetWorthTarget)
    setEditingNwTarget(false)
    setNwTargetSaving(false)
  }

  async function addAccount(d: AccountFormData) {
    if (!user) return
    const sameGroup = d.type === 'debt'
      ? accounts.filter(a => a.type === 'debt')
      : accounts.filter(a => a.type !== 'debt')
    const nextSortOrder = sameGroup.length === 0
      ? 0
      : Math.max(...sameGroup.map(a => a.sort_order ?? 0)) + 1
    const { data } = await supabase
      .from('financial_accounts')
      .insert({ user_id: user.id, name: d.name, type: d.type, balance: d.balance, target: d.target, sort_order: nextSortOrder })
      .select()
      .single()
    if (data) {
      const updated = [...accounts, data as FinancialAccount]
      setAccounts(updated)
      setShowAddAccount(false)
      await recordSnapshot(updated)
    }
  }

  async function updateAccount(id: string, d: AccountFormData) {
    const now = new Date().toISOString()
    await supabase.from('financial_accounts').update({ ...d, updated_at: now }).eq('id', id)
    const updated = accounts.map(a => a.id === id ? { ...a, ...d, updated_at: now } : a)
    setAccounts(updated)
    setEditingId(null)
    await recordSnapshot(updated)
  }

  async function deleteAccount(id: string) {
    if (!confirm('Delete this account? This cannot be undone.')) return
    const updated = accounts.filter(a => a.id !== id)
    setAccounts(updated)
    setEditingId(null)
    await supabase.from('financial_accounts').delete().eq('id', id)
    await recordSnapshot(updated)
  }

  async function addJournalEntry() {
    if (!user || !newEntryContent.trim()) return
    setEntrySaving(true)
    const { data } = await supabase
      .from('financial_journal_entries')
      .insert({ user_id: user.id, content: newEntryContent.trim() })
      .select()
      .single()
    if (data) {
      setJournalEntries(prev => [data as FinancialJournalEntry, ...prev])
      cancelRecording()
      setNewEntryContent('')
      setShowAddEntry(false)
    }
    setEntrySaving(false)
  }

  async function deleteJournalEntry(id: string) {
    setJournalEntries(prev => prev.filter(e => e.id !== id))
    await supabase.from('financial_journal_entries').delete().eq('id', id)
  }

  async function saveSpending() {
    if (!user) return
    setSpendingSaving(true)
    await Promise.all(
      SPENDING_CATEGORIES.map(cat =>
        supabase.from('financial_spending').upsert(
          { user_id: user.id, category: cat, month: displayMonth, amount: parseFloat(spending[cat]) || 0 },
          { onConflict: 'user_id,category,month' }
        )
      )
    )
    setSpendingSaved(true)
    setTimeout(() => setSpendingSaved(false), 2000)
    setSpendingSaving(false)
  }

  function prevMonth() {
    const [y, m] = displayMonth.split('-').map(Number)
    setDisplayMonth(new Date(y, m - 2).toISOString().slice(0, 7))
  }

  function nextMonth() {
    if (displayMonth >= currentMonth) return
    const [y, m] = displayMonth.split('-').map(Number)
    setDisplayMonth(new Date(y, m).toISOString().slice(0, 7))
  }

  // ── Derived values ────────────────────────────────────────────────

  const assetAccounts  = accounts.filter(a => ASSET_TYPES.has(a.type as AccountType))
  const debtAccounts   = accounts.filter(a => a.type === 'debt')
  const totalAssets    = assetAccounts.reduce((s, a) => s + Number(a.balance), 0)
  const totalLiabs     = debtAccounts.reduce((s, a) => s + Number(a.balance), 0)
  const netWorth       = totalAssets - totalLiabs
  const totalSpending  = SPENDING_CATEGORIES.reduce((s, cat) => s + (parseFloat(spending[cat]) || 0), 0)

  const nwColor = netWorth > 0
    ? 'var(--color-accent-2-700)'
    : netWorth < 0 ? 'var(--color-accent-700)' : 'var(--color-neutral-600)'

  const todayStr = new Date().toLocaleDateString('en-CA')
  const prevSnap = history.find(h => h.recorded_at < todayStr)
  const trend    = prevSnap != null ? netWorth - Number(prevSnap.total) : null

  // NW target progress — cap to 0 if NW is negative, don't divide by zero
  const nwPct = nwTarget != null && Number(nwTarget.target) > 0
    ? Math.max(0, netWorth) / Number(nwTarget.target)
    : null

  if (loading) return (
    <p style={{ padding: 'var(--space-8)', fontSize: 13, color: 'var(--color-neutral-500)' }}>Loading…</p>
  )

  return (
    <div style={{ maxWidth: 680, margin: '0 auto', padding: 'var(--space-6) var(--space-4) var(--space-8)' }}>

      {/* Header */}
      <div style={{ marginBottom: 'var(--space-4)' }}>
        <h1 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 28, fontWeight: 400, color: 'var(--color-text)', letterSpacing: '-0.02em', lineHeight: 1.2 }}>
          The honest number.
        </h1>
        <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--color-neutral-500)', lineHeight: 1.5 }}>
          Net worth, accounts, and monthly spending — all in one place.
        </p>
      </div>

      {/* ── Net Worth + Portfolio ──────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2" style={{ gap: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>

        {/* Net Worth — compact */}
        <div style={{ ...CARD, marginBottom: 0 }}>
          <div style={{ padding: 'var(--space-3) var(--space-4)', borderBottom: '1px solid var(--color-divider)' }}>
            <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color: 'var(--color-neutral-400)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              Net worth
            </p>
          </div>
          <div style={{ padding: 'var(--space-3) var(--space-4)' }}>

            {nwPct !== null ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                <ProgressRing pct={nwPct} size={60} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 28, fontWeight: 400, color: nwColor, letterSpacing: '-0.03em', lineHeight: 1 }}>
                    {fmt(netWorth)}
                  </p>
                  <p style={{ margin: '3px 0 0', fontSize: 11, fontWeight: 600, color: 'var(--color-accent-2)' }}>
                    {Math.round(Math.min(nwPct, 1) * 100)}% to goal
                  </p>
                  <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--color-neutral-500)' }}>
                    of {fmt(Number(nwTarget!.target))}
                  </p>
                </div>
              </div>
            ) : (
              <p style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 32, fontWeight: 400, color: nwColor, letterSpacing: '-0.03em', lineHeight: 1 }}>
                {accounts.length === 0 ? '—' : fmt(netWorth)}
              </p>
            )}

            {accounts.length > 0 && (
              <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-2)', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, color: 'var(--color-neutral-500)' }}>
                  Assets <span style={{ fontWeight: 600, color: 'var(--color-accent-2-700)' }}>{fmt(totalAssets)}</span>
                </span>
                {totalLiabs > 0 && (
                  <span style={{ fontSize: 12, color: 'var(--color-neutral-500)' }}>
                    Debts <span style={{ fontWeight: 600, color: 'var(--color-accent-700)' }}>{fmt(totalLiabs)}</span>
                  </span>
                )}
              </div>
            )}

            {trend !== null && trend !== 0 && (
              <p style={{ margin: 'var(--space-1) 0 0', fontSize: 11, color: trend > 0 ? 'var(--color-accent-2-700)' : 'var(--color-accent-700)' }}>
                {trend > 0 ? '↑' : '↓'} {fmt(Math.abs(trend))} since {shortDate(prevSnap!.recorded_at)}
              </p>
            )}

            {accounts.length === 0 && !nwPct && (
              <p style={{ margin: 'var(--space-2) 0 0', fontSize: 12, color: 'var(--color-neutral-400)', fontStyle: 'italic' }}>
                Add accounts to calculate net worth.
              </p>
            )}

            {editingNwTarget ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginTop: 'var(--space-3)', flexWrap: 'wrap' }}>
                <input
                  autoFocus
                  type="number" min="1" step="1000"
                  placeholder="Net worth goal (e.g. 200000)"
                  value={nwTargetInput}
                  onChange={e => setNwTargetInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') saveNwTarget(); if (e.key === 'Escape') setEditingNwTarget(false) }}
                  style={{ ...INPUT_STYLE, flex: 1, minWidth: 160 }}
                />
                <button
                  onClick={saveNwTarget}
                  disabled={nwTargetSaving || !nwTargetInput.trim()}
                  style={{ fontSize: 13, fontWeight: 600, padding: '7px 16px', borderRadius: 999, background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none', cursor: nwTargetSaving ? 'not-allowed' : 'pointer', opacity: nwTargetSaving ? 0.6 : 1, flexShrink: 0 }}
                >
                  {nwTargetSaving ? 'Saving…' : 'Set goal'}
                </button>
                <button
                  onClick={() => setEditingNwTarget(false)}
                  style={{ fontSize: 13, color: 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 8px', flexShrink: 0 }}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                onClick={() => { setEditingNwTarget(true); setNwTargetInput(nwTarget ? String(nwTarget.target) : '') }}
                style={{ marginTop: 'var(--space-2)', fontSize: 11, color: 'var(--color-neutral-400)', background: 'none', border: 'none', cursor: 'pointer', padding: '4px 0', display: 'block' }}
              >
                {nwTarget ? '✎ Edit goal' : '+ Set a net worth goal'}
              </button>
            )}
          </div>
        </div>

        {/* Portfolio Breakdown */}
        <PortfolioBreakdown accounts={accounts} totalAssets={totalAssets} totalLiabs={totalLiabs} />

      </div>

      {/* ── Savings Goal Summary ────────────────────────────── */}
      <SavingsGoalSummary accounts={accounts} />

      {/* ── Accounts ───────────────────────────────────────── */}
      <div style={CARD}>
        <div style={CARD_HEADER}>
          <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>Accounts</h2>
          {!showAddAccount && (
            <button
              onClick={() => { setShowAddAccount(true); setEditingId(null) }}
              style={{ fontSize: 13, fontWeight: 600, padding: '6px 14px', borderRadius: 999, background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none', cursor: 'pointer' }}
            >
              + Add
            </button>
          )}
        </div>

        {showAddAccount && (
          <AddAccountForm onAdd={addAccount} onCancel={() => setShowAddAccount(false)} />
        )}

        <AccountGrid
          accounts={assetAccounts}
          editingId={editingId}
          label="Assets"
          totalLabel={fmt(totalAssets)}
          totalColor="var(--color-accent-2-700)"
          onEdit={id => { setEditingId(id); setShowAddAccount(false) }}
          onSave={(id, d) => updateAccount(id, d)}
          onCancel={() => setEditingId(null)}
          onDelete={deleteAccount}
        />

        <AccountGrid
          accounts={debtAccounts}
          editingId={editingId}
          label="Liabilities"
          totalLabel={fmt(totalLiabs)}
          totalColor="var(--color-accent-700)"
          onEdit={id => { setEditingId(id); setShowAddAccount(false) }}
          onSave={(id, d) => updateAccount(id, d)}
          onCancel={() => setEditingId(null)}
          onDelete={deleteAccount}
        />

        {accounts.length === 0 && !showAddAccount && (
          <p style={{ padding: 'var(--space-4)', fontSize: 13, color: 'var(--color-neutral-500)', fontStyle: 'italic', margin: 0 }}>
            No accounts yet. Add your first to start tracking.
          </p>
        )}
      </div>

      {/* ── Monthly Spending ────────────────────────────────── */}
      <div style={CARD}>
        <div style={{ ...CARD_HEADER }}>
          <button
            onClick={prevMonth}
            style={{ fontSize: 18, color: 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: 'pointer', padding: '0 var(--space-2)', lineHeight: 1 }}
            title="Previous month"
          >
            ‹
          </button>
          <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>
            {monthLabel(displayMonth)}
          </h2>
          <button
            onClick={nextMonth}
            disabled={displayMonth >= currentMonth}
            style={{ fontSize: 18, color: displayMonth >= currentMonth ? 'var(--color-neutral-300)' : 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: displayMonth >= currentMonth ? 'default' : 'pointer', padding: '0 var(--space-2)', lineHeight: 1 }}
            title="Next month"
          >
            ›
          </button>
        </div>

        <div>
          {SPENDING_CATEGORIES.map((cat, i) => (
            <div
              key={cat}
              style={{ display: 'flex', alignItems: 'center', padding: 'var(--space-2) var(--space-4)', borderTop: i === 0 ? 'none' : '1px solid var(--color-divider)', background: 'var(--color-bg)' }}
            >
              <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: 'var(--color-text)' }}>{cat}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                <span style={{ fontSize: 13, color: 'var(--color-neutral-400)' }}>£</span>
                <input
                  type="number" min="0" step="1"
                  value={spending[cat] ?? '0'}
                  onChange={e => setSpending(p => ({ ...p, [cat]: e.target.value }))}
                  onFocus={e => e.target.select()}
                  style={{ width: 80, textAlign: 'right', fontSize: 14, fontFamily: 'var(--font-heading)', padding: '5px 8px', borderRadius: 8, border: '1px solid var(--color-divider)', background: 'var(--color-bg)', color: 'var(--color-text)', outline: 'none' }}
                />
              </div>
            </div>
          ))}

          <div style={{ display: 'flex', alignItems: 'center', padding: 'var(--space-3) var(--space-4)', borderTop: '2px solid var(--color-divider)', background: 'var(--color-surface)' }}>
            <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>Total</span>
            <span style={{ fontFamily: 'var(--font-heading)', fontSize: 16, fontWeight: 400, color: 'var(--color-text)' }}>
              {fmt(totalSpending)}
            </span>
          </div>
        </div>

        <div style={{ padding: 'var(--space-3) var(--space-4)', display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={saveSpending}
            disabled={spendingSaving}
            style={{
              fontSize: 13, fontWeight: 600, padding: '8px 22px', borderRadius: 999, border: 'none',
              cursor: spendingSaving ? 'not-allowed' : 'pointer', opacity: spendingSaving ? 0.6 : 1,
              background: spendingSaved ? 'var(--color-accent-2)' : 'var(--color-accent)',
              color: 'var(--color-bg)', transition: 'all 0.2s',
            }}
          >
            {spendingSaved ? '✓ Saved' : spendingSaving ? 'Saving…' : 'Save month'}
          </button>
        </div>
      </div>

      {/* ── Finance Journal ─────────────────────────────────── */}
      <div style={{ ...CARD, marginBottom: 0 }}>
        {/* Section header */}
        <div style={{ ...CARD_HEADER }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>
              Finance journal
            </h2>
            {journalEntries.length > 0 && (
              <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--color-neutral-400)' }}>
                {journalEntries.length} entr{journalEntries.length !== 1 ? 'ies' : 'y'}
              </p>
            )}
          </div>
          {!showAddEntry && (
            <button
              onClick={() => setShowAddEntry(true)}
              style={{ fontSize: 13, fontWeight: 600, padding: '6px 14px', borderRadius: 999, background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none', cursor: 'pointer' }}
            >
              + Add
            </button>
          )}
        </div>

        {/* Add entry form */}
        {showAddEntry && (
          <div style={{ padding: 'var(--space-4)', borderBottom: '1px solid var(--color-divider)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-2)' }}>
              <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color: 'var(--color-neutral-500)', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                {longDate(new Date().toISOString())}
              </p>
              {supported && (
                <MicButton
                  isRecording={isRecordingEntry}
                  isProcessing={isProcessingEntry}
                  elapsedSeconds={isRecordingEntry ? elapsedSeconds : 0}
                  audioLevel={isRecordingEntry ? audioLevel : 0}
                  isRetry={retryField === JOURNAL_FIELD}
                  retryReason={retryField === JOURNAL_FIELD ? retryReason : null}
                  isError={errorField === JOURNAL_FIELD}
                  errorMessage={errorField === JOURNAL_FIELD ? errorMessage : null}
                  onStart={() => startRecording(JOURNAL_FIELD, text => {
                    setNewEntryContent(prev => prev ? `${prev} ${text}` : text)
                  })}
                  onStop={stopRecording}
                  onRetry={retryField === JOURNAL_FIELD ? () => retryTranscribe(text => setNewEntryContent(prev => prev ? `${prev} ${text}` : text)) : undefined}
                />
              )}
            </div>
            <textarea
              autoFocus
              value={entryDisplayValue}
              onChange={e => { setNewEntryContent(e.target.value) }}
              placeholder={isRecordingEntry ? 'Recording…' : 'Rant about money, a spending decision, an anxiety, or a value. Raw capture — no synthesis needed…'}
              rows={6}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                fontSize: 14,
                lineHeight: 1.65,
                padding: 'var(--space-3)',
                borderRadius: 'var(--radius-md)',
                border: `1.5px solid ${isRecordingEntry || isProcessingEntry ? 'var(--color-accent-300)' : 'var(--color-divider)'}`,
                background: isRecordingEntry ? 'var(--color-accent-100)' : 'var(--color-bg)',
                color: 'var(--color-text)',
                outline: 'none',
                fontFamily: 'var(--font-body)',
                resize: 'none',
                marginBottom: 'var(--space-3)',
                transition: 'border-color 0.15s, background 0.15s',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
              <button
                onClick={() => { cancelRecording(); setShowAddEntry(false); setNewEntryContent('') }}
                style={{ fontSize: 13, color: 'var(--color-neutral-500)', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 12px' }}
              >
                Cancel
              </button>
              <button
                onClick={addJournalEntry}
                disabled={entrySaving || !newEntryContent.trim()}
                style={{
                  fontSize: 13, fontWeight: 600, padding: '7px 18px', borderRadius: 999,
                  background: 'var(--color-accent)', color: 'var(--color-bg)', border: 'none',
                  cursor: entrySaving || !newEntryContent.trim() ? 'not-allowed' : 'pointer',
                  opacity: entrySaving || !newEntryContent.trim() ? 0.5 : 1,
                }}
              >
                {entrySaving ? 'Saving…' : 'Save entry'}
              </button>
            </div>
          </div>
        )}

        {/* Entry list */}
        {journalEntries.length === 0 && !showAddEntry ? (
          <p style={{ padding: 'var(--space-5) var(--space-4)', fontSize: 13, color: 'var(--color-neutral-500)', fontStyle: 'italic', margin: 0 }}>
            No entries yet. Add one when something's on your mind.
          </p>
        ) : (
          <div>
            {journalEntries.map((entry, i) => (
              <div
                key={entry.id}
                style={{
                  borderTop: i === 0 && !showAddEntry ? 'none' : '1px solid var(--color-divider)',
                  padding: 'var(--space-4)',
                  background: 'var(--color-bg)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 'var(--space-2)' }}>
                  <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-neutral-500)' }}>
                    {longDate(entry.created_at)}
                  </span>
                  {/* Always visible — no hover-only opacity */}
                  <button
                    onClick={() => deleteJournalEntry(entry.id)}
                    style={{ fontSize: 12, color: 'var(--color-neutral-400)', background: 'none', border: 'none', cursor: 'pointer', padding: '0 4px', flexShrink: 0, lineHeight: 1 }}
                    title="Delete entry"
                  >
                    ✕
                  </button>
                </div>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.65, color: 'var(--color-text)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {entry.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
