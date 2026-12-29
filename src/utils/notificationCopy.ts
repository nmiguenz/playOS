import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { formatTime } from './formatters'
import type { PendingAction } from '@/hooks/usePendingActions'
import type { NotificationData, NotificationKind } from '@/types/database.types'

/**
 * De `kind` + `data` al texto que se lee en la campana.
 *
 * El texto vive acá y no en la base a propósito: cambiar una redacción es un
 * deploy y no una migración, y el castellano de los avisos queda al lado del
 * resto de la copy en vez de enterrado en plpgsql.
 */

export interface NotificationMatchRef {
  id: string
  match_date: string
  start_time: string
  location_name: string | null
}

export interface NotificationEventRef {
  id: string
  event_name: string
}

export interface NotificationCopyContext {
  match?: NotificationMatchRef | null
  event?: NotificationEventRef | null
  /** Puntos del partido, pedidos en vivo. Solo lo usa `match_finished`. */
  points?: number | null
}

export interface NotificationCopy {
  title: string
  detail: string | null
  /** A dónde lleva tocar el aviso. */
  href: string | null
}

/** "sáb 2 ago · 21:00" — corto, porque en la campana hay poco lugar. */
export function shortWhen(date: string, time: string): string {
  return `${format(parseISO(date), 'EEE d MMM', { locale: es })} · ${formatTime(time)}`
}

/** El detalle del partido con la votación ya abierta. */
export function voteHref(matchId: string): string {
  return `/matches/${matchId}?votar=1`
}

export function notificationCopy(
  kind: NotificationKind,
  data: NotificationData,
  ctx: NotificationCopyContext,
): NotificationCopy {
  const { match, event, points } = ctx
  const when = match ? shortWhen(match.match_date, match.start_time) : null
  const where = match?.location_name ?? null
  // El partido se identifica por cuándo y dónde: es como lo tiene guardado
  // cualquiera en la cabeza.
  const which = [when, where].filter(Boolean).join(' · ') || null
  const toMatch = match ? `/matches/${match.id}` : null
  const toVote = match ? voteHref(match.id) : null
  const closes = data.closes_at
    ? format(parseISO(data.closes_at), "EEEE 'a las' HH:mm", { locale: es })
    : null
  const toEvent = event ? `/events/${event.id}` : null

  switch (kind) {
    case 'match_invited':
      return { title: 'Te sumaron a un partido', detail: which, href: toMatch }

    case 'promoted_from_waitlist':
      return {
        title: 'Se liberó un lugar: estás adentro',
        detail: which,
        href: toMatch,
      }

    case 'moved_to_waitlist':
      return {
        title: 'Pasaste a la lista de espera',
        detail: which ? `${which}. Te avisamos si se libera un lugar.` : null,
        href: toMatch,
      }

    case 'teams_confirmed':
      return { title: 'Ya están los equipos', detail: which, href: toMatch }

    case 'match_cancelled':
      return { title: 'Se canceló el partido', detail: which, href: toMatch }

    case 'match_moved': {
      // Lo que importa es qué cambió, así que se muestra el antes y el después.
      const before = data.from_date && data.from_time
        ? shortWhen(data.from_date, data.from_time)
        : null
      const movedTime = before && before !== when
      const movedPlace = data.from_place != null && data.from_place !== where
      const title = movedTime && movedPlace
        ? 'Cambiaron la hora y la cancha'
        : movedPlace
          ? 'Cambiaron la cancha'
          : 'Cambiaron el horario'
      const from = [movedTime ? before : null, movedPlace ? data.from_place : null]
        .filter(Boolean).join(' · ')
      return {
        title,
        detail: from ? `Antes: ${from}. Ahora: ${which}` : which,
        href: toMatch,
      }
    }

    case 'match_finished': {
      const pts = points != null
        ? `${points > 0 ? `+${points}` : points} ${Math.abs(points) === 1 ? 'punto' : 'puntos'}`
        : null
      return {
        title: 'Terminó el partido: votá a los que jugaron',
        detail: [pts, which].filter(Boolean).join(' · ') || null,
        href: toVote,
      }
    }

    case 'you_are_mvp':
      return { title: 'Fuiste la figura del partido', detail: which, href: toMatch }

    case 'match_full':
      return { title: 'Se completó el partido', detail: which, href: toMatch }

    case 'match_started':
      return { title: 'Arrancó el partido', detail: which, href: toMatch }

    case 'admin_player_dropped':
      return {
        title: `${data.name ?? 'Alguien'} se bajó del partido`,
        detail: which,
        href: toMatch,
      }

    case 'admin_low_players':
      // Igual que la alerta: el número es para el mínimo, no para los cupos.
      return {
        title: data.missing ? `Faltan ${data.missing} para el mínimo` : 'Faltan jugadores',
        detail: which,
        href: toMatch,
      }

    case 'admin_unclosed':
      return {
        title: 'Este partido quedó sin cerrar',
        detail: which ? `${which}. Cargá el resultado o marcalo como no jugado.` : null,
        href: toMatch,
      }

    case 'reminder_today':
      return {
        title: match ? `Hoy jugás a las ${formatTime(match.start_time)}` : 'Hoy jugás',
        detail: where,
        href: toMatch,
      }

    case 'reminder_cutoff':
      return {
        title: 'Cierra el plazo y no respondiste',
        detail: which,
        href: toMatch,
      }

    case 'voting_halfway':
      return {
        title: 'Falta tu voto',
        detail: closes ? `Tenés hasta el ${closes}` : which,
        href: toVote,
      }

    case 'reminder_voting':
      return {
        title: 'Última chance de votar',
        detail: closes ? `La votación cierra el ${closes}` : which,
        href: toVote,
      }

    case 'event_invited':
      return {
        title: 'Te invitaron a un evento',
        detail: event?.event_name ?? null,
        href: toEvent,
      }

    case 'made_admin':
      return {
        title: 'Ahora sos admin',
        detail: event?.event_name ?? null,
        href: toEvent,
      }

    case 'event_finished':
      return {
        title: 'Se finalizó el evento',
        detail: event?.event_name ?? null,
        href: toEvent,
      }

    case 'event_member_joined':
      return {
        title: `${data.name ?? 'Alguien'} se sumó al evento`,
        detail: event?.event_name ?? null,
        href: toEvent,
      }
  }
}

/**
 * Y el texto de las ALERTAS. Vive al lado del de los avisos porque conviven en
 * la misma campana y tienen que sonar a la misma app.
 */
export function pendingCopy(a: PendingAction): { title: string; detail: string | null; href: string } {
  switch (a.kind) {
    case 'respond_match':
      return {
        title: 'Te falta responder',
        detail: shortWhen(a.match.match_date, a.match.start_time),
        href: `/matches/${a.match.id}`,
      }
    case 'event_invite':
      return {
        title: 'Te invitaron a un evento',
        detail: a.event.event_name,
        href: `/events/${a.event.id}`,
      }
    case 'rate_match':
      return {
        title: 'Podés valorar a los que jugaron',
        detail: shortWhen(a.match.match_date, a.match.start_time),
        href: voteHref(a.match.id),
      }
    case 'admin_unclosed':
      return {
        title: '¿Se jugó este partido?',
        detail: shortWhen(a.match.match_date, a.match.start_time),
        href: `/matches/${a.match.id}`,
      }
    case 'admin_low_players': {
      // El número es el que falta para el MÍNIMO con el que se juega, no para
      // llenar los cupos. Decirlo así evita leer "faltan 9" y buscar 9 lugares
      // libres cuando en realidad quedan 11.
      const missing = a.required - a.confirmed
      return {
        title: `Faltan ${missing} para el mínimo`,
        detail: `${shortWhen(a.match.match_date, a.match.start_time)} · ${a.confirmed} de ${a.match.total_slots} confirmados, mínimo ${a.required}`,
        href: `/matches/${a.match.id}`,
      }
    }
    case 'admin_teams':
      return {
        title: 'Los equipos siguen sin confirmar',
        detail: shortWhen(a.match.match_date, a.match.start_time),
        href: `/matches/${a.match.id}`,
      }
  }
}

/** "hace 2 h", "ayer", "3 mar". Lo justo para ubicar el aviso en el tiempo. */
export function timeAgo(iso: string, now = Date.now()): string {
  const diff = now - new Date(iso).getTime()
  const min = Math.round(diff / 60_000)
  if (min < 1) return 'recién'
  if (min < 60) return `hace ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.round(h / 24)
  if (d === 1) return 'ayer'
  if (d < 7) return `hace ${d} días`
  return format(parseISO(iso), 'd MMM', { locale: es })
}
