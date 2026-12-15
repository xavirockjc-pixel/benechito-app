// Resumen de un turno de la Caja del local: lo vendido por medio de pago, el efectivo
// que debería haber, lo contado al cerrar, lo que se sacó y lo que quedó en el cajón.
// Sirve para la pantalla de cierre, el resumen después de cerrar y el POS.

import { pagoDelTurno } from "./caja-turno";
import { medioPagoLabel } from "./ventas";
import { difTexto } from "./caja-vecina";

const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");
const n = (v: unknown) => Number(v ?? 0);

type Sesion = {
  fondoInicial: unknown;
  fechaApertura: Date | string;
  fechaCierre?: Date | string | null;
  efectivoContado?: unknown;
  efectivoApartado?: unknown;
  efectivoQueda?: unknown;
};
type VentaConPagos = { total: unknown; pagos: { medio: string; monto: unknown; fecha: Date | string }[] };
type Mov = { tipo: string; monto: unknown };

export function resumenCajaLocal(sesion: Sesion, ventas: VentaConPagos[], movimientos: Mov[]) {
  const porMedio: Record<string, number> = {};
  for (const v of ventas) for (const p of v.pagos) {
    if (!pagoDelTurno(p, sesion)) continue; // fiados pagados otro día no son de este cajón
    porMedio[p.medio] = (porMedio[p.medio] ?? 0) + n(p.monto);
  }
  const efectivoVentas = porMedio.efectivo ?? 0;
  const debito = porMedio.debito ?? 0;
  const transferencia = porMedio.transferencia ?? 0;
  const otros = Object.entries(porMedio).filter(([m]) => !["efectivo", "debito", "transferencia"].includes(m));
  const fondo = n(sesion.fondoInicial);
  const ingresos = movimientos.filter((m) => m.tipo === "ingreso").reduce((s, m) => s + n(m.monto), 0);
  const egresos = movimientos.filter((m) => m.tipo === "egreso").reduce((s, m) => s + n(m.monto), 0);
  const esperado = fondo + efectivoVentas + ingresos - egresos;
  const totalVentas = ventas.reduce((s, v) => s + n(v.total), 0);
  const contado = sesion.efectivoContado == null ? null : n(sesion.efectivoContado);
  const apartado = n(sesion.efectivoApartado);
  const queda = sesion.efectivoQueda == null ? contado : n(sesion.efectivoQueda);
  // Lo que se sacó al cerrar: lo contado en el cajón menos lo que se dejó, más lo apartado.
  const sacado = contado == null || queda == null ? null : contado - queda + apartado;
  return {
    porMedio, efectivoVentas, debito, transferencia, otros, fondo, ingresos, egresos, esperado,
    totalVentas, nVentas: ventas.length, contado, apartado, queda, sacado,
  };
}

/** Mensaje de cierre de la Caja del local (WhatsApp), con lo que se guardó al cerrar. */
export function mensajeCierreLocal(r: ReturnType<typeof resumenCajaLocal>, fechaTxt: string) {
  const lineas: (string | null)[] = [
    `🧾 *Cierre de caja del local* — ${fechaTxt}`,
    "",
    `Ventas: ${CLP(r.totalVentas)} (${r.nVentas})`,
    `· Efectivo: ${CLP(r.efectivoVentas)}`,
    `· Débito: ${CLP(r.debito)}`,
    `· Transferencia: ${CLP(r.transferencia)}`,
    ...r.otros.map(([m, v]) => `· ${medioPagoLabel[m] ?? m}: ${CLP(v)}`),
    "",
    `Partió con: ${CLP(r.fondo)}`,
    r.ingresos ? `➕ Entradas de dinero: ${CLP(r.ingresos)}` : null,
    r.egresos ? `➖ Salidas de dinero: ${CLP(r.egresos)}` : null,
    `💵 Efectivo esperado: ${CLP(r.esperado)}`,
    r.contado != null ? `💵 Efectivo contado: ${CLP(r.contado)}${r.apartado ? ` + apartado ${CLP(r.apartado)}` : ""} (${difTexto(r.contado + r.apartado, r.esperado)})` : null,
    `💳 Débito para comparar con la máquina: ${CLP(r.debito)}`,
    r.sacado != null ? `💰 Se sacó: ${CLP(r.sacado)}` : null,
    r.queda != null ? `🔐 Quedó en caja para mañana: ${CLP(r.queda)}` : null,
  ];
  return lineas.filter((l): l is string => l !== null).join("\n").trim();
}
