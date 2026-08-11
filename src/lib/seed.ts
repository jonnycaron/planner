import { supabase } from './supabase'

const CLIENT_NAMES = [
  'Invesco', 'BBC TV Licensing', 'HSBC NS App', 'OneFamily', "Moody's",
  'Momentum', 'HSBC UK', 'HSBC CIB & HSBCnet', 'Multichoice', 'VMO2',
  'FNB', 'Unbiased', 'Admiral Money',
]

const WORK_HABITS = [
  { name: 'Review priorities each morning', icon: '☀️', color: '#6366f1', frequency: 'daily' as const, days_of_week: [1, 2, 3, 4, 5] },
  { name: 'Send one client touchpoint',      icon: '✉️', color: '#0ea5e9', frequency: 'daily' as const, days_of_week: [1, 2, 3, 4, 5] },
  { name: 'Log key wins',                    icon: '🏆', color: '#f59e0b', frequency: 'daily' as const, days_of_week: [1, 2, 3, 4, 5] },
]

const PERSONAL_HABITS = [
  { name: 'Exercise',                icon: '💪', color: '#22c55e', frequency: 'daily' as const, days_of_week: [0, 1, 2, 3, 4, 5, 6] },
  { name: 'Read before bed',         icon: '📚', color: '#8b5cf6', frequency: 'daily' as const, days_of_week: [0, 1, 2, 3, 4, 5, 6] },
  { name: 'No phone first 30 min',   icon: '📵', color: '#f43f5e', frequency: 'daily' as const, days_of_week: [0, 1, 2, 3, 4, 5, 6] },
]

export async function seedIfEmpty(userId: string): Promise<void> {
  const { count } = await supabase
    .from('clients')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)

  if (count && count > 0) return // already seeded

  await supabase.from('clients').insert(
    CLIENT_NAMES.map(name => ({ user_id: userId, name }))
  )

  await supabase.from('habits').insert([
    ...WORK_HABITS.map(h => ({ ...h, user_id: userId, category: 'work' as const })),
    ...PERSONAL_HABITS.map(h => ({ ...h, user_id: userId, category: 'personal' as const })),
  ])
}
