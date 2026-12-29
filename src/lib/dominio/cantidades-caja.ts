import type { Escalon } from "./catalogo-caja";
import { normal } from "./secciones-local";

/**
 * Vender por cantidad en la Caja: cada producto con precio por cantidad se muestra en orden
 * (1, 10, 25, 50, 100… 1.000) y cada cantidad con su propia imagen, no la misma repetida.
 */

/** Las cantidades que se ofrecen, de menor a mayor: donde baja el precio, siempre la bolsa de 50 y, en lo que se vende por mayor, hasta 1.000. */
export function cantidadesDe(escalera: Pick<Escalon, "desde">[]): number[] {
  const tramos = escalera.map((e) => e.desde), tope = Math.max(0, ...tramos);
  if (tope <= 1) return [];
  return [...new Set([1, ...tramos, ...(tope >= 25 ? [50] : []), ...(tope >= 200 ? [300, 500, 1000] : [])])].sort((a, b) => a - b);
}

// Las imágenes de /public/cantidades: qué producto es, qué cantidades tienen dibujo y el color de fondo.
const HELADO = [1, 10, 25, 50, 100, 200, 300, 500, 1000];
const DIBUJOS: { re: RegExp; id: string; hay: number[]; fondo: string }[] = [
  { re: /^(?!.*(tradicional|vainilla|agua)).*\btu y yo\b/, id: "tuyyo-surtido", hay: HELADO, fondo: "#ffe3b8" },
  { re: /^(?!.*agua).*\btu y yo\b/, id: "tuyyo-tradicional", hay: HELADO, fondo: "#ffe3b8" },
  // El de agua es otro helado, con otro precio: va con su foto (aún sin dibujos por cantidad) y no se junta con los demás.
  { re: /\btu y yo\b/, id: "tuyyoagua", hay: [], fondo: "#d8f3e1" },
  { re: /\bpaletas? de leche\b/, id: "leche", hay: HELADO, fondo: "#ffe0dc" },
  { re: /\bpaletas? de agua\b/, id: "agua", hay: HELADO, fondo: "#d8f3e1" },
  { re: /\bpostres?\b/, id: "postre", hay: [1, 10, 16, 50, 100, 200, 300, 500, 1000], fondo: "#ecdfd0" },
  { re: /\bbacha\b/, id: "bacha", hay: [1, 5, 10], fondo: "#d6ecfb" },
];
// Las promos y box llevan su afiche: aunque digan "postres", no son uno de estos.
const dibujoDe = (nombre: string) => { const n = normal(nombre); return /^(promo|box)\b/.test(n) ? -1 : DIBUJOS.findIndex((d) => d.re.test(n)); };

/** La imagen de tantas unidades de un producto: la del paquete, bolsa o caja que más se acerca sin pasarse. */
export function imagenCantidad(nombre: string, cantidad: number): { src: string; fondo: string } | null {
  const d = DIBUJOS[dibujoDe(nombre)];
  if (!d || d.hay.length === 0) return null;
  const n = d.hay.filter((x) => x <= cantidad).at(-1) ?? 1;
  return { src: `/cantidades/${d.id}-${n}.webp`, fondo: d.fondo };
}

/**
 * Con qué otros se junta para el precio por cantidad: el Tú y Yo surtido con el tradicional, las paletas de leche entre
 * sí… 50 de uno y 10 del otro son 60. Vacío si no se junta: promos, lo que ya viene armado y lo que no es de estos.
 */
export function familiaDe(nombre: string): string {
  const d = DIBUJOS[dibujoDe(nombre)];
  return d && unidadesDelNombre(nombre) === 0 ? d.id.split("-")[0] : "";
}

/** Cuántos van de cada producto contando a los de su familia que tienen los mismos precios por cantidad. */
export function juntos<P extends { nombre: string; escalera: Pick<Escalon, "desde" | "precio">[] }>(p: P, van: Iterable<[P, number]>): number {
  const familia = familiaDe(p.nombre), escala = (x: P) => x.escalera.map((e) => `${e.desde}:${e.precio}`).join();
  let n = 0;
  for (const [x, cantidad] of van) if (x === p || (familia && familiaDe(x.nombre) === familia && escala(x) === escala(p))) n += cantidad;
  return n;
}

/** Cuántas unidades trae un producto que se creó ya armado: "Tú y Yo x 50", "Pack 16", "Bolsa de 25". Sin número, 0. */
export function unidadesDelNombre(nombre: string): number {
  const m = normal(nombre).match(/\b(?:x|pack(?: de)?|paquete(?: de)?|bolsa(?: de)?|caja(?: de)?|por) ?(\d{1,4})\b(?! ?(?:ml|lt?s?|litros?|gr?s?|kg|cc)\b)|\b(\d{1,4}) ?(?:unidades|unid|und|un|u)\b/);
  return Number(m?.[1] ?? m?.[2] ?? 0);
}

/** Orden fijo para mostrar: los helados de siempre primero y, del mismo producto, de menos a más unidades. */
export function ordenCaja(a: { nombre: string }, b: { nombre: string }): number {
  const puesto = (n: string) => { const i = dibujoDe(n); return i < 0 ? DIBUJOS.length : i; };
  return puesto(a.nombre) - puesto(b.nombre)
    || (puesto(a.nombre) < DIBUJOS.length ? unidadesDelNombre(a.nombre) - unidadesDelNombre(b.nombre) : 0)
    || a.nombre.localeCompare(b.nombre, "es", { numeric: true });
}
