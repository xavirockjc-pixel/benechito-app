// Caja Vecina: tipos de movimiento, signo sobre el efectivo, y detección por voz.

export const TIPOS_CV = ["apertura", "deposito", "pago", "comision", "giro", "retiro", "ajuste", "cierre"] as const;
export type TipoCV = (typeof TIPOS_CV)[number];

export const cvLabel: Record<string, string> = {
  apertura: "Apertura (efectivo inicial)",
  deposito: "Depósito (entra efectivo)",
  // "Cobro de cuenta": el cliente paga su cuenta (agua, luz…) y entra efectivo.
  // Palabra distinta del "Pago" de la caja local (donde el local PAGA y sale plata).
  pago: "Cobro de cuenta (agua/luz) — entra",
  comision: "Comisión ganada",
  giro: "Giro (sale efectivo)",
  retiro: "Sacar efectivo (banco u otro)",
  // "Ajuste" suma efectivo a la caja (se mantiene la clave por los registros antiguos).
  ajuste: "Agregar efectivo a la caja",
  cierre: "Cierre del día",
};
export const cvIcono: Record<string, string> = {
  apertura: "🔓", deposito: "📥", pago: "💵", comision: "🎁", giro: "📤", retiro: "🏦", ajuste: "⚙️", cierre: "🔒",
};

/** Signo sobre el EFECTIVO en caja: entra (+), sale (−) o neutro (0). */
export function signoCV(tipo: string): 1 | -1 | 0 {
  if (tipo === "giro" || tipo === "retiro") return -1;
  if (tipo === "cierre") return 0; // el cierre no mueve el efectivo, solo registra
  return 1;
}

/**
 * Signo sobre el CUPO de la máquina (lo que queda para recibir):
 * un depósito/cobro consume cupo (−), un giro lo libera (+). El resto no lo mueve.
 */
export function signoCupo(tipo: string): 1 | -1 | 0 {
  if (tipo === "deposito" || tipo === "pago") return -1; // recibe plata → baja el cupo
  if (tipo === "giro") return 1; // entrega efectivo → libera cupo
  return 0; // comisión, retiro, ajuste, apertura, cierre: no mueven el cupo
}

/** Detecta el tipo de movimiento por lo dictado. */
export function detectaTipoCV(t: string): TipoCV {
  if (/(apertura|abrir|inicio|inicial|arranco|empiezo con)/.test(t)) return "apertura";
  if (/(giro|girar|retiro de cliente|saco para el cliente|entrega efectivo|retira plata)/.test(t)) return "giro";
  if (/(deposito|deposita|deposit)/.test(t)) return "deposito";
  if (/(pago|paga|cuenta|servicio|luz|agua)/.test(t)) return "pago";
  if (/(comision|gane|ganancia)/.test(t)) return "comision";
  if (/(retiro a banco|llevar al banco|saco para depositar|retiro banco|deje en el banco)/.test(t)) return "retiro";
  return "ajuste";
}

/** Extrae el monto ("20 mil", "15000"). */
export function detectaMontoCV(t: string): number | null {
  const m = t.match(/(\d[\d.]*)\s*(mil)?/);
  if (!m) return null;
  let v = parseInt(m[1].replace(/\./g, ""), 10) || 0;
  if (m[2] === "mil" && v < 1000) v *= 1000;
  return v || null;
}

export function normalizaCV(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");
const n = (v: unknown) => Number(v ?? 0);

type MovCVDatos = { tipo: string; monto: unknown; saldoMaquina?: unknown; detalle?: string | null; fecha: Date | string };

/** Efectivo contado que quedó guardado en un cierre (va en el detalle: "Efectivo contado: N"). */
export function efectivoDeCierre(cierre: { detalle?: string | null }): number | null {
  const m = cierre.detalle?.match(/Efectivo contado:\s*(\d+)/);
  return m ? Number(m[1]) : null;
}

/** Efectivo agregado o sacado durante el turno que se anotó al cerrar ("Agregado: N", "Sacado: N"). */
function extraDeCierre(cierre: { detalle?: string | null } | null, campo: "Agregado" | "Sacado"): number {
  const m = cierre?.detalle?.match(new RegExp(campo + ":\\s*(\\d+)"));
  return m ? Number(m[1]) : 0;
}

/** Detalle del cierre que se hace solo: lo registrado, dicho como registrado y no como contado. */
export function detalleSinContar(r: { efectivoEsperado: number; totalEsperado: number }): string {
  // Los giros y depósitos no se anotan: el total es seguro, cuánto hay de cada parte no.
  const total = Math.max(0, Math.round(r.totalEsperado)), efectivo = Math.min(total, Math.max(0, Math.round(r.efectivoEsperado)));
  return `Cerrada sola, sin contar · Registrado: efectivo ${efectivo}, cupo ${total - efectivo} · Total esperado (efectivo + cupo): ${total}`;
}
export const cerradaSinContar = (cierre: { detalle?: string | null } | null | undefined) => Boolean(cierre?.detalle?.startsWith("Cerrada sola, sin contar"));

/** Lo que quedó al cerrar: efectivo contado y cupo leído en la máquina. Sin contar = solo lo registrado. */
export function quedoDeCierre(cierre: MovCVDatos | null) {
  if (!cierre) return null;
  const reg = cerradaSinContar(cierre) ? cierre.detalle?.match(/Registrado: efectivo (\d+), cupo (\d+)/) : null;
  if (reg) return { efectivo: Number(reg[1]) as number | null, cupo: Number(reg[2]) as number | null, fecha: new Date(cierre.fecha), sinContar: true };
  return {
    sinContar: false,
    efectivo: efectivoDeCierre(cierre),
    cupo: cierre.saldoMaquina == null ? null : n(cierre.saldoMaquina),
    fecha: new Date(cierre.fecha),
  };
}

/**
 * Totales de un turno de Caja Vecina. Desde el 21 dic la Caja Vecina solo se abre y
 * se cierra con dos montos: efectivo disponible y cupo de la máquina. El cuadre usa
 * que efectivo + cupo se mantiene igual durante el día (un giro saca efectivo y sube
 * el cupo; un depósito o pago entra efectivo y baja el cupo). Solo cambia si se
 * agregó o sacó efectivo de afuera, que se anota al cerrar.
 *
 * Turnos antiguos pueden tener movimientos (giros, depósitos…): se siguen leyendo,
 * pero ya no hacen falta para cuadrar.
 */
export function resumenTurnoCV(movs: MovCVDatos[], apertura: MovCVDatos | null, cierre: MovCVDatos | null) {
  const suma = (t: string) => movs.filter((m) => m.tipo === t).reduce((s, m) => s + n(m.monto), 0);
  const efectivoInicial = apertura ? n(apertura.monto) : 0;
  const cupoInicial = apertura ? n(apertura.saldoMaquina) : 0;
  const sinContar = cerradaSinContar(cierre);
  const quedo = sinContar ? null : quedoDeCierre(cierre);
  const efectivoContado = quedo?.efectivo ?? null;
  const cupoFinal = quedo?.cupo ?? null;
  // Efectivo de afuera: movimientos antiguos (ajuste, comisión, retiro) + lo anotado al cerrar.
  const agregado = suma("ajuste") + suma("comision") + extraDeCierre(cierre, "Agregado");
  const sacado = suma("retiro") + extraDeCierre(cierre, "Sacado");
  const totalInicial = efectivoInicial + cupoInicial;
  const totalEsperado = totalInicial + agregado - sacado;
  const totalFinal = efectivoContado != null && cupoFinal != null ? efectivoContado + cupoFinal : null;
  // Por movimientos (solo turnos antiguos que los tienen).
  const efectivoPorMovs = movs.reduce((s, m) => s + signoCV(m.tipo) * n(m.monto), 0);
  const cupoPorMovs = cupoInicial + movs.reduce((s, m) => s + signoCupo(m.tipo) * n(m.monto), 0);
  // Con el cierre hecho, lo esperado de cada parte sale del total: así la diferencia es la del total.
  const efectivoEsperado = cupoFinal != null ? totalEsperado - cupoFinal : efectivoPorMovs;
  const cupoEsperado = efectivoContado != null ? totalEsperado - efectivoContado : cupoPorMovs;
  return {
    efectivoInicial, cupoInicial, totalInicial,
    giros: suma("giro"), depositos: suma("deposito"), pagos: suma("pago"), comision: suma("comision"),
    agregado, sacado, totalEsperado, totalFinal,
    efectivoEsperado, cupoEsperado,
    efectivoContado, cupoFinal, sinContar,
    nMovs: movs.filter((m) => m.tipo !== "apertura" && m.tipo !== "cierre").length,
  };
}

/** Texto de diferencia: "✓ Cuadra", "Sobran $X" o "Faltan $X". */
export function difTexto(real: number, esperado: number) {
  const d = real - esperado;
  return d === 0 ? "✓ Cuadra" : d > 0 ? `⚠️ Sobran ${CLP(d)}` : `⚠️ Faltan ${CLP(-d)}`;
}

/** Mensaje de cierre de Caja Vecina (para WhatsApp), armado con lo que se guardó al cerrar. */
export function mensajeCierreCV(r: ReturnType<typeof resumenTurnoCV>, fechaTxt: string) {
  const lineas: (string | null)[] = [
    `🏧 *Cierre Caja Vecina* — ${fechaTxt}`,
    "",
    `Abrió con: efectivo ${CLP(r.efectivoInicial)} · cupo ${CLP(r.cupoInicial)} (total ${CLP(r.totalInicial)})`,
    r.agregado ? `➕ Efectivo agregado: ${CLP(r.agregado)}` : null,
    r.sacado ? `➖ Efectivo sacado: ${CLP(r.sacado)}` : null,
    r.efectivoContado != null && r.cupoFinal != null
      ? `Cerró con: efectivo ${CLP(r.efectivoContado)} · cupo ${CLP(r.cupoFinal)} (total ${CLP(r.efectivoContado + r.cupoFinal)})`
      : null,
    r.sinContar ? `Se cerró sola, sin contar. Debía quedar ${CLP(r.totalEsperado)} entre efectivo y cupo.` : null,
    r.totalFinal != null ? `Cuadre: ${difTexto(r.totalFinal, r.totalEsperado)}${r.totalFinal !== r.totalEsperado ? ` (debía dar ${CLP(r.totalEsperado)})` : ""}` : null,
  ];
  return lineas.filter((l): l is string => l !== null).join("\n").trim();
}
