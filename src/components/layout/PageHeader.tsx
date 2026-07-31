import { AppBar } from '@/components/layout/AppBar'

interface Props {
  title: string
  showBack?: boolean
  rightAction?: React.ReactNode
}

/**
 * Envoltorio sobre `AppBar` para las pantallas de detalle.
 *
 * Existe para no tener que tocar los 27 usos repartidos por la app: la barra de
 * verdad es una sola, `AppBar`.
 */
export function PageHeader({ title, showBack = true, rightAction }: Props) {
  return <AppBar title={title} showBack={showBack} rightAction={rightAction} />
}
