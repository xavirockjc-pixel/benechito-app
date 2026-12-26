/**
 * Cómo se cuenta en Bodega. Funciones puras, sin base de datos.
 *
 * Los helados de una familia (Tú y Yo, paletas de leche, paletas de agua) se llevan en dos cuentas
 * que no se repiten:
 *   - por sabor, en unidades: lo que llegó de Producción y todavía no se mezcla;
 *   - en bolsas de 50: las surtidas, y el Tú y Yo tradicional, que es de un solo sabor.
 * Al armar surtidas se descuenta de los sabores y se suma a las bolsas.
 */
import { packInfo } from "./empaque";

export const BOLSA = 50;
export const PACK_POSTRE = 16;

export type FamiliaId = "tuyyo" | "leche" | "agua";
export type Familia = { id: FamiliaId; nombre: string; linea: string; skuSurtido: string; skuUnico?: string };

export const FAMILIAS: Familia[] = [
  { id: "tuyyo", nombre: "Tú y Yo", linea: "tuyyo", skuSurtido: "HEL-tu-y-yo-surtido", skuUnico: "HEL-tu-y-yo" },
  { id: "leche", nombre: "Paletas de leche", linea: "paletas_leche", skuSurtido: "HEL-paleta-de-leche" },
  { id: "agua", nombre: "Paletas de agua", linea: "paletas_agua", skuSurtido: "HEL-paleta-de-agua" },
];
export const familiaPorId = (id: string) => FAMILIAS.find((f) => f.id === id);
export const familiaPorLinea = (linea: string) => FAMILIAS.find((f) => f.linea === linea);
/** Producción anota las paletas de leche y de agua en una sola línea. */
export const LINEA_PALETAS = "paletas";

export const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

/** Los sabores que cada familia ofrece en la página: sirven para saber si una paleta es de leche o de agua. */
export type Listas = Record<FamiliaId, string[]>;

export type Destino = "sabor" | "surtido" | "unico" | "elegir" | "otro";

/** Qué es algo que anotó Producción: un sabor, una bolsa ya surtida, el tradicional, o hay que preguntar. */
export function clasificar(s: { nombre: string; linea: string }, listas: Listas): { familia: FamiliaId | null; destino: Destino } {
  const n = norm(s.nombre), surtido = /\b(surtid[oa]s?|mixt[oa]s?)\b/.test(n);
  const directa = familiaPorLinea(s.linea);
  if (directa?.id === "tuyyo") {
    if (surtido) return { familia: "tuyyo", destino: "surtido" };
    if (/\btradicional(es)?\b/.test(n) || n === "vainilla chocolate" || n === "vainilla y chocolate") return { familia: "tuyyo", destino: "unico" };
    return { familia: "tuyyo", destino: "sabor" };
  }
  if (directa) return { familia: directa.id, destino: surtido ? "surtido" : "sabor" };
  if (s.linea !== LINEA_PALETAS) return { familia: null, destino: "otro" };
  const limpio = n.replace(/\b(de|la|el|leche|agua|paletas?|surtid[oa]s?|mixt[oa]s?)\b/g, " ").replace(/\s+/g, " ").trim();
  const en = (id: FamiliaId) => listas[id].some((x) => norm(x) === limpio);
  const familia: FamiliaId | null = /\bagua\b/.test(n) ? "agua" : /\bleche\b/.test(n) ? "leche" : en("agua") === en("leche") ? null : en("agua") ? "agua" : "leche";
  return { familia, destino: familia ? (surtido ? "surtido" : "sabor") : "elegir" };
}

/** Unidades → bolsas completas y las que sobran. */
export const enBolsas = (unidades: number) => { const { packs, resto } = packInfo(unidades, BOLSA); return { bolsas: packs, resto }; };

/** Reparte las unidades de unas bolsas en partes iguales entre los sabores, sin pasar de lo que hay de cada uno. */
export function repartir(unidades: number, hay: { id: string; cantidad: number }[]): Record<string, number> {
  const r: Record<string, number> = Object.fromEntries(hay.map((h) => [h.id, 0]));
  let faltan = Math.min(unidades, hay.reduce((s, h) => s + Math.max(0, h.cantidad), 0));
  while (faltan > 0) {
    const abiertos = hay.filter((h) => h.cantidad > r[h.id]);
    if (abiertos.length === 0) break;
    const parte = Math.floor(faltan / abiertos.length);
    for (const h of abiertos) {
      const n = Math.min(parte || 1, h.cantidad - r[h.id], faltan);
      r[h.id] += n; faltan -= n;
      if (faltan <= 0) break;
    }
  }
  return r;
}

/* ------------------------------ Secciones para sacar ------------------------------ */

export const SECCIONES_BODEGA = [
  { id: "tuyyo", nombre: "Tú y Yo", color: "promos" },
  { id: "paletas", nombre: "Paletas", color: "helados" },
  { id: "postres", nombre: "Postres", color: "dulces" },
  { id: "bachas", nombre: "Bachas y copas", color: "bebidas" },
  { id: "dulces", nombre: "Dulces", color: "abarrotes" },
  { id: "otros", nombre: "Otros", color: "otros" },
  { id: "sabor", nombre: "De un solo sabor", color: "aseo" },
] as const;

export function seccionBodega(nombre: string, linea: string): string {
  const n = norm(nombre);
  if (/\btu y yo\b/.test(n)) return "tuyyo";
  if (/\bpaletas?\b/.test(n)) return "paletas";
  if (/\bpostres?\b/.test(n)) return "postres";
  if (/trufa|cuchufli|cocada/.test(`${norm(linea)} ${n}`)) return "dulces";
  if (/\b(bachas?|baldes?|copas?|vasos?|cassatas?|granizados?)\b/.test(n) || linea === "helado") return "bachas";
  return "otros";
}

/** "bolsa", "pack" o "unidad": en qué se cuenta un producto en bodega. */
export const medida = (porPack: number | null | undefined, n = 2) => (!porPack ? (n === 1 ? "unidad" : "unidades") : porPack === PACK_POSTRE ? (n === 1 ? "pack" : "packs") : n === 1 ? "bolsa" : "bolsas");

/* ------------------------------ Control con Producción ------------------------------ */

export type Flujo = { hecho: number; otras: number; devuelto: number; salio: number; corregido: number; hay: number };
/** Cuadra lo hecho en Producción con lo que hay: lo que falta o sobra es lo que apareció al contar. */
export function cuadrar(f: Flujo) {
  const deberia = f.hay - f.corregido;
  return { habia: deberia - f.hecho - f.otras - f.devuelto + f.salio, deberia, diferencia: f.corregido };
}
