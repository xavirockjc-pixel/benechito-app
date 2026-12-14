// Reglas de "turno" de las cajas del local (Caja Local y Caja Vecina).
// Cada caja muestra SOLO lo de su propio turno: lo que pasó entre que se abrió y
// se cerró. Así, al cerrar, los montos no vuelven a aparecer ni se mezclan con
// pagos o movimientos de otros días u otras apps.

type ConFecha = { fecha: Date | string };
type SesionFechas = { fechaApertura: Date | string; fechaCierre?: Date | string | null };

/**
 * ¿Este pago entró a la caja durante el turno? Un fiado del local pagado días
 * después (por el vendedor o la central) NO es plata de ese cajón ni de ese día.
 */
export function pagoDelTurno(p: ConFecha, s: SesionFechas): boolean {
  const t = new Date(p.fecha).getTime();
  // 1 minuto de margen por relojes: el pago se crea junto con la venta.
  if (t < new Date(s.fechaApertura).getTime() - 60_000) return false;
  if (s.fechaCierre && t > new Date(s.fechaCierre).getTime() + 60_000) return false;
  return true;
}

type MovCV = { tipo: string; fecha: Date | string };

/**
 * Turno de Caja Vecina: los movimientos desde la ÚLTIMA apertura (los movimientos
 * deben venir ordenados del más nuevo al más antiguo). Si después de esa apertura
 * hay un cierre, el turno está cerrado y no se registra nada más en él.
 */
export function turnoCajaVecina<T extends MovCV>(movsDesc: T[]) {
  const idxApertura = movsDesc.findIndex((m) => m.tipo === "apertura");
  if (idxApertura < 0) return { apertura: null as T | null, movs: [] as T[], cerrada: false, cierre: null as T | null };
  const movs = movsDesc.slice(0, idxApertura + 1); // desde la apertura hasta ahora
  const cierre = movs.find((m) => m.tipo === "cierre") ?? null;
  return { apertura: movsDesc[idxApertura], movs, cerrada: Boolean(cierre), cierre };
}
