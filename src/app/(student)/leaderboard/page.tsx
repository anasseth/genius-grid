export const dynamic = 'force-dynamic'

import { createClient, createAdminClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import LeaderboardClient from './LeaderboardClient'

export default async function LeaderboardPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  // Students may only read their own profile row, so rankings are read server-side
  // and only public fields (name, avatar, points) are sent to the browser.
  const admin = createAdminClient()
  const [{ data: topUsers }, { data: me }] = await Promise.all([
    admin
      .from('profiles')
      .select('id, full_name, avatar_seed, points')
      .eq('role', 'student')
      .order('points', { ascending: false })
      .limit(20),
    admin.from('profiles').select('id, full_name, avatar_seed, points').eq('id', user.id).single(),
  ])

  const users = (topUsers ?? []).map((u, idx) => ({ ...u, rank: idx + 1 }))
  let currentUserRank = users.find((u) => u.id === user.id) ?? null

  // Outside the top 20: rank = number of students with more points + 1.
  if (!currentUserRank && me) {
    const { count } = await admin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'student')
      .gt('points', me.points)
    currentUserRank = { ...me, rank: (count ?? 0) + 1 }
  }

  return <LeaderboardClient users={users} currentUserId={user.id} currentUserRank={currentUserRank} />
}
