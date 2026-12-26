// Facturas: leer lo que dice el PDF, compararlo con la venta y sacar la cuenta del mes.
// Es lógica pura (sin base de datos). La factura la hace el dueño a mano; aquí solo se revisa.
import { mismoRut, rutValido } from "./rut";

export const ivaDe = (total: number) => total - Math.round(total / 1.19);
export const netoDe = (total: number) => Math.round(total / 1.19);

export type LeidoFactura = {
  numero: string; fecha: string; // AAAA-MM-DD
  neto: number; iva: number; total: number;
  /** Todos los RUT que aparecen: el de quien vende y el del cliente. */
  ruts: string[];
  /** Vacío si es factura (o no se sabe); si no, qué documento parece ser. */
  otroTipo: string;
};

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const iso = (a: number, m: number, d: number) => {
  const x = new Date(a, m - 1, d);
  return a > 2000 && a < 2100 && x.getMonth() === m - 1 && x.getDate() === d ? `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : "";
};

/**
 * Saca los datos del texto de una factura. Cada programa ordena el texto a su manera, así que los
 * montos se reconocen por la cuenta (neto + 19% = total) y no por el lugar donde están.
 */
export function leerTextoFactura(texto: string): LeidoFactura {
  const t = texto.replace(/\s+/g, " ");
  const ruts = [...new Set((t.match(/\b\d{1,2}\.?\d{3}\.?\d{3}\s?-\s?[\dkK]\b/g) ?? []).map((r) => rutValido(r)).filter((r): r is string => r !== null))];

  const numero = (t.match(/FACTURA\s+(?:NO AFECTA O EXENTA\s+)?ELECTR[OÓ]NICA\s*(?:N\s?[°ºo.]*\s*)?0*(\d{1,10})\b/i)
    ?? t.match(/\bN\s?[°º]\s*0*(\d{1,10})\b/) ?? t.match(/\bFOLIO\s*:?\s*(?:N\s?[°º]\s*)?0*(\d{1,10})\b/i) ?? t.match(/\b0{3,}(\d{1,9})\b/))?.[1] ?? "";

  const fechas = [
    ...[...t.matchAll(/(\d{1,2})\s+de\s+([a-záéíóú]+)\s+(?:de[l]?\s+)?(\d{4})/gi)].map((m) => iso(Number(m[3]), MESES.indexOf(m[2].toLowerCase()) + 1, Number(m[1]))),
    ...[...t.matchAll(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/g)].map((m) => iso(Number(m[3]), Number(m[2]), Number(m[1]))),
    ...[...t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)].map((m) => iso(Number(m[1]), Number(m[2]), Number(m[3]))),
  ].filter(Boolean);
  // La del vencimiento es igual o posterior; la de la resolución del SII es de hace años.
  const tope = fechas.length ? Math.max(...fechas.map((f) => Number(f.slice(0, 4)))) - 1 : 0;
  const fecha = fechas.filter((f) => Number(f.slice(0, 4)) >= tope).sort()[0] ?? "";

  const montos = [...new Set((t.match(/\b\d{1,3}(?:\.\d{3})+\b(?![.,-]?\d|-[kK])|\b\d{2,9}\b/g) ?? []).map((m) => Number(m.replace(/\./g, ""))).filter((n) => n >= 10 && n < 1e10))].sort((a, b) => b - a);
  const hay = new Set(montos);
  let neto = 0, iva = 0, total = 0;
  for (const x of montos) { // de mayor a menor: el total es el más grande que cumple la cuenta
    const n0 = netoDe(x);
    const n = [n0, n0 - 1, n0 + 1, n0 - 2, n0 + 2].find((c) => hay.has(c) && hay.has(x - c) && Math.abs((x - c) - c * 0.19) <= 1.5);
    if (n) { neto = n; iva = x - n; total = x; break; }
  }

  const otroTipo = /FACTURA\b(?!CI)/i.test(t) ? "" : /NOTA DE CR[EÉ]DITO/i.test(t) ? "nota de crédito" : /GU[IÍ]A DE DESPACHO/i.test(t) ? "guía de despacho" : /\bBOLETA\b/i.test(t) ? "boleta" : "";
  return { numero, fecha, neto, iva, total, ruts, otroTipo };
}

/** Diferencias de pocos pesos salen de redondear el neto de cada producto: no es un error. */
export const REDONDEO = 10;
const pesos = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;

/** Qué no calza entre la factura y la venta. Vacío = todo bien. `ruts` null = no se pudo leer. */
export function noCalza(f: { total: number; neto: number; iva: number; ruts: string[] | null }, v: { total: number; rut: string | null }): string[] {
  const mal: string[] = [];
  const dif = f.total - v.total;
  if (Math.abs(dif) > REDONDEO) mal.push(`La factura dice ${pesos(f.total)} y la venta es de ${pesos(v.total)}: ${pesos(Math.abs(dif))} ${dif > 0 ? "de más" : "de menos"}.`);
  if (f.neto + f.iva !== f.total) mal.push(`El neto más el IVA da ${pesos(f.neto + f.iva)}, no ${pesos(f.total)}.`);
  if (f.ruts && f.ruts.length > 0 && v.rut && !f.ruts.some((r) => mismoRut(r, v.rut))) mal.push(`El RUT del cliente (${v.rut}) no aparece en la factura.`);
  return mal;
}

/** El RUT del cliente aparece (true), no aparece (false) o no se pudo leer (null). */
export const rutCalza = (ruts: string[], rut: string | null): boolean | null => (ruts.length === 0 || !rut ? null : ruts.some((r) => mismoRut(r, rut)));

/* ------------------------------- La cuenta del mes ------------------------------- */

export type VentaMes = {
  id: string; total: number; documento: string | null; conTarjeta: number;
  factura: { hecha: boolean; total: number; rutCalza: boolean | null } | null;
};
export type FacturaMes = { id: string; neto: number; iva: number; total: number; deOtroMes: boolean };
type Suma = { n: number; total: number; iva: number };

export type CuentaMes = {
  ventas: { n: number; total: number };
  factura: Suma; boleta: Suma; sin: { n: number; total: number };
  /** Las facturas que se hicieron en el mes, con los montos que dicen. */
  hechas: Suma & { neto: number };
  porHacer: Suma;
  distintas: number; rutMalo: number; deOtroMes: { n: number; total: number };
  /** De las ventas con boleta, cuánto entró por la máquina de tarjetas. */
  boletaTarjeta: number; facturaTarjeta: { n: number; total: number };
};

/** Cada venta cae en un solo grupo: si tiene factura, no se cuenta además como boleta. */
export function cuentaDelMes(ventas: VentaMes[], hechas: FacturaMes[]): CuentaMes {
  const grupo = (v: VentaMes) => (v.factura || v.documento === "factura" ? "factura" : v.documento === "boleta" ? "boleta" : "sin");
  const de = (g: string) => ventas.filter((v) => grupo(v) === g);
  const suma = (xs: { total: number }[]) => xs.reduce((s, x) => s + x.total, 0);
  const con = (xs: VentaMes[]): Suma => ({ n: xs.length, total: suma(xs), iva: xs.reduce((s, x) => s + ivaDe(x.total), 0) });
  const f = de("factura"), b = de("boleta"), s = de("sin");
  const porHacer = f.filter((v) => !v.factura?.hecha), listas = f.filter((v) => v.factura?.hecha), otro = hechas.filter((x) => x.deOtroMes), ft = f.filter((v) => v.conTarjeta > 0);
  return {
    ventas: { n: ventas.length, total: suma(ventas) },
    factura: con(f), boleta: con(b), sin: { n: s.length, total: suma(s) },
    hechas: { n: hechas.length, total: suma(hechas), iva: hechas.reduce((x, h) => x + h.iva, 0), neto: hechas.reduce((x, h) => x + h.neto, 0) },
    porHacer: con(porHacer),
    distintas: listas.filter((v) => Math.abs(v.factura!.total - v.total) > REDONDEO).length,
    rutMalo: listas.filter((v) => v.factura!.rutCalza === false).length,
    deOtroMes: { n: otro.length, total: suma(otro) },
    boletaTarjeta: b.reduce((x, v) => x + v.conTarjeta, 0),
    facturaTarjeta: { n: ft.length, total: ft.reduce((x, v) => x + v.conTarjeta, 0) },
  };
}
