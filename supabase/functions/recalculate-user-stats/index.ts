import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } },
)

Deno.serve(async (req) => {
  const payload = await req.json()
  const match = payload.record

  // Only process when a match transitions to 'finished'
  if (!match?.id || match.status !== 'finished') {
    return new Response('skipped', { status: 200 })
  }

  const { data: participants } = await supabase
    .from('match_participants')
    .select('user_id')
    .eq('match_id', match.id)

  if (!participants || participants.length === 0) {
    return new Response('no participants', { status: 200 })
  }

  const userIds = [...new Set(participants.map((p) => p.user_id))]

  await Promise.all(
    userIds.map(async (userId) => {
      const { data: participations } = await supabase
        .from('match_participants')
        .select('attendance_status, matches(status)')
        .eq('user_id', userId)

      if (!participations) return

      type Participation = {
        attendance_status: string
        matches: { status: string } | null
      }
      const rows = participations as unknown as Participation[]

      const matchesInvited   = rows.length
      const matchesConfirmed = rows.filter((r) => ['confirmed', 'absent'].includes(r.attendance_status)).length
      const matchesPlayed    = rows.filter((r) => r.attendance_status === 'confirmed' && r.matches?.status === 'finished').length
      const matchesCancelled = rows.filter((r) => r.matches?.status === 'cancelled').length
      const commitmentRatio  = matchesInvited > 0 ? matchesConfirmed / matchesInvited : 0

      const { data: ratingData } = await supabase
        .from('player_ratings')
        .select('rating')
        .eq('rated_user_id', userId)

      const ratings = ratingData?.map((r) => r.rating) ?? []
      const averageRating = ratings.length > 0
        ? ratings.reduce((a, b) => a + b, 0) / ratings.length
        : null

      await supabase.from('user_stats').upsert({
        user_id:           userId,
        matches_invited:   matchesInvited,
        matches_confirmed: matchesConfirmed,
        matches_played:    matchesPlayed,
        matches_cancelled: matchesCancelled,
        commitment_ratio:  Math.round(commitmentRatio * 1000) / 1000,
        average_rating:    averageRating !== null ? Math.round(averageRating * 100) / 100 : null,
        last_updated_at:   new Date().toISOString(),
      })
    }),
  )

  // Chain to award-badges
  await supabase.functions.invoke('award-badges', {
    body: { userIds },
  })

  return new Response(JSON.stringify({ processed: userIds.length }), {
    headers: { 'Content-Type': 'application/json' },
  })
})
