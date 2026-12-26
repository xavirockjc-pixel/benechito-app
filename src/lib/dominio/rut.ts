// RUT chileno: se escribe como sea (con o sin puntos y guion) y aquí se revisa y se ordena.

/** Solo números y la K: "76.123.456-0" → "761234560". */
export const limpiarRut = (v?: string | null) => (v ?? "").toUpperCase().replace(/[^0-9K]/g, "");

/** "76.123.456-0" si el dígito final calza; null si no. */
export function rutValido(v?: string | null): string | null {
  const m = limpiarRut(v).match(/^0*(\d{6,8})([\dK])$/);
  if (!m) return null;
  let suma = 0, f = 2;
  for (const c of [...m[1]].reverse()) { suma += Number(c) * f; f = f === 7 ? 2 : f + 1; }
  const dv = 11 - (suma % 11), esperado = dv === 11 ? "0" : dv === 10 ? "K" : String(dv);
  return esperado === m[2] ? `${m[1].replace(/\B(?=(\d{3})+$)/g, ".")}-${m[2]}` : null;
}

export const mismoRut = (a?: string | null, b?: string | null) => limpiarRut(a).replace(/^0+/, "") === limpiarRut(b).replace(/^0+/, "") && limpiarRut(a) !== "";
