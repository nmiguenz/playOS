import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } },
)

type BadgeType = 'regular_player' | 'always_present' | 'recurring_organizer'

Deno.serve(async (req) => {
  const { userIds } = await req.json() as { userIds: string[] }

  if (!Array.isArray(userIds) || userIds.length === 0) {
    return new Response('no users', { status: 200 })
  }

  await Promise.all(
    userIds.map(async (userId) => {
      const [{ data: stats }, { count: eventCount }] = await Promise.all([
        supabase.from('user_stats').select('matches_played, commitment_ratio').eq('user_id', userId).single(),
        supabase.from('events').select('*', { count: 'exact', head: true }).eq('main_organizer_id', userId),
      ])

      if (!stats) return

      const earned: BadgeType[] = []

      if (stats.matches_played >= 10) earned.push('regular_player')
      if (stats.commitment_ratio >= 0.9) earned.push('always_present')
      if ((eventCount ?? 0) >= 5) earned.push('recurring_organizer')

      if (earned.length === 0) return

      // Fetch already-awarded badges to avoid duplicates
      const { data: existing } = await supabase
        .from('badges')
        .select('badge_type')
        .eq('user_id', userId)

      const alreadyHas = new Set(existing?.map((b) => b.badge_type) ?? [])
      const toInsert = earned
        .filter((b) => !alreadyHas.has(b))
        .map((badge_type) => ({ user_id: userId, badge_type }))

      if (toInsert.length > 0) {
        await supabase.from('badges').insert(toInsert)
      }
    }),
  )

  return new Response(JSON.stringify({ ok: true }), {
    headers: { 'Content-Type': 'application/json' },
  })
})
