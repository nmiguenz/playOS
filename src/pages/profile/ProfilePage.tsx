import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { Camera, Check, X, Trash2, Info, Menu } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { PageHeader } from '@/components/layout/PageHeader'
import { ProfileMenu } from '@/components/profile/ProfileMenu'
import { BadgeList } from '@/components/profile/BadgeList'
import { PointsInfoButton } from '@/components/points/PointsInfoModal'
import { Spinner } from '@/components/ui/Spinner'
import { RatingGauge } from '@/components/ui/RatingGauge'
import { StatRing } from '@/components/ui/StatRing'
import { KpiCard } from '@/components/ui/KpiCard'
import { RatingTimeline, type RatingPoint } from '@/components/ui/RatingTimeline'
import { formatMatchDate, formatPosition } from '@/utils/formatters'
import { teamName } from '@/utils/formations'
import type { UserProfile, UserStats, MatchWithDetails, EventWithDetails } from '@/types/app.types'
import type { BadgeType } from '@/types/app.types'

interface Badge {
  id: string
  badge_type: BadgeType
  created_at: string
}

interface MatchHistoryItem {
  id: string
  match_id: string
  attendance_status: string
  team: string | null
  matches: MatchWithDetails
}

interface EventMembership {
  id: string
  event_id: string
  role: 'member' | 'admin'
  points: number
  events: EventWithDetails
}

const POSITIONS = [
  { value: 'goalkeeper', label: 'Arquero' },
  { value: 'defender', label: 'Defensor' },
  { value: 'midfielder', label: 'Mediocampista' },
  { value: 'forward', label: 'Delantero' },
]

const STATUS_LABEL: Record<string, string> = {
  finished:    'Finalizado',
  in_progress: 'En vivo',
  created:     'Programado',
  full:        'Completo',
  cancelled:   'Cancelado',
}

const STATUS_COLOR: Record<string, string> = {
  finished:    'text-gray-400',
  in_progress: 'text-blue-400',
  created:     'text-emerald-400',
  full:        'text-yellow-400',
  cancelled:   'text-red-400',
}

const inputClass = 'w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500/60 transition-all text-sm'

export function ProfilePage() {
  const { username } = useParams<{ username?: string }>()
  const navigate = useNavigate()
  const { session, setUserProfile } = useAuthStore()

  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [stats, setStats] = useState<UserStats | null>(null)
  const [badges, setBadges] = useState<Badge[]>([])
  const [history, setHistory] = useState<MatchHistoryItem[]>([])
  const [eventMemberships, setEventMemberships] = useState<EventMembership[]>([])
  const [finishedEventMemberships, setFinishedEventMemberships] = useState<EventMembership[]>([])
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  // Edit mode
  const [isEditing, setIsEditing] = useState(false)
  const [editFirstName, setEditFirstName] = useState('')
  const [editLastName, setEditLastName] = useState('')
  const [editDisplayName, setEditDisplayName] = useState('')
  const [showNicknameInfo, setShowNicknameInfo] = useState(false)
  const [editCity, setEditCity] = useState('')
  const [editCountry, setEditCountry] = useState('')
  const [editPosition, setEditPosition] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [pendingRemove, setPendingRemove] = useState<MatchHistoryItem | null>(null)
  const [removingHist, setRemovingHist] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [ratingTimeline, setRatingTimeline] = useState<RatingPoint[]>([])

  // Photo upload
  const photoInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)

  const isOwnProfile = !username

  useEffect(() => {
    async function load() {
      setLoading(true)
      setNotFound(false)

      let userId: string | null = null

      if (isOwnProfile) {
        userId = session?.user.id ?? null
      } else {
        const { data } = await supabase
          .from('users')
          .select('id')
          .eq('username', username!)
          .single()
        userId = data?.id ?? null
      }

      if (!userId) {
        setNotFound(true)
        setLoading(false)
        return
      }

      const [
        { data: profileData },
        { data: badgeData },
        { data: historyData },
        { data: evMembershipsData },
        { data: ratingData },
      ] = await Promise.all([
        supabase.from('users').select('*').eq('id', userId).single(),
        supabase.from('badges').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
        supabase
          .from('match_participants')
          .select('id, match_id, attendance_status, team, data_removed, matches(*)')
          .eq('user_id', userId)
          .eq('data_removed', false)
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('event_members')
          .select('id, event_id, role, points, events(*)')
          .eq('user_id', userId)
          .eq('status', 'active')
          .order('points', { ascending: false }),
        supabase.from('player_ratings').select('rating').eq('rated_user_id', userId),
      ])

      setProfile(profileData ?? null)
      setBadges(badgeData ?? [])

      // Evolución de rating por fecha (partidos finalizados)
      const { data: rtData } = await supabase
        .from('player_ratings')
        .select('rating, matches!inner(match_date, status)')
        .eq('rated_user_id', userId)
      type RtRow = { rating: number; matches: { match_date: string; status: string } | null }
      const byDate: Record<string, { sum: number; count: number }> = {}
      for (const r of (rtData ?? []) as unknown as RtRow[]) {
        if (r.matches?.status !== 'finished') continue
        const d = r.matches.match_date
        if (!byDate[d]) byDate[d] = { sum: 0, count: 0 }
        byDate[d].sum += r.rating
        byDate[d].count++
      }
      setRatingTimeline(Object.keys(byDate).sort().map(d => ({ date: d, rating: byDate[d].sum / byDate[d].count })))

      const histRows = (historyData as unknown as MatchHistoryItem[]) ?? []
      setHistory(histRows)

      // Compute stats client-side from visible history + ratings (don't depend on the
      // user_stats table being populated by triggers)
      const finishedRows = histRows.filter(h => h.matches?.status === 'finished')
      const played = finishedRows.filter(h => h.attendance_status === 'confirmed').length
      const absent = finishedRows.filter(h => h.attendance_status === 'absent').length
      const declined = finishedRows.filter(h => h.attendance_status === 'declined').length
      const expected = played + absent + declined
      const ratings = (ratingData ?? []).map(r => r.rating)
      setStats({
        user_id: userId,
        matches_invited: expected,
        matches_confirmed: played,
        matches_played: played,
        matches_cancelled: declined,
        commitment_ratio: expected > 0 ? played / expected : 0,
        average_rating: ratings.length > 0 ? ratings.reduce((s, r) => s + r, 0) / ratings.length : null,
        last_updated_at: new Date().toISOString(),
      })

      const explicitMemberships = (evMembershipsData as unknown as EventMembership[]) ?? []
      const explicitEventIds = new Set(explicitMemberships.map(em => em.event_id))

      // Fallback: events via confirmed match participation (for users not in event_members)
      const confirmedMatchIds = histRows
        .filter(h => h.attendance_status === 'confirmed')
        .map(h => h.match_id)

      let allMemberships = explicitMemberships
      if (confirmedMatchIds.length > 0) {
        const { data: matchEventData } = await supabase
          .from('matches')
          .select('event_id, events(*)')
          .in('id', confirmedMatchIds)
          .not('event_id', 'is', null)

        const seen = new Set<string>()
        const extra: EventMembership[] = []
        for (const row of (matchEventData ?? [])) {
          const eid = row.event_id as string
          if (eid && !explicitEventIds.has(eid) && !seen.has(eid)) {
            seen.add(eid)
            extra.push({
              id: `mp_${eid}`,
              event_id: eid,
              role: 'member',
              points: 0,
              events: row.events as unknown as EventWithDetails,
            })
          }
        }
        allMemberships = [...explicitMemberships, ...extra]
      }

      setEventMemberships(allMemberships.filter(em => em.events?.is_active !== false))
      setFinishedEventMemberships(allMemberships.filter(em => em.events?.is_active === false))
      setLoading(false)
    }

    load()
  }, [username, isOwnProfile, session?.user.id, reloadKey])

  async function handleRemoveFromHistory() {
    if (!pendingRemove) return
    setRemovingHist(true)
    await supabase.from('match_participants').update({ data_removed: true }).eq('id', pendingRemove.id)
    await supabase.rpc('recalc_points_for_match', { p_match_id: pendingRemove.match_id })
    setPendingRemove(null)
    setRemovingHist(false)
    setReloadKey(k => k + 1)
  }

  function startEditing() {
    if (!profile) return
    setEditFirstName(profile.first_name)
    setEditLastName(profile.last_name)
    setEditDisplayName(profile.display_name ?? '')
    setEditCity(profile.city)
    setEditCountry(profile.country)
    setEditPosition(profile.general_position)
    setEditError(null)
    setIsEditing(true)
  }

  async function handleSaveProfile() {
    if (!session || !profile) return
    setSavingProfile(true)
    setEditError(null)

    const { error } = await supabase
      .from('users')
      .update({
        first_name: editFirstName.trim(),
        last_name: editLastName.trim(),
        display_name: editDisplayName.trim() || null,
        city: editCity.trim(),
        country: editCountry.trim(),
        general_position: editPosition as UserProfile['general_position'],
      })
      .eq('id', session.user.id)

    if (error) {
      setEditError(error.message)
      setSavingProfile(false)
      return
    }

    const updated = {
      ...profile,
      first_name: editFirstName.trim(),
      last_name: editLastName.trim(),
      display_name: editDisplayName.trim() || null,
      city: editCity.trim(),
      country: editCountry.trim(),
      general_position: editPosition as UserProfile['general_position'],
    }
    setProfile(updated)
    setUserProfile(updated)
    setIsEditing(false)
    setSavingProfile(false)
  }

  async function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !session) return
    setUploadingPhoto(true)
    setPhotoError(null)

    // Derive extension from MIME type — camera captures often have an empty file.type
    // and/or no extension in the name. Use || (not ??) so empty strings fall through.
    const mimeToExt: Record<string, string> = {
      'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png',
      'image/gif': 'gif', 'image/webp': 'webp', 'image/heic': 'heic',
    }
    const nameExt = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : ''
    const ext = mimeToExt[file.type] || nameExt || 'jpg'
    const contentType = file.type || 'image/jpeg'
    const path = `${session.user.id}/avatar.${ext}`

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(path, file, { upsert: true, contentType })

    if (uploadError) {
      setPhotoError(`No se pudo subir la foto: ${uploadError.message}. Verificá que en Supabase → Storage exista el bucket "avatars" (público) con políticas RLS de escritura.`)
      setUploadingPhoto(false)
      return
    }

    const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(path)
    const photoUrl = `${urlData.publicUrl}?t=${Date.now()}`

    await supabase.from('users').update({ profile_photo_url: photoUrl }).eq('id', session.user.id)

    const updated = { ...profile!, profile_photo_url: photoUrl }
    setProfile(updated)
    setUserProfile(updated)
    setUploadingPhoto(false)
    // Reset input so same file can be re-selected
    e.target.value = ''
  }

  async function handleSignOut() {
    await supabase.auth.signOut()
    navigate('/login')
  }

  async function handleDeleteAccount() {
    if (!session) return
    setDeleting(true)
    setEditError(null)
    // RPC (SECURITY DEFINER) borra los datos del usuario y la cuenta de auth — acción permanente
    const { error } = await supabase.rpc('delete_own_account')
    if (error) {
      setEditError(`No se pudo eliminar la cuenta: ${error.message}`)
      setDeleting(false)
      return
    }
    await supabase.auth.signOut()
    navigate('/login', { replace: true })
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <Spinner size={32} />
      </div>
    )
  }

  if (notFound || !profile) {
    return (
      <div className="min-h-screen bg-gray-950">
        <PageHeader title="Perfil" />
        <p className="text-red-400 p-4">Usuario no encontrado.</p>
      </div>
    )
  }

  const initials = `${profile.first_name[0]}${profile.last_name[0]}`.toUpperCase()
  // El historial del perfil muestra solo partidos finalizados (los 5 más recientes,
  // con botón al historial completo). Los partidos programados / en curso se ven en
  // Home y en el Evento, no acá.
  const finishedMatches = history.filter((h) => h.matches?.status === 'finished')
  const visibleHistory = finishedMatches.slice(0, 5)
  const historyHref = isOwnProfile ? '/profile/history' : `/profile/${username}/history`

  return (
    <div className="min-h-screen bg-gray-950">
      <PageHeader
        title={isOwnProfile ? 'Mi perfil' : `@${profile.username}`}
        rightAction={isOwnProfile ? (
          <button
            onClick={() => setMenuOpen(true)}
            aria-label="Más opciones"
            className="p-1.5 text-fg-muted hover:text-fg transition-colors"
          >
            <Menu size={20} />
          </button>
        ) : undefined}
      />

      <ProfileMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onEditProfile={startEditing}
        onSignOut={handleSignOut}
      />

      <div className="px-4 py-6 space-y-6">

        {/* Avatar + name / edit form */}
        {isEditing ? (
          <div className="bg-white/3 border border-white/6 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between mb-1">
              <p className="text-white text-sm font-semibold">Editar perfil</p>
              <button onClick={() => setIsEditing(false)} className="text-gray-500 hover:text-white transition-colors">
                <X size={18} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input value={editFirstName} onChange={e => setEditFirstName(e.target.value)} placeholder="Nombre" className={inputClass} />
              <input value={editLastName} onChange={e => setEditLastName(e.target.value)} placeholder="Apellido" className={inputClass} />
            </div>
            <div>
              <div className="flex items-center gap-1.5 mb-1 px-1">
                <label className="text-gray-500 text-xs">Apodo / cómo querés que te llamen</label>
                <button
                  type="button"
                  onClick={() => setShowNicknameInfo(true)}
                  aria-label="Dónde aparece tu apodo"
                  className="w-4 h-4 rounded-full bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30 flex items-center justify-center transition-colors"
                >
                  <Info size={11} />
                </button>
              </div>
              <input value={editDisplayName} onChange={e => setEditDisplayName(e.target.value)} placeholder="Ej: Nico (opcional)" className={inputClass} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input value={editCity} onChange={e => setEditCity(e.target.value)} placeholder="Ciudad" className={inputClass} />
              <input value={editCountry} onChange={e => setEditCountry(e.target.value)} placeholder="País" className={inputClass} />
            </div>
            <select
              value={editPosition}
              onChange={e => setEditPosition(e.target.value)}
              className={inputClass}
            >
              {POSITIONS.map(p => (
                <option key={p.value} value={p.value} className="bg-gray-900">{p.label}</option>
              ))}
            </select>
            {editError && <p className="text-red-400 text-xs px-1">{editError}</p>}
            <button
              onClick={handleSaveProfile}
              disabled={savingProfile}
              className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white text-sm font-semibold rounded-xl py-2.5 transition-colors flex items-center justify-center gap-2"
            >
              <Check size={15} />
              {savingProfile ? 'Guardando...' : 'Guardar cambios'}
            </button>

            {/* Danger zone — eliminar cuenta */}
            <div className="pt-3 mt-1 border-t border-white/10">
              {!confirmDelete ? (
                <button
                  onClick={() => setConfirmDelete(true)}
                  className="w-full border border-gray-700 hover:border-red-500 text-gray-500 hover:text-red-400 text-sm rounded-xl py-2.5 transition-colors flex items-center justify-center gap-2"
                >
                  <Trash2 size={15} />
                  Eliminar mi cuenta
                </button>
              ) : (
                <div className="bg-red-950/40 border border-red-500/30 rounded-xl p-4 space-y-3">
                  <p className="text-red-300 text-sm font-medium">¿Eliminar tu cuenta?</p>
                  <p className="text-gray-400 text-xs">
                    Esta acción es <b>permanente</b>: se borran tu perfil, tus partidos, valoraciones y datos asociados, y tu cuenta de acceso. No se puede deshacer.
                  </p>
                  <div className="flex gap-3">
                    <button
                      onClick={handleDeleteAccount}
                      disabled={deleting}
                      className="flex-1 bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white text-sm font-semibold rounded-lg py-2.5 transition-colors"
                    >
                      {deleting ? 'Eliminando...' : 'Sí, eliminar definitivamente'}
                    </button>
                    <button
                      onClick={() => setConfirmDelete(false)}
                      disabled={deleting}
                      className="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm font-semibold rounded-lg py-2.5 transition-colors"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-4">
            {/* Avatar with photo upload */}
            <div className="relative shrink-0">
              {isOwnProfile ? (
                <>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handlePhotoChange}
                  />
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="user"
                    className="hidden"
                    onChange={handlePhotoChange}
                  />
                  <div className="relative">
                    <button
                      onClick={() => photoInputRef.current?.click()}
                      disabled={uploadingPhoto}
                      className="w-16 h-16 rounded-full overflow-hidden relative group"
                    >
                      {profile.profile_photo_url ? (
                        <img src={profile.profile_photo_url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full bg-emerald-500/20 flex items-center justify-center text-2xl font-bold text-emerald-400">
                          {uploadingPhoto ? (
                            <Spinner size={20} />
                          ) : initials}
                        </div>
                      )}
                      {!uploadingPhoto && (
                        <div className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <Camera size={16} className="text-white" />
                        </div>
                      )}
                    </button>
                    {!uploadingPhoto && (
                      <button
                        onClick={e => { e.stopPropagation(); cameraInputRef.current?.click() }}
                        className="absolute -bottom-1 -right-1 w-6 h-6 bg-gray-700 hover:bg-gray-600 border border-gray-600 rounded-full flex items-center justify-center transition-colors"
                        title="Sacar foto"
                      >
                        <Camera size={12} className="text-gray-300" />
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className="w-16 h-16 rounded-full overflow-hidden">
                  {profile.profile_photo_url ? (
                    <img src={profile.profile_photo_url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-emerald-500/20 flex items-center justify-center text-2xl font-bold text-emerald-400">
                      {initials}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <p className="text-white text-xl font-bold">
                  {profile.first_name} {profile.last_name}
                </p>
                {/* Editar perfil se abre desde el menú ☰ del header. */}
              </div>
              <p className="text-gray-400 text-sm">@{profile.username}</p>
              <p className="text-gray-500 text-xs mt-0.5">
                {formatPosition(profile.general_position)} · {profile.city}, {profile.country}
              </p>
            </div>
          </div>
        )}

        {photoError && (
          <p className="text-red-400 text-xs px-1">{photoError}</p>
        )}

        {/* Dashboard: gauges + KPIs */}
        {stats && (
          <>
            <div className="bg-white/4 border border-white/8 rounded-2xl p-4 flex items-center justify-around">
              <RatingGauge value={stats.average_rating} label="Rating" />
              <StatRing pct={stats.commitment_ratio * 100} label="Compromiso" />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <KpiCard value={stats.matches_played} label="Partidos" />
              <div className="relative">
                <KpiCard value={profile.global_points ?? 0} label="Puntos" accent="text-emerald-400" />
                <div className="absolute top-1.5 right-1.5"><PointsInfoButton /></div>
              </div>
              <KpiCard value={stats.average_rating != null ? stats.average_rating.toFixed(1) : '—'} label="Rating" accent="text-violet-400" />
            </div>
          </>
        )}

        {/* Evolución de rating por fechas */}
        {ratingTimeline.length > 0 && (
          <div className="bg-white/4 border border-white/8 rounded-2xl p-4">
            <p className="text-gray-500 text-[10px] uppercase tracking-wide font-semibold mb-2">Evolución de rating</p>
            <RatingTimeline points={ratingTimeline} />
          </div>
        )}

        {/* Badges */}
        <BadgeList badges={badges} />

        {/* Event memberships */}
        {eventMemberships.length > 0 && (
          <div>
            <p className="text-gray-400 text-xs font-medium mb-2">MIS EVENTOS</p>
            <div className="space-y-2">
              {eventMemberships.map((em) => (
                <Link
                  key={em.id}
                  to={`/events/${em.event_id}`}
                  className="block bg-gray-900 rounded-xl px-4 py-3 hover:bg-gray-800 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-white text-sm font-medium">{em.events.event_name}</p>
                        {em.role === 'admin' && (
                          <span className="bg-emerald-500/20 text-emerald-400 text-xs font-medium px-1.5 py-0.5 rounded">
                            Admin
                          </span>
                        )}
                      </div>
                    </div>
                    {em.points > 0 && (
                      <span className="text-emerald-400 font-semibold text-sm">{em.points} pts</span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Finished event memberships */}
        {finishedEventMemberships.length > 0 && (
          <div>
            <p className="text-gray-400 text-xs font-medium mb-2">EVENTOS FINALIZADOS</p>
            <div className="space-y-2">
              {finishedEventMemberships.map((em) => (
                <Link
                  key={em.id}
                  to={`/events/${em.event_id}`}
                  className="block bg-gray-900/60 rounded-xl px-4 py-3 hover:bg-gray-800/60 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      <p className="text-gray-400 text-sm font-medium truncate">{em.events.event_name}</p>
                      {em.role === 'admin' && (
                        <span className="bg-gray-700 text-gray-400 text-xs font-medium px-1.5 py-0.5 rounded shrink-0">
                          Admin
                        </span>
                      )}
                    </div>
                    <span className="text-gray-600 text-xs font-medium shrink-0 ml-3">Finalizado</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Match history */}
        <div>
          <p className="text-gray-400 text-xs font-medium mb-2">
            HISTORIAL ({finishedMatches.length} partidos)
          </p>
          {history.length === 0 ? (
            <p className="text-gray-500 text-sm">Sin partidos todavía.</p>
          ) : (
            <div className="space-y-2">
              {visibleHistory.map((h) => {
                const m = h.matches
                if (!m) return null
                return (
                  <div key={h.id} className="flex items-stretch bg-gray-900 rounded-xl overflow-hidden">
                    <Link to={`/matches/${m.id}`} className="flex-1 min-w-0 flex items-center justify-between px-4 py-3 hover:bg-gray-800 transition-colors">
                      <div className="min-w-0 pr-3">
                        <p className="text-white text-sm font-medium truncate">{m.location_name}</p>
                        <p className="text-gray-500 text-xs mt-0.5">{formatMatchDate(m.match_date)}</p>
                      </div>
                      <div className="text-right shrink-0">
                        {m.status === 'finished' && m.final_score && (
                          <p className="text-white text-sm font-bold">{m.final_score}</p>
                        )}
                        <p className={`text-xs ${STATUS_COLOR[m.status] ?? 'text-gray-400'}`}>
                          {STATUS_LABEL[m.status] ?? m.status}
                        </p>
                        {h.team && (
                          <p className="text-gray-600 text-xs">{teamName(h.team as 'A' | 'B', m.team_a_name, m.team_b_name)}</p>
                        )}
                      </div>
                    </Link>
                    {isOwnProfile && (
                      <button
                        onClick={() => setPendingRemove(h)}
                        title="Quitar de mi historial"
                        className="shrink-0 w-11 flex items-center justify-center text-gray-600 hover:text-red-400 hover:bg-red-500/10 border-l border-white/5 transition-colors"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
          {finishedMatches.length > 5 && (
            <button
              onClick={() => navigate(historyHref)}
              className="w-full mt-2 text-emerald-400 hover:text-emerald-300 text-sm font-medium py-2 transition-colors"
            >
              Ver historial completo ({finishedMatches.length})
            </button>
          )}
        </div>

        {/* Cerrar sesión vive en el menú ☰ del header, junto al resto de los ajustes. */}
      </div>

      {/* Modal: dónde aparece el apodo */}
      {showNicknameInfo && (
        <div
          className="fixed inset-0 z-[60] bg-black/70 flex items-end sm:items-center justify-center p-4"
          onClick={() => setShowNicknameInfo(false)}
        >
          <div
            className="w-full max-w-md bg-gray-900 border border-white/10 rounded-2xl p-5 space-y-3 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-white font-semibold">Tu apodo</h3>
              <button onClick={() => setShowNicknameInfo(false)} className="text-gray-500 hover:text-white transition-colors">
                <X size={18} />
              </button>
            </div>
            <p className="text-gray-300 text-sm">
              Tu apodo se muestra en el <b>inicio</b> y en la <b>cancha</b>. Si es distinto de tu nombre,
              quien registre el partido (veedor) te verá como <b>«Nombre Apellido (apodo)»</b> para poder identificarte.
            </p>
            <p className="text-gray-500 text-xs">Dejalo vacío para usar tu nombre y apellido.</p>
          </div>
        </div>
      )}

      {/* Modal: quitar partido de mi historial */}
      {pendingRemove && (() => {
        const played = pendingRemove.attendance_status === 'confirmed' && pendingRemove.matches?.status === 'finished'
        return (
          <div className="fixed inset-0 z-[60] bg-black/70 flex items-end sm:items-center justify-center p-4" onClick={() => setPendingRemove(null)}>
            <div className="w-full max-w-md bg-gray-900 border border-white/10 rounded-2xl p-5 space-y-3 shadow-2xl" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <h3 className="text-white font-semibold">Quitar de mi historial</h3>
                <button onClick={() => setPendingRemove(null)} className="text-gray-500 hover:text-white transition-colors"><X size={18} /></button>
              </div>
              <p className="text-gray-300 text-sm">
                {played
                  ? <>Vas a quitar este partido de tu historial. Se <b>descontarán tus puntos y tu PJ</b> de este partido. Vas a seguir figurando en el partido como <b>«datos eliminados»</b>. Solo afecta tus datos.</>
                  : <>Se quitará este partido de tu historial.</>}
              </p>
              <div className="flex gap-3 pt-1">
                <button onClick={handleRemoveFromHistory} disabled={removingHist} className="flex-1 bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white text-sm font-semibold rounded-lg py-2.5 transition-colors">
                  {removingHist ? 'Quitando…' : 'Sí, quitar'}
                </button>
                <button onClick={() => setPendingRemove(null)} disabled={removingHist} className="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm font-semibold rounded-lg py-2.5 transition-colors">Cancelar</button>
              </div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}
