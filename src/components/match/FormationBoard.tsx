import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  DndContext, useDraggable, useDroppable, PointerSensor, TouchSensor,
  useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import { supabase } from '@/lib/supabase'
import type { MatchParticipantWithUser } from '@/types/app.types'
import {
  FOOTBALL_TYPE_LABEL, formationOptions, rowsForTeam,
  slotPositions, autoAssign, teamSizes, fitFormation, customTeamName,
} from '@/utils/formations'
import { participantInitials, participantShortName, participantPhoto } from '@/utils/participants'
import type { BibPair } from '@/utils/bibs'
import { Bib } from '@/components/ui/Bib'
import { LivePitch } from '@/components/match/LivePitch'

const POS_BORDER: Record<string, string> = {
  goalkeeper: 'border-attention',
  defender: 'border-blue-400',
  midfielder: 'border-accent',
  forward: 'border-live',
}

export type Assign = Record<string, { team: 'A' | 'B'; slot: number }>

interface Props {
  matchId: string
  confirmed: MatchParticipantWithUser[]
  initialFormationA: string | null
  initialFormationB: string | null
  initialTeamAName: string | null
  initialTeamBName: string | null
  /** Las pecheras: dan el nombre por defecto de cada equipo. */
  bibs: BibPair
  /** Solo los admins (organizador o admin del evento) pueden tocar los equipos. */
  canEdit: boolean
  /** Los equipos ya fueron confirmados por un admin: mandan los datos guardados. */
  locked: boolean
  /**
   * Reparto balanceado calculado afuera (determinista). Mientras no esté
   * confirmado, la cancha lo sigue y se reacomoda al confirmar jugadores.
   * `null` = el evento no llega al umbral, se usa el reparto aleatorio de antes.
   */
  preview?: Assign | null
  /**
   * Goles + puntuación por participante. Solo desempata dónde se para cada uno:
   * a igual posición declarada, el que más hizo va más adelante.
   */
  attack?: Record<string, number>
  /** Panel de balance, renderizado con la asignación que se está viendo. */
  renderBalance?: (assign: Assign) => ReactNode
  /** Goles de cada uno, por id de participante. Solo con el partido terminado. */
  goalsByParticipant?: Record<string, number>
  onSaved: () => void | Promise<void>
}

function PlayerChip({ p, editable }: { p: MatchParticipantWithUser; editable: boolean }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: p.id, disabled: !editable,
  })
  const style = transform
    ? { transform: `translate(${transform.x}px, ${transform.y}px)`, touchAction: 'none' as const }
    : { touchAction: 'none' as const }
  const photo = participantPhoto(p)
  const border = p.users ? (POS_BORDER[p.users.general_position] ?? 'border-border') : 'border-border'

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={`flex flex-col items-center gap-0.5 ${editable ? 'cursor-grab active:cursor-grabbing' : ''} ${isDragging ? 'z-50 opacity-90' : ''}`}
    >
      <div className={`w-9 h-9 md:w-11 md:h-11 rounded-full overflow-hidden border-2 ${border} bg-surface-2 flex items-center justify-center`}>
        {photo ? (
          <img src={photo} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
        ) : (
          <span className="text-fg text-[11px] font-bold">{participantInitials(p)}</span>
        )}
      </div>
      {/* La cancha es verde oscura en los dos temas: acá el texto va siempre claro. */}
      <span className="text-white text-[9px] font-medium leading-none whitespace-nowrap drop-shadow">
        {participantShortName(p)}
      </span>
    </div>
  )
}

function SlotCell({ id, x, y, children }: { id: string; x: number; y: number; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <div
      ref={setNodeRef}
      className="absolute"
      style={{ left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)' }}
    >
      <div className={`rounded-full ${isOver ? 'ring-2 ring-white' : ''}`}>
        {children ?? (
          <div className="w-9 h-9 md:w-11 md:h-11 rounded-full border-2 border-dashed border-border" />
        )}
      </div>
    </div>
  )
}

export function FormationBoard({ matchId, confirmed, initialFormationA, initialFormationB, initialTeamAName, initialTeamBName, bibs, canEdit, locked, preview, attack, renderBalance, goalsByParticipant, onSaved }: Props) {
  const n = confirmed.length
  const [sizeA, sizeB] = teamSizes(n)

  // Las posiciones que declaró el plantel: de ahí sale la formación cuando no
  // hay una guardada que encaje. Se pasa el pozo completo, igual que en la
  // previa del detalle, para que los slot_index den lo mismo en las dos.
  const squad = confirmed.map(p => p.users?.general_position ?? 'midfielder')

  // Formaciones de arranque ajustadas al tamaño actual del equipo.
  const startFormA = fitFormation(initialFormationA, sizeA, squad)
  const startFormB = fitFormation(initialFormationB, sizeB, squad)

  // Reparto por defecto cuando no hay previa balanceada (evento sin historial
  // suficiente o partido suelto): el aleatorio por posición de siempre.
  function fallbackAssign(fa: string, fb: string): Assign {
    return autoAssign(
      confirmed.map(p => ({
        id: p.id,
        position: p.users?.general_position ?? 'midfielder',
        attack: attack?.[p.id] ?? 0,
      })),
      rowsForTeam(fa, sizeA),
      rowsForTeam(fb, sizeB),
    )
  }

  // Ubicación guardada, solo si es consistente: todos los confirmados tienen
  // lugar, sin colisiones (dos en el mismo slot) y con una formación que encaja
  // en el tamaño actual.
  function savedAssign(): Assign | null {
    const placed = confirmed.filter(p => p.team && p.slot_index != null)
    if (placed.length !== confirmed.length || confirmed.length === 0) return null
    if (startFormA !== initialFormationA || startFormB !== initialFormationB) return null
    const seen = new Set<string>()
    for (const p of placed) {
      const k = `${p.team}:${p.slot_index}`
      if (seen.has(k)) return null
      seen.add(k)
    }
    const saved: Assign = {}
    for (const p of placed) saved[p.id] = { team: p.team!, slot: p.slot_index! }
    return saved
  }

  const [assign, setAssign] = useState<Assign>(() => {
    // Confirmados: manda lo guardado. Sin confirmar: manda la previa (igual para
    // todos los que miran, porque es determinista).
    if (locked) return savedAssign() ?? preview ?? fallbackAssign(startFormA, startFormB)
    return preview ?? savedAssign() ?? fallbackAssign(startFormA, startFormB)
  })

  // Mientras no esté confirmado, la cancha sigue a la previa: si entra o sale un
  // jugador, los equipos se reacomodan solos. Se deja de seguir apenas un admin
  // mueve algo a mano, para no pisarle los cambios.
  const touched = useRef(false)
  useEffect(() => {
    if (locked || !preview || touched.current) return
    setAssign(preview)
  }, [preview, locked])
  const [formA, setFormA] = useState(startFormA)
  const [formB, setFormB] = useState(startFormB)
  const [nameA, setNameA] = useState(customTeamName('A', { team_a_name: initialTeamAName, team_b_name: initialTeamBName }) ?? '')
  const [nameB, setNameB] = useState(customTeamName('B', { team_a_name: initialTeamAName, team_b_name: initialTeamBName }) ?? '')
  const [saving, setSaving] = useState(false)
  // Los equipos confirmados abren bloqueados; hay que apretar "Editar equipos".
  // La previa (sin confirmar) es editable directo por un admin.
  const [editing, setEditing] = useState(false)
  const interactive = canEdit && (!locked || editing)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 8 } }),
  )

  // En pantallas medianas o más grandes, la cancha pasa a horizontal (mejor aprovechamiento del espacio).
  const [horizontal, setHorizontal] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches,
  )
  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(min-width: 768px)')
    const update = () => setHorizontal(mq.matches)
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  const occupant = (team: 'A' | 'B', slot: number) =>
    confirmed.find(p => assign[p.id]?.team === team && assign[p.id]?.slot === slot)

  function handleDragEnd(e: DragEndEvent) {
    const activeId = String(e.active.id)
    const overId = e.over ? String(e.over.id) : null
    if (!overId) return
    const [team, slotStr] = overId.split(':')
    const target = { team: team as 'A' | 'B', slot: Number(slotStr) }
    const current = assign[activeId]
    if (current && current.team === target.team && current.slot === target.slot) return

    const displaced = confirmed.find(
      p => p.id !== activeId && assign[p.id]?.team === target.team && assign[p.id]?.slot === target.slot,
    )
    touched.current = true
    setAssign(prev => {
      const next = { ...prev, [activeId]: target }
      if (displaced && current) next[displaced.id] = current
      else if (displaced && !current) delete next[displaced.id]
      return next
    })
  }

  function relayout(team: 'A' | 'B', formation: string, prev: Assign): Assign {
    const size = team === 'A' ? sizeA : sizeB
    const slots = slotPositions(rowsForTeam(formation, size), team)
    const members = confirmed
      .filter(p => prev[p.id]?.team === team)
      .sort((a, b) => (prev[a.id].slot - prev[b.id].slot))
    const next = { ...prev }
    members.forEach((p, i) => {
      next[p.id] = { team, slot: slots[i]?.index ?? i }
    })
    return next
  }

  function changeFormation(team: 'A' | 'B', value: string) {
    if (team === 'A') setFormA(value)
    else setFormB(value)
    touched.current = true
    setAssign(prev => relayout(team, value, prev))
  }

  // Con previa balanceada vuelve al reparto óptimo (es determinista, siempre da
  // lo mismo). Sin previa, mezcla al azar como antes.
  function reshuffle() {
    touched.current = false
    setAssign(preview ?? fallbackAssign(formA, formB))
  }

  async function handleSave() {
    setSaving(true)
    await Promise.all(confirmed.map(p => {
      const a = assign[p.id]
      return supabase.from('match_participants')
        .update({ team: a?.team ?? null, slot_index: a?.slot ?? null })
        .eq('id', p.id)
    }))
    const { data: sessionData } = await supabase.auth.getSession()
    await supabase.from('matches').update({
      formation_a: formA,
      formation_b: formB,
      // Sin nombre propio se guarda null: el que vale es el de la pechera.
      team_a_name: nameA.trim() || null,
      team_b_name: nameB.trim() || null,
      teams_confirmed_at: new Date().toISOString(),
      teams_confirmed_by: sessionData.session?.user.id ?? null,
    }).eq('id', matchId)
    // Antes de salir de la edición: la cancha cerrada dibuja lo guardado.
    await onSaved()
    setSaving(false)
    setEditing(false)
    touched.current = false
  }

  // Jugadores confirmados que quedaron sin lugar tras confirmar los equipos
  // (típico: alguien se sumó después). No se re-equilibra solo para no pisarle
  // la decisión al admin.
  const unplaced = locked && !editing ? confirmed.filter(p => !p.team) : []

  // Con los equipos definidos se ve la misma cancha que en el vivo, y sale de lo
  // guardado: `assign` cae en un reparto nuevo cuando falta alguien (un ausente,
  // uno que se sumó después) y mostraría equipos que no jugaron.
  const showPitch = locked && !interactive && confirmed.some(p => p.team)
  const shownAssign: Assign = showPitch
    ? Object.fromEntries(confirmed.filter(p => p.team).map(p => [p.id, { team: p.team!, slot: p.slot_index ?? 0 }]))
    : assign
  const labelA = nameA.trim() || bibs.a.team
  const labelB = nameB.trim() || bibs.b.team

  const slotsA = slotPositions(rowsForTeam(formA, sizeA), 'A')
  const slotsB = slotPositions(rowsForTeam(formB, sizeB), 'B')
  const typeLabel = sizeA === sizeB && FOOTBALL_TYPE_LABEL[sizeA]
    ? FOOTBALL_TYPE_LABEL[sizeA]
    : `Equipos ${sizeA} vs ${sizeB}`

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-fg-muted text-xs font-medium">{typeLabel}</p>
        {!locked && preview && (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
            Previa · se reacomoda al confirmar
          </span>
        )}
      </div>

      {locked && unplaced.length > 0 && (
        <div className="rounded-lg border border-attention/30 bg-attention/10 p-2.5 text-attention text-xs">
          Cambió el plantel: {unplaced.length} jugador{unplaced.length > 1 ? 'es' : ''} sin ubicar.
          {canEdit ? ' Editá los equipos para reacomodarlos.' : ' Un admin tiene que reacomodar los equipos.'}
        </div>
      )}

      {interactive && (
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1.5">
            <input
              value={nameA}
              onChange={e => setNameA(e.target.value)}
              placeholder={bibs.a.team}
              className="w-full bg-surface-2 border border-border rounded-lg px-2 py-1.5 text-fg text-sm font-semibold focus:outline-none focus:border-accent"
            />
            <select
              value={formA}
              onChange={e => changeFormation('A', e.target.value)}
              className="w-full bg-surface-2 border border-border rounded-lg px-2 py-1.5 text-fg text-sm focus:outline-none focus:border-blue-500"
            >
              {formationOptions(sizeA).map(f => <option key={f} value={f} className="bg-surface">{f}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <input
              value={nameB}
              onChange={e => setNameB(e.target.value)}
              placeholder={bibs.b.team}
              className="w-full bg-surface-2 border border-border rounded-lg px-2 py-1.5 text-fg text-sm font-semibold focus:outline-none focus:border-accent"
            />
            <select
              value={formB}
              onChange={e => changeFormation('B', e.target.value)}
              className="w-full bg-surface-2 border border-border rounded-lg px-2 py-1.5 text-fg text-sm focus:outline-none focus:border-orange-500"
            >
              {formationOptions(sizeB).map(f => <option key={f} value={f} className="bg-surface">{f}</option>)}
            </select>
          </div>
        </div>
      )}

      {interactive && (
        <button
          onClick={reshuffle}
          className="w-full border border-border rounded-lg py-2 text-sm text-fg hover:border-accent hover:text-accent transition-colors"
        >
          {preview ? '⚖️ Re-equilibrar' : '🔀 Mezclar'}
        </button>
      )}

      {/* Pitch — vertical en mobile, horizontal en pantallas md+ para no requerir scroll */}
      {showPitch ? (
        <LivePitch
          participants={confirmed}
          formationA={formA}
          formationB={formB}
          teamAName={labelA}
          teamBName={labelB}
          bibs={bibs}
          goalsByParticipant={goalsByParticipant ?? {}}
          canScore={false}
          onScore={() => {}}
        />
      ) : (
      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <div className={`relative w-full rounded-xl overflow-hidden bg-gradient-to-b from-emerald-800 to-emerald-900 border border-emerald-700/50 ${horizontal ? 'aspect-[16/9] max-w-3xl mx-auto' : 'aspect-[3/4]'}`}>
          {/* Field markings (cambian según orientación) */}
          <div className="absolute inset-0 pointer-events-none">
            {horizontal ? (
              <>
                <div className="absolute top-0 bottom-0 left-1/2 w-px bg-surface-2" />
                <div className="absolute left-1/2 top-1/2 w-20 h-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-border" />
                <div className="absolute top-1/2 left-0 h-28 w-12 -translate-y-1/2 border-y border-r border-border" />
                <div className="absolute top-1/2 right-0 h-28 w-12 -translate-y-1/2 border-y border-l border-border" />
              </>
            ) : (
              <>
                <div className="absolute left-0 right-0 top-1/2 h-px bg-surface-2" />
                <div className="absolute left-1/2 top-1/2 w-20 h-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-border" />
                <div className="absolute left-1/2 top-0 w-28 h-12 -translate-x-1/2 border-x border-b border-border" />
                <div className="absolute left-1/2 bottom-0 w-28 h-12 -translate-x-1/2 border-x border-t border-border" />
              </>
            )}
          </div>

          {horizontal ? (
            <>
              <span className="absolute top-1.5 left-2 flex items-center gap-1 text-white text-[10px] font-semibold"><Bib bib={bibs.a} size="xs" />{labelA}</span>
              <span className="absolute top-1.5 right-2 flex items-center gap-1 text-white text-[10px] font-semibold"><Bib bib={bibs.b} size="xs" />{labelB}</span>
            </>
          ) : (
            <>
              <span className="absolute top-1.5 left-2 flex items-center gap-1 text-white text-[10px] font-semibold"><Bib bib={bibs.a} size="xs" />{labelA}</span>
              <span className="absolute bottom-1.5 left-2 flex items-center gap-1 text-white text-[10px] font-semibold"><Bib bib={bibs.b} size="xs" />{labelB}</span>
            </>
          )}

          {slotsA.map(s => {
            const p = occupant('A', s.index)
            const x = horizontal ? s.y : s.x
            const y = horizontal ? s.x : s.y
            return (
              <SlotCell key={`A:${s.index}`} id={`A:${s.index}`} x={x} y={y}>
                {p ? <PlayerChip p={p} editable={interactive} /> : null}
              </SlotCell>
            )
          })}
          {slotsB.map(s => {
            const p = occupant('B', s.index)
            const x = horizontal ? s.y : s.x
            const y = horizontal ? s.x : s.y
            return (
              <SlotCell key={`B:${s.index}`} id={`B:${s.index}`} x={x} y={y}>
                {p ? <PlayerChip p={p} editable={interactive} /> : null}
              </SlotCell>
            )
          })}
        </div>
      </DndContext>
      )}

      {renderBalance?.(shownAssign)}

      {canEdit && (
        interactive ? (
          <button
            onClick={handleSave}
            disabled={saving}
            className="w-full bg-accent hover:bg-accent-hover disabled:opacity-50 text-on-accent font-semibold rounded-lg py-2.5 text-sm transition-colors"
          >
            {saving ? 'Guardando...' : locked ? 'Guardar cambios' : 'Confirmar equipos'}
          </button>
        ) : (
          <button
            onClick={() => setEditing(true)}
            className="w-full border border-border rounded-lg py-2.5 text-sm text-fg hover:border-accent hover:text-accent transition-colors"
          >
            Editar equipos
          </button>
        )
      )}
    </div>
  )
}
