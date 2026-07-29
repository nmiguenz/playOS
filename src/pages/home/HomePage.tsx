import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { ChevronRight } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'
import { formatMatchDate, formatTime } from '@/utils/formatters'
import { confirmAttendance } from '@/utils/attendanceActions'
import { useMatchCalendar } from '@/hooks/useMatchCalendar'
import { AppHeader } from '@/components/layout/AppHeader'
import { WeekStrip } from '@/components/calendar/WeekStrip'
import { Button } from '@/components/ui/Button'
import { EmptyState, SectionLabel, Skeleton } from '@/components/ui/Card'
import { SlotMeter } from '@/components/ui/SlotMeter'
import { Accordion, AccordionItem } from '@/components/ui/Accordion'
import { PWAInstallModal } from '@/components/pwa/PWAInstallModal'
import { useMyStats } from '@/hooks/useMyStats'
import type { Database } from '@/types/database.types'

type Match = Database['public']['Tables']['matches']['Row']
type Participant = Database['public']['Tables']['match_participants']['Row'] & { matches: Match }
type Event = Database['public']['Tables']['events']['Row']
type EventInvite = Database['public']['Tables']['event_members']['Row'] & { events: Event }

const STATUS_LABEL: Record<string, string> = {
  created: 'Abierto',
  full: 'Completo',
  in_progress: 'En juego',
}

export function HomePage() {
  const { session, userProfile } = useAuthStore()
  const navigate = useNavigate()
  const [upcoming, setUpcoming] = useState<Participant[]>([])
  const [liveMatches, setLiveMatches] = useState<Participant[]>([])
  const [favoriteEvent, setFavoriteEvent] = useState<Event | null>(null)
  const [eventInvites, setEventInvites] = useState<EventInvite[]>([])
  const [expiredMatches, setExpiredMatches] = useState<Match[]>([])
  const [loading, setLoading] = useState(true)
  const [acceptingEvent, setAcceptingEvent] = useState<string | null>(null)
  const [dismissedExpired, setDismissedExpired] = useState<Set<string>>(new Set())
  const [resolvingExpired, setResolvingExpired] = useState<string | null>(null)
  // Se decide una sola vez, al montar: no hace falta un efecto para esto.
  const [showPwaModal, setShowPwaModal] = useState(() => {
    if (typeof window === 'undefined') return false
    if (localStorage.getItem('pwaInstallDismissed') === '1') return false
    if (window.matchMedia?.('(display-mode: standalone)').matches) return false
    if (sessionStorage.getItem('justLoggedIn') !== '1') return false
    sessionStorage.removeItem('justLoggedIn')
    return true
  })
  // Los cupos se guardan junto al id del partido: así, cuando cambia el
  // protagonista, alcanza con ignorar los datos viejos en vez de limpiarlos.
  const [heroCounts, setHeroCounts] = useState<{ matchId: string; confirmed: number; waitlist: number } | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)

  const { byDay } = useMatchCalendar(useMemo(() => new Date(), []))
  const stats = useMyStats()

  async function load() {
    if (!session) return
    const today = new Date().toISOString().slice(0, 10)

    const [{ data: matchData }, { data: evData }, { data: expiredData }] = await Promise.all([
      supabase
        .from('match_participants')
        .select('*, matches(*)')
        .eq('user_id', session.user.id)
        .in('attendance_status', ['invited', 'confirmed', 'waitlist'])
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('event_members')
        .select('*, events(*)')
        .eq('user_id', session.user.id)
        .eq('status', 'invited'),
      supabase
        .from('matches')
        .select('*')
        .eq('created_by', session.user.id)
        .in('status', ['created', 'full'])
        .lt('match_date', today)
        .order('match_date', { ascending: false })
        .limit(10),
    ])

    const rows = (matchData ?? []) as unknown as Participant[]
    setUpcoming(
      rows
        .filter(r =>
          r.matches.match_date >= today
          && r.matches.status !== 'finished'
          && r.matches.status !== 'cancelled'
          && r.matches.status !== 'in_progress')
        // El más cercano primero: es el que la Home tiene que contestar.
        .sort((a, b) =>
          `${a.matches.match_date}${a.matches.start_time}`
            .localeCompare(`${b.matches.match_date}${b.matches.start_time}`)),
    )
    setLiveMatches(rows.filter(r => r.matches.status === 'in_progress'))
    setEventInvites((evData as unknown as EventInvite[]) ?? [])
    setExpiredMatches((expiredData as Match[]) ?? [])
    setLoading(false)
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [session])

  const favId = userProfile?.favorite_event_id ?? null
  useEffect(() => {
    if (!favId) return
    supabase.from('events').select('*').eq('id', favId).maybeSingle()
      .then(({ data }) => setFavoriteEvent(data as Event | null))
  }, [favId])
  // Si cambió el favorito, se ignora el cacheado en vez de limpiarlo con un efecto.
  const favorite = favId && favoriteEvent?.id === favId ? favoriteEvent : null

  const live = liveMatches[0] ?? null
  const hero = live ?? upcoming[0] ?? null
  const heroId = hero?.matches.id ?? null

  // Cupos del partido protagonista, para el marcador.
  useEffect(() => {
    if (!heroId) return
    supabase
      .from('match_participants')
      .select('attendance_status')
      .eq('match_id', heroId)
      .then(({ data }) => {
        let confirmed = 0, waitlist = 0
        for (const p of (data ?? [])) {
          if (p.attendance_status === 'confirmed') confirmed++
          else if (p.attendance_status === 'waitlist') waitlist++
        }
        setHeroCounts({ matchId: heroId, confirmed, waitlist })
      })
  }, [heroId])
  const counts = heroCounts?.matchId === heroId ? heroCounts : null

  async function handleVoy() {
    if (!hero) return
    setConfirming(true)
    setConfirmError(null)
    const result = await confirmAttendance({
      participantId: hero.id,
      userId: hero.user_id,
      match: hero.matches,
      confirmedCount: counts?.confirmed ?? 0,
    })
    setConfirming(false)
    if (!result.ok) { setConfirmError(result.error); return }
    await load()
  }

  async function handleAcceptEventInvite(memberId: string) {
    setAcceptingEvent(memberId)
    await supabase.from('event_members').update({ status: 'active' }).eq('id', memberId)
    setEventInvites(prev => prev.filter(e => e.id !== memberId))
    setAcceptingEvent(null)
  }

  async function handleExpiredPlayed(match: Match) {
    setResolvingExpired(match.id)
    await supabase.from('matches').update({
      status: 'in_progress',
      started_at: `${match.match_date}T${match.start_time}`,
    }).eq('id', match.id)
    navigate(`/matches/${match.id}/finalize`)
  }

  async function handleExpiredCancelled(matchId: string) {
    setResolvingExpired(matchId)
    await supabase.from('matches').update({ status: 'cancelled' }).eq('id', matchId)
    setExpiredMatches(prev => prev.filter(m => m.id !== matchId))
    setResolvingExpired(null)
  }

  const visibleExpired = expiredMatches.filter(m => !dismissedExpired.has(m.id))
  const pending = upcoming.filter(r => r.attendance_status === 'invited')
  const attentionCount = visibleExpired.length + pending.length + eventInvites.length
  const rest = upcoming.filter(r => r.matches.id !== hero?.matches.id)

  return (
    <div>
      <AppHeader favorite={favorite ? { id: favorite.id, name: favorite.event_name } : null} />

      <div className="px-4 py-5 space-y-7">

        {/* ── El partido que viene: lo único que casi siempre importa ── */}
        {loading ? (
          <Skeleton className="h-40" />
        ) : hero ? (
          <section>
            <p className="tabular text-2xs uppercase tracking-wider text-fg-muted">
              {live
                ? 'Ahora'
                : `${format(parseISO(hero.matches.match_date), "EEE d MMM", { locale: es })} · ${formatTime(hero.matches.start_time)}`}
            </p>
            <h1 className="text-xl font-bold text-fg leading-tight mt-1">
              {favorite && hero.matches.event_id === favorite.id
                ? favorite.event_name
                : hero.matches.location_name ?? 'Tu próximo partido'}
            </h1>
            <p className="text-sm text-fg-muted mt-0.5 truncate">
              {hero.matches.location_name ?? hero.matches.location_address ?? ''}
            </p>

            {counts && hero.matches.total_slots > 0 && (
              <SlotMeter
                className="mt-4"
                confirmed={counts.confirmed}
                waitlist={counts.waitlist}
                total={hero.matches.total_slots}
              />
            )}

            {confirmError && (
              <p className="mt-3 text-xs text-live">{confirmError}</p>
            )}

            <div className="flex gap-2 mt-4">
              {live ? (
                <Button full onClick={() => navigate(`/matches/${hero.matches.id}/live`)}>
                  Ver el partido en vivo
                </Button>
              ) : hero.attendance_status === 'invited' ? (
                <>
                  <Button full onClick={handleVoy} disabled={confirming}>
                    {confirming ? 'Guardando…' : 'Voy'}
                  </Button>
                  <Button variant="secondary" onClick={() => navigate(`/matches/${hero.matches.id}`)}>
                    Ver partido
                  </Button>
                </>
              ) : (
                <Button full variant="secondary" onClick={() => navigate(`/matches/${hero.matches.id}`)}>
                  {hero.attendance_status === 'waitlist' ? 'Estás en espera · Ver partido' : 'Ver partido'}
                </Button>
              )}
            </div>
          </section>
        ) : (
          <EmptyState
            title="Todavía no tenés ningún partido. Creá uno o pedile a tu grupo que te invite."
            action={<Button size="sm" onClick={() => navigate('/matches/new')}>Crear un partido</Button>}
          />
        )}

        {/* ── La semana de un vistazo ── */}
        <section className="border-y border-border -mx-4 px-2 py-1">
          <WeekStrip byDay={byDay} />
        </section>

        {/* ── Todo lo que espera una respuesta, junto ── */}
        {attentionCount > 0 && (
          <section className="space-y-2">
            <SectionLabel>Necesita tu atención · {attentionCount}</SectionLabel>

            {visibleExpired.map(m => (
              <div key={m.id} className="rounded-card border border-attention/30 bg-attention/8 p-3.5 space-y-3">
                <div>
                  <p className="text-sm font-semibold text-fg">¿Se jugó este partido?</p>
                  <p className="text-xs text-fg-muted mt-0.5 first-letter:uppercase">
                    {formatMatchDate(m.match_date)} · {formatTime(m.start_time)} · {m.location_name ?? m.location_address}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" className="flex-1" disabled={resolvingExpired === m.id}
                    onClick={() => handleExpiredPlayed(m)}>
                    Sí, cargar resultado
                  </Button>
                  <Button size="sm" variant="danger" className="flex-1" disabled={resolvingExpired === m.id}
                    onClick={() => handleExpiredCancelled(m.id)}>
                    No se jugó
                  </Button>
                  <Button size="sm" variant="ghost"
                    onClick={() => setDismissedExpired(prev => new Set([...prev, m.id]))}>
                    Después
                  </Button>
                </div>
              </div>
            ))}

            {pending.map(r => (
              <button
                key={r.id}
                onClick={() => navigate(`/matches/${r.matches.id}`)}
                className="w-full text-left rounded-card border border-border bg-surface p-3.5 flex items-center gap-3 hover:border-fg-muted/40 transition-colors"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-attention shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-fg">Te falta responder</p>
                  <p className="text-xs text-fg-muted truncate first-letter:uppercase">
                    {formatMatchDate(r.matches.match_date)} · {formatTime(r.matches.start_time)}
                  </p>
                </div>
                <ChevronRight size={15} className="text-fg-muted shrink-0" />
              </button>
            ))}

            {eventInvites.map(inv => (
              <div key={inv.id} className="rounded-card border border-border bg-surface p-3.5 flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-fg truncate">{inv.events.event_name}</p>
                  <p className="text-xs text-fg-muted">Te invitaron al evento</p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => navigate(`/events/${inv.event_id}`)}>Ver</Button>
                <Button size="sm" disabled={acceptingEvent === inv.id}
                  onClick={() => handleAcceptEventInvite(inv.id)}>
                  Unirme
                </Button>
              </div>
            ))}
          </section>
        )}

        {/* ── Tus números ── */}
        {stats && stats.played > 0 && (
          <section>
            <SectionLabel className="mb-2">Tus números</SectionLabel>
            <div className="grid grid-cols-4 gap-2">
              {[
                { v: String(stats.played), l: 'PJ' },
                { v: stats.avgRating != null ? stats.avgRating.toFixed(1) : '—', l: 'Prom.' },
                { v: String(stats.goals), l: 'Goles' },
                { v: `${Math.round(stats.attendance * 100)}%`, l: 'Asist.' },
              ].map(k => (
                <div key={k.l} className="rounded-card border border-border bg-surface py-3 text-center">
                  <p className="tabular text-lg font-semibold text-fg leading-none">{k.v}</p>
                  <p className="text-2xs text-fg-muted mt-1">{k.l}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── Próximos ── */}
        {rest.length > 0 && (
          <section className="space-y-2">
            <SectionLabel>Después</SectionLabel>
            {rest.map(r => (
              <button
                key={r.id}
                onClick={() => navigate(`/matches/${r.matches.id}`)}
                className="w-full text-left rounded-card border border-border bg-surface p-3.5 flex items-center gap-3 hover:border-fg-muted/40 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="tabular text-2xs uppercase text-fg-muted">
                    {format(parseISO(r.matches.match_date), 'EEE d MMM', { locale: es })} · {formatTime(r.matches.start_time)}
                  </p>
                  <p className="text-sm font-medium text-fg truncate mt-0.5">
                    {r.matches.location_name ?? r.matches.location_address}
                  </p>
                </div>
                <span className="text-2xs text-fg-muted shrink-0">
                  {r.attendance_status === 'waitlist' ? 'En espera' : STATUS_LABEL[r.matches.status]}
                </span>
                <ChevronRight size={15} className="text-fg-muted shrink-0" />
              </button>
            ))}
          </section>
        )}

        {/* ── Cómo funciona ── */}
        <section>
          <SectionLabel className="mb-1">Cómo funciona</SectionLabel>
          <Accordion>
            <AccordionItem question="¿Cómo se decide quién juega?">
              <p>
                Cuando hay más anotados que lugares, entran primero los de mayor prioridad.
                La prioridad es tu promedio de asistencia en el evento: de los partidos que
                confirmaste, cuántos fuiste realmente.
              </p>
              <p>
                Es un promedio suavizado, así que si recién arrancás no quedás último ni primero:
                empezás en el medio y se va acomodando con los partidos que jugás.
              </p>
            </AccordionItem>
            <AccordionItem question="Quedé en espera. ¿Entro?">
              <p>
                Sí, si se libera un lugar. Cuando alguien cancela, sube automáticamente el de mayor
                prioridad que esté esperando.
              </p>
              <p>
                Además hay un plazo de confirmación: pasado ese plazo, los que no respondieron
                liberan su lugar y entran los que están en espera.
              </p>
            </AccordionItem>
            <AccordionItem question="¿Cómo se arman los equipos?">
              <p>
                En eventos con al menos 5 partidos jugados, los equipos se arman solos buscando que
                queden parejos en valoración, puntos, goles, resultados y asistencia, respetando las
                posiciones y dejando un arquero por lado.
              </p>
              <p>
                Hasta que un admin los confirme es una previa: se reacomoda sola a medida que la
                gente responde. Después de confirmados, solo los admins los cambian.
              </p>
            </AccordionItem>
            <AccordionItem question="¿Cómo se ganan puntos?">
              <p>
                Ir suma 3. Ganar suma 2 más y empatar 1. Ser goleador del partido suma 1, y ser la
                figura suma otro.
              </p>
              <p>
                Faltar sin avisar resta 3, y cancelar con menos de 12 horas resta 2. Los invitados
                sin cuenta no suman ni votan.
              </p>
            </AccordionItem>
            <AccordionItem question="¿Qué es el veedor?">
              <p>
                Es un link público para que alguien que no juega —o que no tiene cuenta— pueda cargar
                los goles del partido en vivo desde su teléfono.
              </p>
            </AccordionItem>
          </Accordion>
        </section>
      </div>

      {showPwaModal && (
        <PWAInstallModal
          onClose={() => setShowPwaModal(false)}
          onDismiss={() => { localStorage.setItem('pwaInstallDismissed', '1'); setShowPwaModal(false) }}
        />
      )}
    </div>
  )
}
