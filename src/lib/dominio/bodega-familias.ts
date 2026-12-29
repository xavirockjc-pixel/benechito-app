/**
 * Cómo se cuenta en Bodega. Funciones puras, sin base de datos.
 *
 * Al fabricar no se sabe cuántos helados salen de cada sabor: se sabe al sellar. Por eso el Tú y Yo y
 * las paletas pasan por tres montones que no se repiten:
 *   1. por ordenar: las bolsas del turno, sin sabor todavía;
 *   2. aparte, por sabor: selladas de a 50, o guardadas sin sellar (la reserva, que es aproximada);
 *   3. surtidas: todas las demás. El Tú y Yo tradicional es de un sabor y entra directo a sus bolsas.
 * El Tú y Yo de agua también es de un sabor (limón manzana) y tiene sus propias bolsas.
 * Ordenar mueve bolsas de la primera cuenta a las otras dos. Una bolsa apartada puede volver a surtirse.
 */
import { packInfo } from "./empaque";

export const BOLSA = 50;
export const PACK_POSTRE = 16;

export type FamiliaId = "tuyyo" | "leche" | "agua";
export type Familia = { id: FamiliaId; nombre: string; linea: string; skuSurtido: string };

export const FAMILIAS: Familia[] = [
  { id: "tuyyo", nombre: "Tú y Yo", linea: "tuyyo", skuSurtido: "HEL-tu-y-yo-surtido" },
  { id: "leche", nombre: "Paletas de leche", linea: "paletas_leche", skuSurtido: "HEL-paleta-de-leche" },
  { id: "agua", nombre: "Paletas de agua", linea: "paletas_agua", skuSurtido: "HEL-paleta-de-agua" },
];
export const familiaPorId = (id: string) => FAMILIAS.find((f) => f.id === id);
export const familiaPorLinea = (linea: string) => FAMILIAS.find((f) => f.linea === linea);
/** Los Tú y Yo de un solo sabor: van directo a las bolsas de su producto, sin pasar por ordenar. */
export type UnicoId = "tradicional" | "agua";
export const UNICOS: Record<UnicoId, { nombre: string; sku: string }> = {
  tradicional: { nombre: "Tú y Yo tradicional", sku: "HEL-tu-y-yo" },
  agua: { nombre: "Tú y Yo de agua", sku: "HEL-tu-y-yo-agua" },
};
export const LINEA_TUYYO_AGUA = "tuyyo_agua";
/** Producción anota las paletas de leche y de agua en una sola línea. */
export const LINEA_PALETAS = "paletas";
/** La cuenta de bolsas sin ordenar de cada familia. Va como un sabor apagado: no sale en ninguna lista. */
export const POR_ORDENAR = "Por ordenar";
/** La reserva sin sellar de un sabor: también un sabor apagado, con el nombre de su sabor. */
export const RESERVA = "Reserva de ";
/** Desde cuántas bolsas de un sabor se avisa que se está juntando mucho. */
export const JUNTA = 5;
/** Cuántas bolsas de cada sabor se dejan aparte si no eligen otra cosa. */
export const APARTAR = 1;

export const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

/** El Tú y Yo de agua de la lista de ruta es el mismo helado que el de fábrica: no se cuenta ni se paga aparte. */
export const esAguaDeRuta = (p: { nombre: string; seccion: string }) => p.seccion === "ruta" && /\btu y yo\b.*\bagua\b/.test(norm(p.nombre));

/** Los sabores que cada familia ofrece en la página: sirven para saber si una paleta es de leche o de agua. */
export type Listas = Record<FamiliaId, string[]>;

export type Destino = "sabor" | "surtido" | "unico" | "elegir" | "otro";

/** Qué es algo que anotó Producción: un sabor, una bolsa ya surtida, el tradicional, o hay que preguntar. */
export function clasificar(s: { nombre: string; linea: string }, listas: Listas): { familia: FamiliaId | null; destino: Destino; unico?: UnicoId } {
  const n = norm(s.nombre), surtido = /\b(surtid[oa]s?|mixt[oa]s?)\b/.test(n);
  if (s.linea === LINEA_TUYYO_AGUA) return { familia: "tuyyo", destino: "unico", unico: "agua" };
  const directa = familiaPorLinea(s.linea);
  if (directa?.id === "tuyyo") {
    if (/\bagua\b/.test(n)) return { familia: "tuyyo", destino: "unico", unico: "agua" };
    if (surtido) return { familia: "tuyyo", destino: "surtido" };
    if (/\btradicional(es)?\b/.test(n) || n === "vainilla chocolate" || n === "vainilla y chocolate") return { familia: "tuyyo", destino: "unico", unico: "tradicional" };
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

/** "58 bolsas y 30 sueltos" */
export function enTexto(unidades: number): string {
  const { bolsas, resto } = enBolsas(Math.max(0, unidades));
  const b = `${bolsas.toLocaleString("es-CL")} ${bolsas === 1 ? "bolsa" : "bolsas"}`, r = `${resto} ${resto === 1 ? "suelto" : "sueltos"}`;
  return bolsas && resto ? `${b} y ${r}` : resto ? r : b;
}

/**
 * Lo que la app propone al ordenar: completar lo apartado de cada sabor que se hizo, sin pasar de las
 * bolsas que hay. El resto queda para surtir.
 */
export function proponerApartado(bolsas: number, sabores: { id: string; cantidad: number }[], dejar: number): Record<string, number> {
  const r: Record<string, number> = {};
  let quedan = bolsas;
  for (const s of sabores) { const n = Math.min(quedan, Math.max(0, dejar - Math.floor(Math.max(0, s.cantidad) / BOLSA))); r[s.id] = n; quedan -= n; }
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

/* ------------------------------ Control, de un inventario al otro ------------------------------ */

export type Tramos = {
  /** Lo que se contó en el inventario anterior y lo que Producción tenía sin entregar ese día. */ habia: number; pendienteAntes: number;
  hecho: number; pendiente: number; recibido: number; otras: number; salio: number; hay: number;
};
/**
 * La diferencia, separada por tramo:
 *   entrega: lo que anotó Producción contra lo que recibió bodega (lo que sigue sin entregar no falta);
 *   bodega: lo que debería quedar contra lo que hay. Negativo es que falta; positivo, que sobra.
 */
export function cuadrar(t: Tramos) {
  const deberia = t.habia + t.recibido + t.otras - t.salio;
  return { entrega: t.recibido + t.pendiente - t.pendienteAntes - t.hecho, deberia, bodega: t.hay - deberia };
}
