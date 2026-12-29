/**
 * En la Caja hay un solo Tú y Yo: surtido y tradicional valen lo mismo, y el precio sale de cuántos llevan.
 * Se juntan solo al vender en el local. La tienda, la ruta y la fábrica siguen con los dos, y no se borra nada:
 * los que se crearon a mano ("Tu y yo leche", "Tu y yo 25und") dejan de ofrecerse y sus ventas quedan igual.
 * El de agua es otro helado, con otro precio, y va aparte. Funciones puras, sin dependencias de pantalla.
 */
import { unidadesDelNombre } from "./cantidades-caja";
import { normal } from "./secciones-local";
import { comoSeOye } from "./voz-local";

export const TUYYO = "Tú y Yo";
/** El que lleva el precio por cantidad y la venta: el surtido o, si no está, el tradicional. */
export const SKUS_TUYYO = ["HEL-tu-y-yo-surtido", "HEL-tu-y-yo"];

const DE_SIEMPRE = new Set([
  "surtido", "surtidos", "surtida", "tradicional", "tradicionales", "leche", "helado", "helados", "vainilla", "chocolate", "sabor", "sabores", "color", "colores",
  "de", "x", "por", "pack", "bolsa", "paquete", "unidad", "unidades", "unid", "und", "un", "u",
]);
/** ¿Es el Tú y Yo de siempre? Con una palabra que no se conoce ("sin azúcar", "de agua") es otro, y no se junta. */
export function esTuyYo(nombre: string): boolean {
  const n = comoSeOye(normal(nombre));
  return n.startsWith("tu y yo") && n.slice(7).split(" ").every((w) => !w || DE_SIEMPRE.has(w) || /^x?\d+(?:u|un|und|unid|unidades)?$/.test(w));
}

type Prod = { id: string; nombre: string; sku?: string | null; formato?: string | null; seccion: string };
type Grupo<P> = { base: P; sueltos: P[]; otros: P[] };
/** Los Tú y Yo de una lista: el que queda, los demás que se cuentan de a uno (con él primero) y todos los que ya no se ofrecen. */
export function grupoTuyYo<P extends Prod>(prods: P[]): Grupo<P> | null {
  const base = SKUS_TUYYO.map((s) => prods.find((p) => p.sku === s)).find(Boolean);
  if (!base) return null;
  const otros = prods.filter((p) => p !== base && p.seccion !== "promo" && p.seccion !== "ruta" && esTuyYo(p.nombre));
  return { base, otros, sueltos: [base, ...otros.filter((p) => unidadesDelNombre(p.nombre) <= 1)] };
}

/** Lo que se ofrece al vender: un solo Tú y Yo, con lo que queda de todos los que se cuentan de a uno. */
export function juntarTuyYo<P extends Prod>(prods: P[], stockDe: Map<string, number>): { prods: P[]; stockDe: Map<string, number> } {
  const g = grupoTuyYo(prods);
  if (!g) return { prods, stockDe };
  const hay = g.sueltos.map((p) => stockDe.get(p.id) ?? 0), queda = hay.some((n) => n > 0) ? hay.reduce((s, n) => s + Math.max(0, n), 0) : hay[0];
  return {
    prods: prods.filter((p) => !g.otros.includes(p)).map((p) => (p === g.base ? { ...p, nombre: TUYYO, formato: null } : p)),
    stockDe: new Map(stockDe).set(g.base.id, queda),
  };
}

/** De dónde salen al vender: primero del surtido, después de los demás que tengan. Lo que no alcance queda en el surtido. */
export function repartirSalida(hay: { id: string; cantidad: number }[], n: number): { productoId: string; cantidad: number }[] {
  let falta = n;
  const sale = hay.map((h) => { const c = Math.min(falta, Math.max(0, h.cantidad)); falta -= c; return { productoId: h.id, cantidad: c }; });
  if (sale.length > 0) sale[0].cantidad += falta;
  return sale.filter((s) => s.cantidad > 0);
}
