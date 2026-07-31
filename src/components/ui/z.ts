// Una sola escala de z-index para toda la app, en vez de los z-[60]/z-[70]
// sueltos que ya habían divergido entre componentes.
export const Z = {
  header: 40,
  nav: 50,
  // La barra de acción de los formularios va sobre la navegación: las dos son
  // `fixed` abajo, y sin declararlo la nav la tapaba.
  submitBar: 60,
  sheet: 70,
  lightbox: 80,
} as const
