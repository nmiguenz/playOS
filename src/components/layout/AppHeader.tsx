import { AppBar } from '@/components/layout/AppBar'

interface Props {
  /** Evento favorito, para la segunda línea. */
  favorite?: { id: string; name: string } | null
}

/** La barra de la Home: la única pantalla que saluda con "Hola,". */
export function AppHeader({ favorite }: Props) {
  return <AppBar greeting favorite={favorite} />
}
