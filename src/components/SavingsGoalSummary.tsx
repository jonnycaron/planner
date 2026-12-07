import type { FinancialAccount } from '../types/database'
import { computeSavingsGoalProgress } from '../utils/savingsGoalProgress'

function fmt(n: number): string {
  const abs = Math.abs(n)
  const hasDecimals = abs % 1 !== 0
  const str = abs.toLocaleString('en-GB', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })
  return n < 0 ? `-£${str}` : `£${str}`
}

export function SavingsGoalSummary({ accounts }: { accounts: FinancialAccount[] }) {
  const { accountsWithGoals, totalSaved, totalTarget, overallPct } =
    computeSavingsGoalProgress(accounts)

  const CARD: React.CSSProperties = {
    background: 'var(--color-surface)',
    borderRadius: 'calc(var(--radius-lg) * 1.15)',
    boxShadow: 'var(--shadow-sm)',
    overflow: 'hidden',
    marginBottom: 'var(--space-4)',
  }

  return (
    <div style={CARD}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: 'var(--space-3) var(--space-4)',
        borderBottom: '1px solid var(--color-divider)',
      }}>
        <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color: 'var(--color-neutral-400)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          Savings goals
        </p>
      </div>

      <div style={{ padding: 'var(--space-3) var(--space-4)' }}>
        {accountsWithGoals.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--color-neutral-400)', fontStyle: 'italic' }}>
            Set a target on a savings account to track your goal progress here.
          </p>
        ) : (
          <>
            {/* Aggregate bar */}
            <div style={{ marginBottom: 'var(--space-3)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
                <span style={{ fontSize: 13, color: 'var(--color-text)', fontWeight: 500 }}>
                  {fmt(totalSaved)} saved of {fmt(totalTarget)} total goal
                </span>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-accent-2)' }}>
                  {Math.round(overallPct * 100)}%
                </span>
              </div>
              <div style={{ height: 8, background: 'var(--color-divider)', borderRadius: 999, overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${overallPct * 100}%`,
                    background: 'var(--color-accent-2)',
                    borderRadius: 999,
                    transition: 'width 0.4s',
                  }}
                />
              </div>
            </div>

            {/* Per-account breakdown */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              {accountsWithGoals.map(a => {
                const acctPct = Math.min(Number(a.balance) / Number(a.target!), 1)
                return (
                  <div key={a.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
                      <span style={{ fontSize: 12, color: 'var(--color-text)' }}>{a.name}</span>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span style={{ fontSize: 11, color: 'var(--color-neutral-500)' }}>
                          {fmt(Number(a.balance))} / {fmt(Number(a.target!))}
                        </span>
                        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-accent-2)', minWidth: 32, textAlign: 'right' }}>
                          {Math.round(acctPct * 100)}%
                        </span>
                      </div>
                    </div>
                    <div style={{ height: 4, background: 'var(--color-divider)', borderRadius: 999, overflow: 'hidden' }}>
                      <div
                        style={{
                          height: '100%',
                          width: `${acctPct * 100}%`,
                          background: 'var(--color-accent-2)',
                          borderRadius: 999,
                          transition: 'width 0.3s',
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
