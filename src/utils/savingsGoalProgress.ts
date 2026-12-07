import type { FinancialAccount } from '../types/database'

export interface SavingsGoalData {
  accountsWithGoals: FinancialAccount[]
  totalSaved: number
  totalTarget: number
  overallPct: number
}

export function computeSavingsGoalProgress(accounts: FinancialAccount[]): SavingsGoalData {
  const accountsWithGoals = accounts.filter(
    a => a.type === 'savings' && a.target != null && Number(a.target) > 0
  )

  const totalSaved = accounts
    .filter(a => a.type === 'savings')
    .reduce((s, a) => s + Number(a.balance), 0)

  const totalTarget = accountsWithGoals
    .reduce((s, a) => s + Number(a.target!), 0)

  const overallPct = totalTarget > 0 ? Math.min(totalSaved / totalTarget, 1) : 0

  const sorted = [...accountsWithGoals].sort(
    (a, b) =>
      Number(b.balance) / Number(b.target!) - Number(a.balance) / Number(a.target!)
  )

  return { accountsWithGoals: sorted, totalSaved, totalTarget, overallPct }
}
