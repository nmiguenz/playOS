// Clases compartidas de formulario. Estaban copiadas y pegadas en nueve
// archivos, con variaciones que ya habían empezado a divergir.

export const inputClass =
  'w-full bg-surface-2 border border-border rounded-card px-4 py-3 text-sm text-fg placeholder:text-fg-muted focus:outline-none focus:border-accent transition-colors'

/** Igual, pero compacto: para inputs dentro de una card o una hoja. */
export const inputClassSm =
  'w-full bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm text-fg placeholder:text-fg-muted focus:outline-none focus:border-accent transition-colors'

export const labelClass = 'block text-2xs uppercase tracking-wider font-semibold text-fg-muted mb-1.5'

export const errorClass = 'text-xs text-live mt-1.5'
