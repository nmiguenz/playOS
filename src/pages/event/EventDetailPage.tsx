import { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Settings, Star, ChevronDown, ChevronUp } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuthStore } from "@/store/authStore";
import { PageHeader } from "@/components/layout/PageHeader";
import { PointsInfoButton } from "@/components/points/PointsInfoModal";
import { Spinner } from "@/components/ui/Spinner";
import {
  formatMatchDate,
  formatTime,
  calcNextEventDate,
} from "@/utils/formatters";
import type { Database } from "@/types/database.types";
import type { EventMember } from "@/types/app.types";

type Event = Database["public"]["Tables"]["events"]["Row"];
type Match = Database["public"]["Tables"]["matches"]["Row"];

const FREQUENCY_LABEL: Record<string, string> = {
  weekly: "Semanal",
  biweekly: "Quincenal",
};

const DAYS = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];

const STATUS_LABEL: Record<string, string> = {
  created: "Abierto",
  full: "Completo",
  in_progress: "En juego",
  finished: "Finalizado",
  cancelled: "Cancelado",
};

const STATUS_COLOR: Record<string, string> = {
  created: "text-emerald-400",
  full: "text-yellow-400",
  in_progress: "text-blue-400",
  finished: "text-gray-400",
  cancelled: "text-red-400",
};

function MemberAvatar({
  user,
}: {
  user: {
    first_name: string;
    last_name: string;
    profile_photo_url: string | null;
  };
}) {
  if (user.profile_photo_url) {
    return (
      <img
        src={user.profile_photo_url}
        alt=""
        referrerPolicy="no-referrer"
        className="w-9 h-9 rounded-full object-cover shrink-0"
      />
    );
  }
  return (
    <div className="w-9 h-9 rounded-full bg-gray-700 flex items-center justify-center text-white font-bold text-sm shrink-0">
      {user.first_name[0]}
      {user.last_name[0]}
    </div>
  );
}

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { session, userProfile, setUserProfile } = useAuthStore();
  const [savingFav, setSavingFav] = useState(false);

  const [event, setEvent] = useState<Event | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [members, setMembers] = useState<EventMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [standingsData, setStandingsData] = useState<{
    participationMap: Record<string, { played: number; invited: number }>;
    ratingMap: Record<string, { sum: number; count: number }>;
    resultsMap: Record<string, { g: number; e: number; p: number }>;
  } | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [removingMember, setRemovingMember] = useState<string | null>(null);

  const [showMembers, setShowMembers] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<EventMember["users"][]>(
    [],
  );
  const [searching, setSearching] = useState(false);
  const [inviting, setInviting] = useState<string | null>(null);
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const myMembership = members.find((m) => m.user_id === session?.user.id);
  const isAdmin = myMembership?.role === "admin";
  const isOriginalOrganizer = event?.main_organizer_id === session?.user.id;

  const upcomingMatch = matches.find((m) =>
    ["created", "full", "in_progress"].includes(m.status),
  );
  const lastFinishedMatch = matches.find((m) => m.status === "finished");

  useEffect(() => {
    if (!id) return;
    load();

    const sub = supabase
      .channel(`event_members:${id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "event_members",
          filter: `event_id=eq.${id}`,
        },
        () => {
          loadMembers();
        },
      )
      .subscribe();

    return () => {
      sub.unsubscribe();
    };
  }, [id]);

  async function load() {
    setLoading(true);
    setError(null);

    const [{ data: eventData, error: eventError }, { data: matchData }] =
      await Promise.all([
        supabase.from("events").select("*").eq("id", id!).single(),
        supabase
          .from("matches")
          .select("*")
          .eq("event_id", id!)
          .order("match_date", { ascending: false })
          .limit(50),
      ]);

    if (eventError) {
      setError("Evento no encontrado.");
    } else {
      setEvent(eventData);
      const allMatches = matchData ?? [];
      setMatches(allMatches);

      const finishedIds = allMatches
        .filter((m) => m.status === "finished")
        .map((m) => m.id);
      if (finishedIds.length > 0) {
        const [{ data: partData }, { data: ratingData }] = await Promise.all([
          supabase
            .from("match_participants")
            .select("user_id, attendance_status, team, matches(winning_team)")
            .in("match_id", finishedIds)
            .in("attendance_status", ["confirmed", "absent"]),
          supabase
            .from("player_ratings")
            .select("rated_user_id, rating")
            .in("match_id", finishedIds),
        ]);
        const participationMap: Record<
          string,
          { played: number; invited: number }
        > = {};
        const resultsMap: Record<string, { g: number; e: number; p: number }> =
          {};
        type PartRow = {
          user_id: string | null;
          attendance_status: string;
          team: "A" | "B" | null;
          matches: { winning_team: "A" | "B" | "draw" | null } | null;
        };
        for (const row of (partData ?? []) as unknown as PartRow[]) {
          if (!row.user_id) continue;
          if (!participationMap[row.user_id])
            participationMap[row.user_id] = { played: 0, invited: 0 };
          participationMap[row.user_id].invited++;
          if (row.attendance_status === "confirmed") {
            participationMap[row.user_id].played++;
            const wt = row.matches?.winning_team;
            if (wt && row.team) {
              if (!resultsMap[row.user_id])
                resultsMap[row.user_id] = { g: 0, e: 0, p: 0 };
              if (wt === "draw") resultsMap[row.user_id].e++;
              else if (wt === row.team) resultsMap[row.user_id].g++;
              else resultsMap[row.user_id].p++;
            }
          }
        }
        const ratingMap: Record<string, { sum: number; count: number }> = {};
        for (const r of ratingData ?? []) {
          if (!ratingMap[r.rated_user_id])
            ratingMap[r.rated_user_id] = { sum: 0, count: 0 };
          ratingMap[r.rated_user_id].sum += r.rating;
          ratingMap[r.rated_user_id].count++;
        }
        setStandingsData({ participationMap, ratingMap, resultsMap });
      }
    }

    await loadMembers();
    setLoading(false);
  }

  async function loadMembers() {
    const { data } = await supabase
      .from("event_members")
      .select("*, users(*)")
      .eq("event_id", id!)
      .in("status", ["active", "invited"])
      .order("points", { ascending: false });
    setMembers((data as unknown as EventMember[]) ?? []);
  }

  async function handleToggleFavorite() {
    if (!event || !session || savingFav) return;
    setSavingFav(true);
    const next = userProfile?.favorite_event_id === event.id ? null : event.id;
    await supabase
      .from("users")
      .update({ favorite_event_id: next })
      .eq("id", session.user.id);
    if (userProfile)
      setUserProfile({ ...userProfile, favorite_event_id: next });
    setSavingFav(false);
  }

  function handleCreateMatch() {
    if (!event) return;
    const params = new URLSearchParams({ event_id: event.id });

    if (event.day_of_week != null) {
      // Next occurrence from today — not anchored to a past/test match's date
      params.set("match_date", calcNextEventDate(event.day_of_week));
    }
    if (event.start_time) {
      params.set("start_time", event.start_time.slice(0, 5));
    }
    if (lastFinishedMatch?.location_name)
      params.set("location_name", lastFinishedMatch.location_name);
    if (lastFinishedMatch?.location_address)
      params.set("location_address", lastFinishedMatch.location_address);
    if (lastFinishedMatch?.location_lat != null)
      params.set("location_lat", String(lastFinishedMatch.location_lat));
    if (lastFinishedMatch?.location_lng != null)
      params.set("location_lng", String(lastFinishedMatch.location_lng));
    if (lastFinishedMatch?.place_id)
      params.set("place_id", lastFinishedMatch.place_id);

    navigate(`/matches/new?${params.toString()}`);
  }

  function handleSearchChange(value: string) {
    setSearchQuery(value);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    if (!value.trim()) {
      setSearchResults([]);
      return;
    }

    searchTimeout.current = setTimeout(async () => {
      setSearching(true);
      const q = value.trim();
      const alreadyIn = members.map((m) => m.user_id);
      const { data } = await supabase
        .from("users")
        .select("*")
        .or(
          `username.ilike.%${q}%,first_name.ilike.%${q}%,last_name.ilike.%${q}%`,
        )
        .neq("id", session?.user.id ?? "")
        .limit(10);
      setSearchResults(
        (data ?? []).filter(
          (u) => !alreadyIn.includes(u.id),
        ) as EventMember["users"][],
      );
      setSearching(false);
    }, 300);
  }

  async function handleInvite(userId: string) {
    setInviting(userId);
    await supabase.from("event_members").insert({
      event_id: id!,
      user_id: userId,
      role: "member",
      status: "invited",
    });
    setSearchQuery("");
    setSearchResults([]);
    await loadMembers();
    setInviting(null);
  }

  async function handlePromote(memberId: string) {
    await supabase
      .from("event_members")
      .update({ role: "admin" })
      .eq("id", memberId);
    await loadMembers();
  }

  async function handleDemote(memberId: string) {
    await supabase
      .from("event_members")
      .update({ role: "member" })
      .eq("id", memberId);
    await loadMembers();
  }

  // Admin del evento: aceptar la invitación pendiente en nombre del usuario
  // (pasa el miembro de "invited" a "active" sin esperar que confirme).
  async function handleIncludeMember(memberId: string) {
    await supabase
      .from("event_members")
      .update({ status: "active" })
      .eq("id", memberId);
    await loadMembers();
  }

  async function handleLeaveEvent() {
    if (!session || !id) return;
    setLeaving(true);

    await supabase
      .from("event_members")
      .update({ status: "left" })
      .eq("event_id", id)
      .eq("user_id", session.user.id);

    const activeMatchIds = matches
      .filter((m) => ["created", "full", "in_progress"].includes(m.status))
      .map((m) => m.id);

    if (activeMatchIds.length > 0) {
      await supabase
        .from("match_participants")
        .update({ attendance_status: "declined" })
        .in("match_id", activeMatchIds)
        .eq("user_id", session.user.id)
        .in("attendance_status", ["confirmed", "invited", "waitlist"]);
    }

    navigate("/", { replace: true });
  }

  async function handleRemoveMember(member: EventMember) {
    if (
      !confirm(
        `¿Eliminar a ${member.users.first_name} ${member.users.last_name} del evento?`,
      )
    )
      return;
    setRemovingMember(member.id);
    await supabase
      .from("event_members")
      .update({ status: "left" })
      .eq("id", member.id);
    await loadMembers();
    setRemovingMember(null);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <Spinner size={32} />
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="min-h-screen bg-gray-950">
        <PageHeader title="Evento" />
        <p className="text-red-400 p-4">
          {error ?? "Error al cargar el evento."}
        </p>
      </div>
    );
  }

  const activeMembers = members.filter((m) => m.status === "active");
  const invitedMembers = members.filter((m) => m.status === "invited");

  // Partidos abiertos / en vivo se muestran arriba en su propia sección.
  // El historial (finalizados o cancelados) va aparte: los 3 más recientes,
  // con botón al historial completo.
  const activeMatches = matches.filter((m) =>
    ["created", "full", "in_progress"].includes(m.status),
  );
  const historyMatches = matches.filter(
    (m) => !["created", "full", "in_progress"].includes(m.status),
  );
  const visibleHistory = historyMatches.slice(0, 3);

  return (
    <div className="min-h-screen bg-gray-950">
      <PageHeader
        title="Detalle del evento"
        rightAction={
          <div className="flex items-center gap-1">
            <button
              onClick={handleToggleFavorite}
              disabled={savingFav}
              className={`transition-colors p-1 ${userProfile?.favorite_event_id === event.id ? "text-yellow-400" : "text-gray-400 hover:text-yellow-400"}`}
              title={
                userProfile?.favorite_event_id === event.id
                  ? "Quitar de favoritos"
                  : "Marcar como favorito"
              }
            >
              <Star
                size={20}
                fill={
                  userProfile?.favorite_event_id === event.id
                    ? "currentColor"
                    : "none"
                }
              />
            </button>
            {isAdmin && (
              <button
                onClick={() => navigate(`/events/${event.id}/edit`)}
                className="text-gray-400 hover:text-white transition-colors p-1"
                title="Configuración del evento"
              >
                <Settings size={20} />
              </button>
            )}
          </div>
        }
      />

      <div className="px-4 py-6 space-y-6">
        {/* Event info */}
        <div className="bg-gray-900 rounded-xl p-4 space-y-3">
          <h2 className="text-white text-lg font-semibold">
            {event.event_name}
          </h2>

          {event.frequency && (
            <div className="flex items-center gap-2 text-gray-300">
              <span className="text-lg">📆</span>
              <span>
                {FREQUENCY_LABEL[event.frequency] ?? event.frequency}
                {event.day_of_week != null && ` · ${DAYS[event.day_of_week]}`}
                {event.start_time && ` · ${formatTime(event.start_time)}`}
              </span>
            </div>
          )}

          {event.location_name && (
            <div className="flex items-center gap-2 text-gray-300">
              <span className="text-lg">📍</span>
              <span>{event.location_name}</span>
            </div>
          )}
        </div>

        {/* Admin create match CTA */}
        {isAdmin && !upcomingMatch && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 flex items-center justify-between gap-3">
            <p className="text-emerald-300 text-sm">
              No hay partido programado. ¿Creamos el próximo?
            </p>
            <button
              onClick={handleCreateMatch}
              className="shrink-0 bg-emerald-500 hover:bg-emerald-400 text-white text-sm font-semibold rounded-lg px-4 py-2 transition-colors"
            >
              Crear
            </button>
          </div>
        )}

        {isAdmin && upcomingMatch && (
          <button
            onClick={handleCreateMatch}
            className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-lg py-3 transition-colors"
          >
            + Crear partido
          </button>
        )}

        {/* Partido abierto o en vivo */}
        {activeMatches.length > 0 && (
          <div className="space-y-2">
            {activeMatches.map((m) => {
              const live = m.status === "in_progress";
              return (
                <button
                  key={m.id}
                  onClick={() => navigate(`/matches/${m.id}`)}
                  className={`w-full rounded-xl px-4 py-3 flex items-center justify-between text-left border ${live ? "bg-blue-500/10 border-blue-500/30" : "bg-emerald-500/10 border-emerald-500/30"}`}
                >
                  <div>
                    <p className="text-white font-medium capitalize">
                      {formatMatchDate(m.match_date)}
                    </p>
                    <p className="text-gray-400 text-sm">
                      {formatTime(m.start_time)} · {m.location_name}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold px-2 py-1 rounded-full ${live ? "bg-blue-500/20 text-blue-400 animate-pulse" : "text-emerald-400"}`}
                  >
                    {STATUS_LABEL[m.status]}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Standings table */}
        {standingsData && activeMembers.length > 0 && (
          <div>
            <div className="flex items-center gap-1.5 mb-3">
              <h3 className="text-white font-semibold">Tabla de posiciones</h3>
              <PointsInfoButton />
            </div>
            <div className="bg-gray-900 rounded-xl overflow-hidden">
              <div className="grid grid-cols-[1fr_auto_auto_auto_auto_auto_auto_auto] gap-x-2 px-3 py-2 border-b border-gray-800">
                <span className="text-gray-500 text-[10px] font-medium">
                  Jugador
                </span>
                <span className="text-gray-500 text-[10px] font-medium text-right w-7">
                  PTS
                </span>
                <span className="text-gray-500 text-[10px] font-medium text-right w-9">
                  %ASI
                </span>
                <span className="text-gray-500 text-[10px] font-medium text-right w-6">
                  PJ
                </span>
                <span className="text-gray-500 text-[10px] font-medium text-right w-5">
                  G
                </span>
                <span className="text-gray-500 text-[10px] font-medium text-right w-5">
                  E
                </span>
                <span className="text-gray-500 text-[10px] font-medium text-right w-5">
                  P
                </span>
                <span className="text-gray-500 text-[10px] font-medium text-right w-7">
                  ★
                </span>
              </div>
              {activeMembers.map((m, idx) => {
                const part = standingsData.participationMap[m.user_id] ?? {
                  played: 0,
                  invited: 0,
                };
                const ri = standingsData.ratingMap[m.user_id];
                const res = standingsData.resultsMap[m.user_id] ?? {
                  g: 0,
                  e: 0,
                  p: 0,
                };
                const commitPct =
                  part.invited > 0
                    ? Math.round((part.played / part.invited) * 100)
                    : null;
                const avgRating = ri ? (ri.sum / ri.count).toFixed(1) : "—";
                return (
                  <div
                    key={m.id}
                    className="grid grid-cols-[1fr_auto_auto_auto_auto_auto_auto_auto] gap-x-2 px-3 py-2.5 border-b border-gray-800/40 last:border-0 items-center"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-gray-600 text-[10px] w-3 shrink-0">
                        {idx + 1}
                      </span>
                      <p className="text-white text-xs font-medium truncate">
                        {m.users.first_name} {m.users.last_name}
                        {m.role === "admin" && (
                          <span className="text-emerald-400"> ·a</span>
                        )}
                      </p>
                    </div>
                    <span className="text-emerald-400 font-bold text-xs text-right w-7">
                      {m.points}
                    </span>
                    <span className="text-gray-300 text-xs text-right w-9">
                      {commitPct !== null ? `${commitPct}%` : "—"}
                    </span>
                    <span className="text-gray-300 text-xs text-right w-6">
                      {part.played}
                    </span>
                    <span className="text-gray-300 text-xs text-right w-5">
                      {res.g}
                    </span>
                    <span className="text-gray-300 text-xs text-right w-5">
                      {res.e}
                    </span>
                    <span className="text-gray-300 text-xs text-right w-5">
                      {res.p}
                    </span>
                    <span className="text-gray-300 text-xs text-right w-7">
                      {avgRating}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Historial de partidos (finalizados o cancelados) */}
        <div>
          <h3 className="text-white font-semibold mb-3">Partidos</h3>
          {visibleHistory.length === 0 ? (
            <p className="text-gray-500 text-sm">
              Todavía no hay partidos finalizados.
            </p>
          ) : (
            <div className="space-y-2">
              {visibleHistory.map((m) => (
                <button
                  key={m.id}
                  onClick={() => navigate(`/matches/${m.id}`)}
                  className="w-full bg-gray-900 rounded-xl px-4 py-3 flex items-center justify-between text-left"
                >
                  <div>
                    <p className="text-white font-medium capitalize">
                      {formatMatchDate(m.match_date)}
                    </p>
                    <p className="text-gray-500 text-sm">
                      {formatTime(m.start_time)} · {m.location_name}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-medium ${STATUS_COLOR[m.status]}`}
                  >
                    {STATUS_LABEL[m.status]}
                  </span>
                </button>
              ))}
            </div>
          )}
          {historyMatches.length > 3 && (
            <button
              onClick={() => navigate(`/events/${event.id}/history`)}
              className="w-full mt-2 text-emerald-400 hover:text-emerald-300 text-sm font-medium py-2 transition-colors"
            >
              Ver historial completo ({historyMatches.length})
            </button>
          )}
        </div>

        {/* Members section */}
        <div>
          <button
            onClick={() => setShowMembers((v) => !v)}
            className="w-full flex items-center justify-between mb-3"
          >
            <h3 className="text-white font-semibold">
              Miembros ({activeMembers.length})
            </h3>
            {showMembers ? (
              <ChevronUp size={18} className="text-gray-400" />
            ) : (
              <ChevronDown size={18} className="text-gray-400" />
            )}
          </button>

          {showMembers && (
            <>
              <div className="space-y-2">
                {activeMembers.map((m) => {
                  const isMe = m.user_id === session?.user.id;
                  const isTargetOriginalOrganizer =
                    m.user_id === event.main_organizer_id;
                  return (
                    <div
                      key={m.id}
                      className="bg-gray-900 rounded-xl px-4 py-3 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <MemberAvatar user={m.users} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-white text-sm font-medium truncate">
                              {m.users.first_name} {m.users.last_name}
                            </span>
                            {m.role === "admin" && (
                              <span className="shrink-0 bg-emerald-500/20 text-emerald-400 text-xs font-medium px-1.5 py-0.5 rounded">
                                Admin
                              </span>
                            )}
                          </div>
                          <p className="text-gray-500 text-xs">
                            @{m.users.username}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 ml-2">
                        {/* Self: leave */}
                        {isMe && !isOriginalOrganizer && (
                          <button
                            onClick={() => setConfirmLeave(true)}
                            className="text-xs text-gray-500 hover:text-red-400 transition-colors ml-1"
                          >
                            Salir
                          </button>
                        )}
                        {/* Admin actions on others */}
                        {isAdmin && !isMe && !isTargetOriginalOrganizer && (
                          <>
                            {m.role === "member" ? (
                              <button
                                onClick={() => handlePromote(m.id)}
                                className="text-xs text-gray-400 hover:text-white transition-colors"
                              >
                                Admin
                              </button>
                            ) : (
                              <button
                                onClick={() => handleDemote(m.id)}
                                className="text-xs text-gray-400 hover:text-white transition-colors whitespace-nowrap"
                              >
                                Quitar admin
                              </button>
                            )}
                            <button
                              onClick={() => handleRemoveMember(m)}
                              disabled={removingMember === m.id}
                              className="text-xs text-red-500/70 hover:text-red-400 disabled:opacity-50 transition-colors"
                            >
                              Eliminar
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}

                {invitedMembers.length > 0 && (
                  <>
                    <p className="text-gray-500 text-xs font-medium mt-4 mb-2">
                      Invitaciones pendientes
                    </p>
                    {invitedMembers.map((m) => (
                      <div
                        key={m.id}
                        className="bg-gray-900/60 rounded-xl px-4 py-3 flex items-center justify-between opacity-70"
                      >
                        <div className="flex items-center gap-3">
                          <MemberAvatar user={m.users} />
                          <div>
                            <span className="text-white text-sm font-medium">
                              {m.users.first_name} {m.users.last_name}
                            </span>
                            <p className="text-gray-500 text-xs">
                              @{m.users.username}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          {isAdmin && (
                            <button
                              onClick={() => handleIncludeMember(m.id)}
                              className="text-xs text-emerald-400 hover:text-emerald-300 transition-colors whitespace-nowrap"
                            >
                              Incluir
                            </button>
                          )}
                          <span className="bg-yellow-500/20 text-yellow-400 text-xs font-medium px-2 py-0.5 rounded">
                            Pendiente
                          </span>
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>

              {/* Confirm leave */}
              {confirmLeave && (
                <div className="mt-4 bg-red-950/40 border border-red-500/30 rounded-xl p-4 space-y-3">
                  <p className="text-red-300 text-sm font-medium">
                    ¿Salir de este evento?
                  </p>
                  <p className="text-gray-400 text-xs">
                    Se te dará de baja del evento y de los partidos activos que
                    tenés confirmados.
                  </p>
                  <div className="flex gap-3">
                    <button
                      onClick={handleLeaveEvent}
                      disabled={leaving}
                      className="flex-1 bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white text-sm font-semibold rounded-lg py-2.5 transition-colors"
                    >
                      {leaving ? "Saliendo..." : "Sí, salir"}
                    </button>
                    <button
                      onClick={() => setConfirmLeave(false)}
                      className="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm font-semibold rounded-lg py-2.5 transition-colors"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

              {/* Invite search — admins only */}
              {isAdmin && (
                <div className="mt-4 space-y-2">
                  <div className="relative">
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => handleSearchChange(e.target.value)}
                      placeholder="Invitar por nombre o usuario..."
                      className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-emerald-500/60"
                    />
                    {searching && (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2">
                        <Spinner size={16} />
                      </div>
                    )}
                  </div>

                  {searchResults.length > 0 && (
                    <div className="bg-gray-800 rounded-xl overflow-hidden border border-gray-700 divide-y divide-gray-700">
                      {searchResults.map((u) => (
                        <div
                          key={u.id}
                          className="flex items-center justify-between px-4 py-2.5"
                        >
                          <div>
                            <p className="text-white text-sm font-medium">
                              {u.first_name} {u.last_name}
                            </p>
                            <p className="text-gray-500 text-xs">
                              @{u.username}
                            </p>
                          </div>
                          <button
                            onClick={() => handleInvite(u.id)}
                            disabled={inviting === u.id}
                            className="text-emerald-400 text-sm font-medium hover:text-emerald-300 disabled:opacity-50"
                          >
                            {inviting === u.id ? "Invitando..." : "Invitar"}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
