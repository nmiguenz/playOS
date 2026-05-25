import { useNavigate } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'

interface Props {
  title: string
  showBack?: boolean
  rightAction?: React.ReactNode
}

export function PageHeader({ title, showBack = true, rightAction }: Props) {
  const navigate = useNavigate()

  return (
    <header className="sticky top-0 z-40 flex items-center gap-2 px-4 py-3 bg-gray-950/80 backdrop-blur-xl border-b border-white/5">
      {showBack && (
        <button
          onClick={() => navigate(-1)}
          className="flex items-center justify-center w-8 h-8 rounded-full text-gray-400 hover:text-white hover:bg-white/8 transition-all"
        >
          <ChevronLeft size={20} />
        </button>
      )}
      <h1 className="text-white font-semibold text-base tracking-tight flex-1">{title}</h1>
      {rightAction}
    </header>
  )
}
