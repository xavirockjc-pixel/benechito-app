// Elección de sabores en la tienda (sin base de datos: lo usan la página, el carrito y el pedido).
// - Al azar: precio normal.
// - Sabor elegido por el cliente: precio + recargo (Producto.recargoSabor, en pesos).
// - Promos y box: cada producto que traen (Tú y Yo, paletas, postres...) se elige
//   aparte, hasta N sabores, o queda al azar.

export const MIXTO = "🎲 Mixto al azar";
export const AL_AZAR = "al azar";
export const PROMO_AL_AZAR = "Sabores al azar";

/** Un producto dentro de una promo o box: de qué producto toma los sabores y cuántos se eligen. */
export type CompSpec = { sku?: string; nombre: string; und: number; sabores: number };

export const listaSabores = (s: string | null | undefined) =>
  (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);

export function leerComponentes(json: string | null | undefined): CompSpec[] {
  if (!json) return [];
  try {
    const arr = JSON.parse(json);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((c) => c && typeof c.nombre === "string")
      .map((c) => ({
        sku: typeof c.sku === "string" ? c.sku : undefined,
        nombre: String(c.nombre),
        und: Math.max(1, Number(c.und) || 1),
        sabores: Math.max(1, Number(c.sabores) || 1),
      }));
  } catch {
    return [];
  }
}

/** Texto del sabor de una promo: "Tú y Yo: Menta chocolate, Coco manjar | Paleta de leche: al azar". */
export function textoEleccion(comps: { nombre: string }[], elec: string[][]): string {
  if (comps.every((_, i) => !(elec[i]?.length))) return PROMO_AL_AZAR;
  return comps.map((c, i) => `${c.nombre}: ${elec[i]?.length ? elec[i].join(", ") : AL_AZAR}`).join(" | ");
}

/** Lee el texto de una promo de vuelta: nombre del producto → sabores elegidos (vacío = al azar). */
export function leerEleccion(txt: string | null | undefined): Map<string, string[]> {
  const m = new Map<string, string[]>();
  if (!txt || txt === PROMO_AL_AZAR) return m;
  for (const parte of txt.split(" | ")) {
    const i = parte.indexOf(": ");
    if (i < 0) continue;
    const nombre = parte.slice(0, i).trim();
    const resto = parte.slice(i + 2).trim();
    m.set(nombre, resto.toLowerCase() === AL_AZAR ? [] : listaSabores(resto));
  }
  return m;
}

/** ¿El cliente eligió algún sabor (y no todo al azar)? Ahí se suma el recargo. */
export function conEleccion(sabor: string | null | undefined): boolean {
  if (!sabor) return false;
  return sabor.split(" | ").some((parte) => !parte.toLowerCase().includes(AL_AZAR));
}
