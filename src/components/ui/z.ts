// Una sola escala de z-index para toda la app, en vez de los z-[60]/z-[70]
// sueltos que ya habían divergido entre componentes.
export const Z = {
  nav: 50,
  header: 40,
  sheet: 70,
  lightbox: 80,
} as const
