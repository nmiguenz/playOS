// Promedio de asistencia "ajustado" (suavizado Bayesiano). Prioriza por % de
// cumplimiento pero tira a los de pocos partidos hacia un valor neutro, así un
// 1/1 (100%) no le gana a un 9/10, y un miembro nuevo arranca en el medio.
// score = (jugados + C·P) / (comprometidos + C)
const SMOOTHING = 3 // C: "partidos neutros" asumidos
const PRIOR = 0.5 // P: media neutra

export function adjustedAttendance(played: number, committed: number): number {
  return (played + SMOOTHING * PRIOR) / (committed + SMOOTHING)
}

// Valor para alguien sin historial de asistencia (0.5).
export const NEUTRAL_ATTENDANCE = adjustedAttendance(0, 0)
