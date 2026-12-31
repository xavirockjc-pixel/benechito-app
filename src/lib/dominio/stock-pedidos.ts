import { prisma } from "@/lib/prisma";
import { leerComponentes } from "@/lib/sabores-eleccion";
import { salaDelLocal } from "./compras-local-datos";
import { ubicacionBodegaId } from "./ubicaciones";
import { NOMBRE_PACK, NOMBRE_SUELTOS, SKU_POSTRE, saboresBodega } from "./bodega-datos";
import { UNICOS, esAguaDeRuta } from "./bodega-familias";
import { SKUS_TUYYO, TUYYO } from "./tuyyo-caja";

/**
 * Si lo que pidieron está. El local mira solo su stock y el reparto solo el de bodega: no se mezclan
 * ni se mueve nada, esto solo lee. Lo que nunca se contó dice "Sin contar", no "No hay".
 * Los pedidos van en unidades, y así queda todo aquí. El local cuenta por unidad; Bodega cuenta en bolsas
 * de 50 o packs de 16 lo que trae `unidadesPack`, y en helados lo apartado por sabor y lo por ordenar.
 */
export type Hay = { n: number; contado: boolean };
export type StockLugar = { porId: Map<string, Hay>; porSku: Map<string, Hay> };
type Prod = { id: string; nombre: string; sku?: string | null; seccion?: string; componentesPromo?: string | null };
export type EstadoStock = { id: "hay" | "falta" | "sin"; texto: string; falta: number; detalle?: string };

async function leerLugar(ubicacionId: string | null | undefined): Promise<StockLugar> {
  const filas = ubicacionId ? await prisma.stock.findMany({ where: { ubicacionId }, select: { productoId: true, cantidad: true, contadoEn: true, producto: { select: { sku: true } } } }) : [];
  const porId = new Map<string, Hay>(), porSku = new Map<string, Hay>();
  for (const f of filas) {
    const h = { n: Math.max(0, f.cantidad), contado: Boolean(f.contadoEn) };
    porId.set(f.productoId, h);
    if (f.producto.sku) porSku.set(f.producto.sku, h);
  }
  return { porId, porSku };
}

/** Lo del local. Surtido y tradicional son el mismo Tú y Yo al vender, y aquí también. */
export async function stockDelLocalParaPedidos(): Promise<StockLugar> {
  const s = await leerLugar((await salaDelLocal())?.id);
  const tuyyo = SKUS_TUYYO.flatMap((k) => s.porSku.get(k) ?? []);
  if (tuyyo.length > 0) {
    const junto = { n: tuyyo.reduce((a, h) => a + h.n, 0), contado: tuyyo.some((h) => h.contado) };
    const ids = await prisma.producto.findMany({ where: { sku: { in: SKUS_TUYYO } }, select: { id: true, sku: true } });
    for (const p of ids) { s.porId.set(p.id, junto); s.porSku.set(p.sku!, junto); }
  }
  return s;
}

/** El mismo helado con otro nombre en Bodega (la lista de ruta y los postres): se suma al que se vende en la página. */
const ES_EL_MISMO: Record<string, string> = { prod_ruta_tuyyo: "HEL-tu-y-yo-surtido", prod_ruta_pal_leche: "HEL-paleta-de-leche", prod_ruta_pal_agua: "HEL-paleta-de-agua", prod_ruta_postre16: SKU_POSTRE };
const skuDe = (p: { id: string; sku: string | null; nombre: string; seccion: string }) =>
  p.sku ?? ES_EL_MISMO[p.id] ?? (esAguaDeRuta(p) ? UNICOS.agua.sku : p.nombre === NOMBRE_PACK || p.nombre === NOMBRE_SUELTOS ? SKU_POSTRE : null);

/** Lo de bodega en unidades, para el reparto: bolsas y packs completos, lo apartado por sabor (sellado o de reserva) y lo por ordenar. */
export async function stockDeBodegaParaPedidos(): Promise<StockLugar> {
  const porId = new Map<string, Hay>(), porSku = new Map<string, Hay>(), id = await ubicacionBodegaId();
  if (!id) return { porId, porSku };
  const [prods, { grupos }] = await Promise.all([
    prisma.producto.findMany({ select: { id: true, sku: true, nombre: true, seccion: true, unidadesPack: true, stock: { where: { ubicacionId: id }, select: { cantidad: true, contadoEn: true } } } }),
    saboresBodega(id),
  ]);
  // Lo que llega de Producción no lleva fecha de conteo: si hay, se sabe que hay.
  const sumar = (h: Hay, n: number, contado: boolean) => { h.n += Math.max(0, n); h.contado ||= contado || n > 0; };
  for (const p of prods) {
    const sku = skuDe(p), h = (sku ? porSku.get(sku) : undefined) ?? { n: 0, contado: false };
    for (const s of p.stock) sumar(h, s.cantidad * (p.unidadesPack || 1), Boolean(s.contadoEn));
    porId.set(p.id, h);
    if (sku) porSku.set(sku, h);
  }
  for (const g of grupos) {
    const h = g.surtidoId ? porId.get(g.surtidoId) : undefined;
    if (h) sumar(h, g.porOrdenar + g.sabores.reduce((a, x) => a + Math.max(0, x.cantidad) + Math.max(0, x.reserva), 0), false);
  }
  return { porId, porSku };
}

const NOMBRE = (n: string) => n.replace(/ (Surtido|Tradicional)$/i, "");
/** Cómo está cada línea de un pedido. Si dos líneas piden lo mismo (dos sabores), la segunda cuenta lo que deja la primera. */
export function stockDelPedido(items: { cantidad: number; producto: Prod }[], lugar: StockLugar): EstadoStock[] {
  const usado = new Map<Hay, number>();
  const tomar = (h: Hay, n: number) => { const antes = usado.get(h) ?? 0; usado.set(h, antes + n); return Math.max(0, h.n - antes); };
  return items.map((it) => {
    const trae = it.producto.seccion === "promo" ? leerComponentes(it.producto.componentesPromo) : [];
    if (trae.length > 0) {
      const faltan: { n: number; nombre: string }[] = [];
      let sin = false;
      for (const c of trae) {
        const h = c.sku ? lugar.porSku.get(c.sku) : undefined, pide = c.und * it.cantidad;
        if (!h?.contado) { sin = true; continue; }
        const quedan = tomar(h, pide);
        if (quedan < pide) faltan.push({ n: pide - quedan, nombre: SKUS_TUYYO.includes(c.sku!) ? TUYYO : c.nombre });
      }
      if (faltan.length > 0) return { id: "falta", texto: "No alcanza", falta: 1, detalle: `Faltan ${faltan.map((f) => `${f.n} ${f.nombre}`).join(", ")}` };
      return sin ? { id: "sin", texto: "Sin contar", falta: 0 } : { id: "hay", texto: "Alcanza", falta: 0 };
    }
    const h = lugar.porId.get(it.producto.id) ?? (it.producto.sku ? lugar.porSku.get(it.producto.sku) : undefined);
    if (!h?.contado) return { id: "sin", texto: "Sin contar", falta: 0 };
    const quedan = tomar(h, it.cantidad), falta = it.cantidad - quedan;
    if (falta <= 0) return { id: "hay", texto: `Hay ${quedan.toLocaleString("es-CL")}`, falta: 0 };
    return { id: "falta", texto: quedan === 0 ? "No queda" : `Hay ${quedan.toLocaleString("es-CL")}, ${falta === 1 ? "falta" : "faltan"} ${falta.toLocaleString("es-CL")}`, falta, detalle: `${falta === 1 ? "Falta" : "Faltan"} ${falta.toLocaleString("es-CL")} ${NOMBRE(it.producto.nombre)}` };
  });
}
