import { supabase } from './supabase'

const CLIENT_NAMES = [
  'Invesco', 'BBC TV Licensing', 'HSBC NS App', 'OneFamily', "Moody's",
  'Momentum', 'HSBC UK', 'HSBC CIB & HSBCnet', 'Multichoice', 'VMO2',
  'FNB', 'Unbiased', 'Admiral Money',
] as const

const WORK_HABITS = [
  { name: 'Review priorities each morning', icon: '☀️', color: '#6366f1', frequency: 'daily' as const, days_of_week: [1, 2, 3, 4, 5] },
  { name: 'Send one client touchpoint',      icon: '✉️', color: '#0ea5e9', frequency: 'daily' as const, days_of_week: [1, 2, 3, 4, 5] },
  { name: 'Log key wins',                    icon: '🏆', color: '#f59e0b', frequency: 'daily' as const, days_of_week: [1, 2, 3, 4, 5] },
]

const PERSONAL_HABITS = [
  { name: 'Exercise',              icon: '💪', color: '#22c55e', frequency: 'daily' as const, days_of_week: [0, 1, 2, 3, 4, 5, 6] },
  { name: 'Read before bed',       icon: '📚', color: '#8b5cf6', frequency: 'daily' as const, days_of_week: [0, 1, 2, 3, 4, 5, 6] },
  { name: 'No phone first 30 min', icon: '📵', color: '#f43f5e', frequency: 'daily' as const, days_of_week: [0, 1, 2, 3, 4, 5, 6] },
]

// Module-level promise: all concurrent callers share one execution so the
// race condition under React StrictMode (which mounts effects twice) can't
// cause the seed to insert duplicates.
let _ongoingSeed: Promise<void> | null = null

export function seedIfEmpty(userId: string): Promise<void> {
  if (!_ongoingSeed) {
    _ongoingSeed = _run(userId).finally(() => { _ongoingSeed = null })
  }
  return _ongoingSeed
}

async function _run(userId: string): Promise<void> {
  const { count, error } = await supabase
    .from('clients')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)

  // Bail on query error or if already seeded
  if (error || (count ?? 0) > 0) return

  await Promise.all([
    supabase.from('clients').insert(
      CLIENT_NAMES.map(name => ({ user_id: userId, name }))
    ),
    supabase.from('habits').insert([
      ...WORK_HABITS.map(h => ({ ...h, user_id: userId, category: 'work'     as const })),
      ...PERSONAL_HABITS.map(h => ({ ...h, user_id: userId, category: 'personal' as const })),
    ]),
  ])
}
