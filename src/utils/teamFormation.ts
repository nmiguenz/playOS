export function assignRandomTeams(userIds: string[]): { A: string[]; B: string[] } {
  const shuffled = [...userIds].sort(() => Math.random() - 0.5)
  const mid = Math.ceil(shuffled.length / 2)
  return {
    A: shuffled.slice(0, mid),
    B: shuffled.slice(mid),
  }
}
