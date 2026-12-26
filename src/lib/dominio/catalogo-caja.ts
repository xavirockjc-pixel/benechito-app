import type { Prisma } from "@prisma/client";
import { ESCALONES_LOCAL } from "./precios";

/**
 * Qué se vende en la Caja del local. La página lleva solo lo de la fábrica y las promos; el
 * local tiene SIEMPRE eso mismo y además lo suyo (bebidas, abarrotes…), que no va en la página.
 */

/** Todo lo del local: sin lo que es solo de la ruta ni las promos que en la página siguen como "Pronto". */
export const CATALOGO_LOCAL = {
  activo: true,
  OR: [{ seccion: { not: "ruta" } }, { publicarTienda: true }],
  NOT: { seccion: "promo", tiendaPronto: true },
} satisfies Prisma.ProductoWhereInput;

/** Lo mismo sin promos: lo que se cuenta y se recibe por unidad. */
export const PRODUCTOS_LOCAL = { AND: [CATALOGO_LOCAL, { seccion: { not: "promo" } }] } satisfies Prisma.ProductoWhereInput;

/** Lo que la página vende hoy: en la Caja está siempre, aunque antes lo hayan quitado. */
export const vendeLaPagina = (p: { publicarTienda: boolean; tiendaPronto: boolean }) => p.publicarTienda && !p.tiendaPronto;
export const SE_VE_EN_CAJA = {
  AND: [CATALOGO_LOCAL, { OR: [{ ocultoCaja: false }, { publicarTienda: true, tiendaPronto: false }] }],
} satisfies Prisma.ProductoWhereInput;

export type Escalon = { desde: number; precio: number; label: string };
type PrecioCanal = { productoId: string; cantidadMinima: number; precio: unknown; descuento?: unknown; lista: { canal: string } };

/** La lista propia de la Caja: lo que se vende de a 1, 10 o 25, que en la página no existe. */
export const CANAL_CAJA = "caja";

/**
 * Precio por cantidad de cada producto en la Caja. Manda la lista de la Caja y, desde la cantidad
 * que ahí no esté, sigue la del local (la misma escala de la página). Sin ella, la del local sola; lo que la página
 * vende y todavía no tiene precio del local (las promos, o algo recién publicado) se cobra a lo de la página.
 */
export function escalerasCaja(precios: PrecioCanal[]) {
  const de = new Map<string, Escalon[]>();
  for (const p of precios) {
    const k = `${p.productoId} ${p.lista.canal}`, desde = Math.max(1, p.cantidadMinima);
    de.set(k, [...(de.get(k) ?? []), { desde, precio: Number(p.precio) - Number(p.descuento ?? 0), label: `Por ${desde}` }]);
  }
  const orden = (e: Escalon[]) => e.sort((a, b) => a.desde - b.desde || b.precio - a.precio);
  return (p: { id: string; seccion: string; publicarTienda: boolean }): Escalon[] => {
    const canal = (c: string) => de.get(`${p.id} ${c}`) ?? [];
    const caja = canal(CANAL_CAJA), hasta = Math.max(0, ...caja.map((e) => e.desde));
    const local = caja.length > 0 ? [...caja, ...canal("sala").filter((e) => e.desde > hasta)] : [
      ...ESCALONES_LOCAL.flatMap((esc) => { const base = canal(esc.perfil).find((e) => e.desde === 1); return base ? [{ desde: esc.desde, precio: base.precio, label: esc.label }] : []; }),
      ...canal("sala").filter((e) => e.desde > 1),
    ];
    if (local.length > 0) return orden(local);
    if (p.seccion !== "promo" && !p.publicarTienda) return [];
    const pagina = canal("web").length > 0 ? canal("web") : canal("negocio");
    return orden(pagina.map((e) => ({ ...e, label: e.desde === 1 ? "Precio de la página" : e.label })));
  };
}

/** Lo propio del local: su nombre y sus precios se cambian desde la Caja. Lo de la fábrica y lo de la página, solo en el panel. */
export const esPropioDelLocal = (p: { soloLocal: boolean; publicarTienda: boolean; seccion: string }) => p.soloLocal && !p.publicarTienda && p.seccion !== "promo";

/** Los precios con que la Caja cobra un producto, uno por cantidad, listos para cambiarlos. */
export function preciosEditables(filas: { id: string; cantidadMinima: number; precio: unknown; descuento?: unknown; lista: { canal: string } }[]) {
  const enCaja = filas.filter((f) => f.lista.canal === CANAL_CAJA), hasta = Math.max(0, ...enCaja.map((f) => f.cantidadMinima));
  if (enCaja.length > 0) filas = [...enCaja, ...filas.filter((f) => f.lista.canal === "sala" && f.cantidadMinima > hasta)];
  return filas.flatMap((f) => {
    if (f.lista.canal === CANAL_CAJA) return [{ id: f.id, desde: Math.max(1, f.cantidadMinima), precio: Number(f.precio) - Number(f.descuento ?? 0) }];
    const esc = ESCALONES_LOCAL.find((e) => e.perfil === f.lista.canal);
    if (!esc || (f.lista.canal !== "sala" && f.cantidadMinima > 1)) return [];
    return [{ id: f.id, desde: f.lista.canal === "sala" ? Math.max(1, f.cantidadMinima) : esc.desde, precio: Number(f.precio) - Number(f.descuento ?? 0) }];
  }).sort((a, b) => a.desde - b.desde);
}
