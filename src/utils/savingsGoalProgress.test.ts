import { describe, it, expect } from 'vitest'
import { computeSavingsGoalProgress } from './savingsGoalProgress'
import type { FinancialAccount } from '../types/database'

function acct(overrides: Partial<FinancialAccount>): FinancialAccount {
  return {
    id: 'default-id',
    user_id: 'u',
    name: 'Test Account',
    type: 'savings',
    balance: 0,
    target: null,
    sort_order: 0,
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

describe('computeSavingsGoalProgress', () => {
  it('returns zero state when no accounts provided', () => {
    const result = computeSavingsGoalProgress([])
    expect(result.accountsWithGoals).toHaveLength(0)
    expect(result.totalSaved).toBe(0)
    expect(result.totalTarget).toBe(0)
    expect(result.overallPct).toBe(0)
  })

  it('ignores non-savings account types', () => {
    const result = computeSavingsGoalProgress([
      acct({ type: 'checking', balance: 5000, target: null }),
      acct({ type: 'investment', balance: 10000, target: 20000 }),
      acct({ type: 'debt', balance: 3000, target: null }),
    ])
    expect(result.accountsWithGoals).toHaveLength(0)
    expect(result.totalTarget).toBe(0)
    expect(result.overallPct).toBe(0)
  })

  it('computes aggregate percentage across multiple savings accounts with targets', () => {
    const result = computeSavingsGoalProgress([
      acct({ id: 'a', balance: 500, target: 1000 }),
      acct({ id: 'b', balance: 300, target: 600 }),
    ])
    expect(result.accountsWithGoals).toHaveLength(2)
    expect(result.totalTarget).toBe(1600)
    expect(result.totalSaved).toBe(800)
    expect(result.overallPct).toBeCloseTo(0.5)
  })

  it('caps overallPct at 1 when total saved exceeds total target', () => {
    const result = computeSavingsGoalProgress([
      acct({ balance: 1500, target: 1000 }),
    ])
    expect(result.overallPct).toBe(1)
    expect(result.totalTarget).toBe(1000)
  })

  it('sorts accounts by progress descending (most complete first)', () => {
    const result = computeSavingsGoalProgress([
      acct({ id: 'low',  balance: 100, target: 1000 }),
      acct({ id: 'high', balance: 800, target: 1000 }),
      acct({ id: 'mid',  balance: 500, target: 1000 }),
    ])
    expect(result.accountsWithGoals.map(a => a.id)).toEqual(['high', 'mid', 'low'])
  })

  it('excludes savings accounts with null target from accountsWithGoals', () => {
    const result = computeSavingsGoalProgress([
      acct({ id: 'with-target',    balance: 500, target: 1000 }),
      acct({ id: 'without-target', balance: 400, target: null }),
    ])
    expect(result.accountsWithGoals).toHaveLength(1)
    expect(result.accountsWithGoals[0].id).toBe('with-target')
    expect(result.totalTarget).toBe(1000)
  })

  it('excludes savings accounts with zero target from accountsWithGoals', () => {
    const result = computeSavingsGoalProgress([
      acct({ id: 'valid',      balance: 200, target: 500 }),
      acct({ id: 'zero-target', balance: 100, target: 0 }),
    ])
    expect(result.accountsWithGoals).toHaveLength(1)
    expect(result.accountsWithGoals[0].id).toBe('valid')
  })

  it('returns zero progress when all savings accounts have no target', () => {
    const result = computeSavingsGoalProgress([
      acct({ balance: 500, target: null }),
      acct({ balance: 300, target: null }),
    ])
    expect(result.accountsWithGoals).toHaveLength(0)
    expect(result.overallPct).toBe(0)
  })
})
