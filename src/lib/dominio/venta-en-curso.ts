/**
 * La venta que se está armando en la Caja. Mientras no se toca cómo paga no está guardada, así que se
 * anota en el mismo teléfono: si se apaga la pantalla, se cae internet o la app se actualiza, vuelve.
 */

/** Por qué no se guardó una venta. El servidor manda la clave y la pantalla muestra el texto. */
export const FALLOS_VENTA = {
  confirmar: "No se guardó: toca cómo paga.",
  cerrada: "No se guardó: la caja está cerrada. Ábrela y toca de nuevo cómo paga.",
  incompleta: "No se guardó: la venta llegó incompleta. Toca de nuevo cómo paga.",
  vacia: "No se guardó: la venta está vacía.",
  conexion: "No se guardó: no hay conexión. Espera un poco y toca de nuevo cómo paga.",
} as const;
export type FalloVenta = keyof typeof FALLOS_VENTA;
export const textoFallo = (f?: string | null): string => (f && Object.hasOwn(FALLOS_VENTA, f) ? FALLOS_VENTA[f as FalloVenta] : "");

/** Cada venta lleva su clave desde el teléfono: si llega dos veces, se anota una. */
export const CLAVE_VENTA = /^v[a-z0-9]{12,40}$/;
export const nuevaClave = () => `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12).padEnd(10, "0")}`;

const GUARDADA = "ventaEnCurso", DURA = 12 * 60 * 60 * 1000;
export type VentaEnCurso<T> = { cart: T; descuento: string; clave: string; en: number };

/** La anota en este teléfono, o la borra si ya no queda nada. */
export function anotarEnCurso<T extends object>(v: Omit<VentaEnCurso<T>, "en">) {
  try {
    if (Object.keys(v.cart).length === 0) localStorage.removeItem(GUARDADA);
    else localStorage.setItem(GUARDADA, JSON.stringify({ ...v, en: Date.now() }));
  } catch { /* sin memoria en el teléfono: sigue como siempre */ }
}
/** La que quedó sin guardar. Pasadas 12 horas ya no vuelve: es de otro día. */
export function leerEnCurso<T extends object>(): VentaEnCurso<T> | null {
  try {
    const v = JSON.parse(localStorage.getItem(GUARDADA) ?? "null") as VentaEnCurso<T> | null;
    return v && v.cart && Date.now() - v.en < DURA ? v : null;
  } catch { return null; }
}
