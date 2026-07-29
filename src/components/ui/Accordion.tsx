import { useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'

interface ItemProps {
  question: string
  children: ReactNode
}

/** Toggle al estilo Notion: el triángulo gira, el contenido se despliega. */
export function AccordionItem({ question, children }: ItemProps) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border-b border-border last:border-0">
      <button
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        className="w-full flex items-start gap-2 py-3 text-left group"
      >
        <ChevronRight
          size={16}
          className={`mt-0.5 shrink-0 text-fg-muted transition-transform ${open ? 'rotate-90' : ''}`}
        />
        <span className="text-sm text-fg group-hover:text-accent transition-colors">{question}</span>
      </button>
      {open && (
        <div className="pl-6 pb-3 text-xs text-fg-muted leading-relaxed space-y-2">
          {children}
        </div>
      )}
    </div>
  )
}

export function Accordion({ children }: { children: ReactNode }) {
  return <div>{children}</div>
}
