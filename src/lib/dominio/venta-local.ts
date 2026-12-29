// Ventas del local: qué sale del stock y cuánto deja cada pedido en el fondo.

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { leerComponentes } from "@/lib/sabores-eleccion";
import { leerAjuste } from "./pedidosya-datos";
import { CATALOGO_LOCAL } from "./catalogo-caja";
import { SKUS_TUYYO, grupoTuyYo, repartirSalida } from "./tuyyo-caja";

type Cliente = Prisma.TransactionClient | typeof prisma;
type Linea = { productoId: string; cantidad: number };

/**
 * Productos que salen de verdad al vender estas líneas: una promo o un box descuenta
 * lo que trae (30 Tú y Yo, 6 postres…), no "1 promo". Si a una promo le falta cargar
 * lo que trae, o ese producto ya no existe, se descuenta la promo misma.
 */
export async function salidasDeStock(db: Cliente, lineas: Linea[]): Promise<Linea[]> {
  const prods = await db.producto.findMany({
    where: { id: { in: [...new Set(lineas.map((l) => l.productoId))] }, componentesPromo: { not: null } },
    select: { id: true, componentesPromo: true },
  });
  const traeDe = new Map(prods.map((p) => [p.id, leerComponentes(p.componentesPromo)]));
  const skus = [...traeDe.values()].flat().flatMap((c) => (c.sku ? [c.sku] : []));
  const comps = skus.length ? await db.producto.findMany({ where: { sku: { in: skus } }, select: { id: true, sku: true } }) : [];
  const idDe = new Map(comps.map((c) => [c.sku, c.id]));

  const sale = new Map<string, number>();
  const sumar = (id: string, n: number) => sale.set(id, (sale.get(id) ?? 0) + n);
  for (const l of lineas) {
    const trae = traeDe.get(l.productoId) ?? [];
    const ids = trae.map((c) => (c.sku ? idDe.get(c.sku) : undefined));
    if (trae.length === 0 || ids.some((id) => !id)) sumar(l.productoId, l.cantidad);
    else trae.forEach((c, i) => sumar(ids[i]!, c.und * l.cantidad));
  }
  return [...sale].map(([productoId, cantidad]) => ({ productoId, cantidad }));
}

/**
 * En la Caja se vende un solo Tú y Yo, pero el stock sigue contado por surtido y tradicional: al vender sale del
 * surtido y, si no alcanza, del otro. Así el total siempre calza y ninguno queda bajo cero mientras haya del otro.
 */
export async function repartirTuyYo(db: Cliente, ubicacionId: string, lineas: Linea[]): Promise<Linea[]> {
  const bases = await db.producto.findMany({ where: { sku: { in: SKUS_TUYYO }, id: { in: lineas.map((l) => l.productoId) } }, select: { id: true } });
  if (bases.length === 0) return lineas;
  const g = grupoTuyYo(await db.producto.findMany({ where: CATALOGO_LOCAL, select: { id: true, nombre: true, sku: true, formato: true, seccion: true }, orderBy: { nombre: "asc" } }));
  if (!g || !bases.some((b) => b.id === g.base.id)) return lineas;
  const stock = await db.stock.findMany({ where: { ubicacionId, productoId: { in: g.sueltos.map((p) => p.id) } }, select: { productoId: true, cantidad: true } });
  const hay = g.sueltos.map((p) => ({ id: p.id, cantidad: stock.find((s) => s.productoId === p.id)?.cantidad ?? 0 }));
  return lineas.flatMap((l) => (l.productoId === g.base.id ? repartirSalida(hay, l.cantidad) : [l]));
}

/** Descuenta del stock lo vendido y deja el movimiento con la venta (así, al anular, vuelve). */
export async function descontarVenta(db: Cliente, v: { ventaId: string; ubicacionId: string; lineas: Linea[]; fecha?: Date }) {
  for (const s of await salidasDeStock(db, v.lineas)) {
    await db.stock.upsert({
      where: { productoId_ubicacionId: { productoId: s.productoId, ubicacionId: v.ubicacionId } },
      update: { cantidad: { decrement: s.cantidad } },
      create: { productoId: s.productoId, ubicacionId: v.ubicacionId, cantidad: -s.cantidad },
    });
    await db.movimientoStock.create({
      data: {
        productoId: s.productoId, tipo: "venta", ubicacionOrigenId: v.ubicacionId, cantidad: s.cantidad,
        referencia: v.ventaId, ...(v.fecha ? { fecha: v.fecha } : {}),
      },
    });
  }
}

/** Cuántas promos se pueden armar con el stock de lo que trae (null si no es promo o falta un producto). */
export function promosQueAlcanzan(componentesPromo: string | null, stockPorSku: Map<string, number>): number | null {
  const trae = leerComponentes(componentesPromo);
  if (trae.length === 0) return null;
  let n = Infinity;
  for (const c of trae) {
    if (!c.sku || !stockPorSku.has(c.sku)) return null;
    n = Math.min(n, Math.floor(stockPorSku.get(c.sku)! / c.und));
  }
  return Math.max(0, n);
}

/** Aparta para el fondo lo que deja un pedido (una sola vez por venta). */
export async function aportarAlFondo(db: Cliente, a: { ventaId: string; concepto: string; fecha?: Date }) {
  const { fondoPedido } = await leerAjuste(db);
  if (fondoPedido <= 0) return;
  await db.movimientoFondo.upsert({
    where: { ventaId: a.ventaId },
    update: {},
    create: { tipo: "aporte", monto: fondoPedido, concepto: a.concepto, ventaId: a.ventaId, ...(a.fecha ? { fecha: a.fecha } : {}) },
  });
}

/**
 * Se anuló una venta que venía de un pedido: el pedido vuelve a "listo" y por cobrar,
 * para poder cobrarlo bien. Si se había pagado en línea, sigue pagado.
 */
export async function reabrirPedido(db: Cliente, pedidoId: string | null) {
  if (!pedidoId) return;
  const p = await db.pedido.findUnique({ where: { id: pedidoId }, select: { pagoRef: true, estado: true } });
  if (!p) return;
  await db.pedido.update({
    where: { id: pedidoId },
    data: { pagado: Boolean(p.pagoRef), ...(p.estado === "entregado" ? { estado: "listo" } : {}) },
  });
}
