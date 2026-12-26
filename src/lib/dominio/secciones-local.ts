/**
 * Secciones con que se separan los productos en la Caja: Promos, Helados, Bebidas…
 * Se deducen solas (por la categoría, la línea o el nombre) y se pueden corregir:
 * lo elegido a mano en la Caja manda sobre lo demás y no cambia la categoría que usa Producción.
 */
export type Seccion = { id: string; nombre: string; linea: string };

export const SECCIONES: Seccion[] = [
  { id: "promos", nombre: "Promos", linea: "" },
  { id: "helados", nombre: "Helados", linea: "helado" },
  { id: "bebidas", nombre: "Bebidas", linea: "bebida" },
  { id: "dulces", nombre: "Dulces", linea: "snack" },
  { id: "abarrotes", nombre: "Abarrotes", linea: "abarrote" },
  { id: "congelados", nombre: "Congelados", linea: "otro" },
  { id: "aseo", nombre: "Aseo", linea: "otro" },
  { id: "otros", nombre: "Otros", linea: "otro" },
];
/** Las que se pueden elegir para un producto (las promos se arman aparte). */
export const SECCIONES_PRODUCTO = SECCIONES.filter((s) => s.id !== "promos");
export const seccionPorId = (id: string) => SECCIONES.find((s) => s.id === id);

export const normal = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

const DE_CATEGORIA: Record<string, string> = {
  ...Object.fromEntries(SECCIONES_PRODUCTO.map((s) => [normal(s.nombre), s.id])),
  helado: "helados", heladeria: "helados", bebida: "bebidas", dulce: "dulces", snack: "dulces", snacks: "dulces", golosinas: "dulces",
  confites: "dulces", abarrote: "abarrotes", congelado: "congelados", limpieza: "aseo", otro: "otros",
};
const DE_LINEA_PROPIA: Record<string, string> = {
  helado: "helados", paleta: "helados", paletas: "helados", paletas_premium: "helados", postre: "helados", postres_500: "helados",
  cassatas: "helados", tuyyo: "helados", trufa: "dulces", cuchufli: "dulces", cocada: "dulces", abarrote: "abarrotes",
};
const DE_LINEA_COMPRADA: Record<string, string> = { bebida: "bebidas", snack: "dulces" };

// El orden importa: "paleta de agua" es helado y no bebida; "chocolate de leche", dulce y no abarrote.
const POR_NOMBRE: [string, RegExp][] = [
  ["helados", /\b(helados?|paletas?|postres?|cassatas?|tu y yo|copas?|bacha)\b/],
  ["congelados", /\b(hielos?|congelad[oa]s?|prefritas?|hamburguesas?|nuggets?)\b/],
  ["aseo", /\b(detergente|cloro|lavalozas?|jabon(es)?|shampoo|higienico|confort|servilletas?|toallas?|esponjas?|desinfectante|suavizante)\b/],
  ["bebidas", /\b(beb|bebidas?|jugos?|aguas?|nectar(es)?|colas?|coca|pepsi|fanta|sprite|energeticas?|isotonicas?|cervezas?)\b/],
  ["dulces", /\b(galletas?|chocolates?|caramelos?|chicles?|masticables?|alfajor(es)?|gomitas?|mani|papas?|snacks?|ramitas?|trufas?|cuchuflis?|cocadas?|dulces?|donuts?|queques?|calugas?)\b/],
  ["abarrotes", /\b(arroz|fideos?|tallarines|azucar|sal|aceites?|harina|leche|te|cafe|atun|jurel|salsas?|mayonesa|ketchup|mermelada|porotos|lentejas|garbanzos|huevos?|pan|mantequilla|margarina|sopas?|caldos?|avena|cereal|vinagre|manjar|pure)\b/],
];
export const seccionPorNombre = (nombre: string) => { const n = normal(nombre); return POR_NOMBRE.find(([, re]) => re.test(n))?.[0]; };

export function seccionDe(p: { nombre: string; linea: string; categoria?: string | null; seccion?: string; seccionCaja?: string | null }): string {
  if (p.seccion === "promo") return "promos";
  if (p.seccionCaja && seccionPorId(p.seccionCaja)) return p.seccionCaja;
  return DE_CATEGORIA[normal(p.categoria ?? "")] ?? DE_LINEA_PROPIA[p.linea] ?? seccionPorNombre(p.nombre) ?? DE_LINEA_COMPRADA[p.linea] ?? "otros";
}
