// PedidosYa con base de datos: lee las condiciones, junta ventas y pagos, y arma la
// comparación con la página propia. La lógica de cálculo está en pedidosya.ts.

import { SIN_ENTREGAR } from "@/lib/dominio/pedidos";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { leerComponentes } from "@/lib/sabores-eleccion";
import { esParticular } from "./pedidosOnline";
import {
  CANAL_PEDIDOSYA, MEDIO_PEDIDOSYA, POR_LIQUIDAR,
  costoParaLocal, cuadrarPago, desglosar, diaISO, esFrecuencia, periodoDe, porcentajeDe, repartirPago,
  type Acuerdo, type Frecuencia, type ProductoCosto, type Tramo,
} from "./pedidosya";

type Cliente = Prisma.TransactionClient | typeof prisma;
const num = (v: unknown) => Number(v ?? 0) || 0;
const numONull = (v: unknown) => (v == null ? null : Number(v));

export type AjustePedidosYa = Acuerdo & {
  frecuencia: Frecuencia;
  /** Fondo para vender más: se aparta por pedido como referencia, en los dos lados. */
  fondoPedido: number;
};

export async function leerAjuste(db: Cliente = prisma): Promise<AjustePedidosYa> {
  const a = await db.ajustePedidosYa.findUnique({ where: { id: "unico" } });
  return {
    inicio: a?.inicio ?? null,
    pctInicial: numONull(a?.pctInicial),
    meses: a?.meses ?? null,
    pctDespues: numONull(a?.pctDespues),
    masIva: a?.masIva ?? false,
    cobroFijo: a?.cobroFijo ?? 0,
    fondoPedido: a?.fondoPedido ?? 0,
    frecuencia: a && esFrecuencia(a.frecuencia) ? a.frecuencia : "semanal",
  };
}

/* -------------------------------------- Ventas -------------------------------------- */

const conVenta = {
  venta: {
    select: {
      id: true, total: true, fecha: true,
      items: { select: { productoId: true, nombre: true, cantidad: true } },
    },
  },
} as const;

type Fila = Prisma.VentaPedidosYaGetPayload<{ include: typeof conVenta }>;

export type VentaPY = {
  ventaId: string; numero: string | null; fecha: Date; total: number; pct: number | null;
  /** Lo que cobran y lo que queda (null si falta el porcentaje). */
  cobran: number | null; queda: number | null;
  detalle: string; pagada: boolean; anotadoPor: string | null;
  items: { productoId: string | null; nombre: string; cantidad: number }[];
};

function aVenta(f: Fila): VentaPY {
  const total = num(f.venta.total);
  const pct = numONull(f.pct);
  const d = pct == null ? null : desglosar(total, pct, f.masIva, f.cobroFijo);
  return {
    ventaId: f.ventaId, numero: f.numero, fecha: f.venta.fecha, total, pct,
    cobran: d?.cobran ?? null, queda: d?.queda ?? null,
    detalle: f.venta.items.map((i) => `${i.cantidad}x ${i.nombre}`).join(", "),
    pagada: f.pagoId != null, anotadoPor: f.anotadoPor, items: f.venta.items,
  };
}

/** Últimas ventas anotadas (para la lista bajo el formulario). */
export async function ultimasVentas(cuantas = 15): Promise<VentaPY[]> {
  const filas = await prisma.ventaPedidosYa.findMany({ orderBy: { venta: { fecha: "desc" } }, take: cuantas, include: conVenta });
  return filas.map(aVenta);
}

/* --------------------------------------- Pagos --------------------------------------- */

export type Totales = { n: number; vendido: number; cobran: number | null; esperado: number | null };

function totales(ventas: VentaPY[], otrosCobros = 0): Totales {
  const vendido = ventas.reduce((s, v) => s + v.total, 0);
  const cobran = ventas.some((v) => v.cobran == null) ? null : ventas.reduce((s, v) => s + (v.cobran ?? 0), 0) + otrosCobros;
  return { n: ventas.length, vendido, cobran, esperado: cobran == null ? null : vendido - cobran };
}

export type PeriodoPendiente = Totales & { desde: Date; hasta: Date; terminado: boolean };
export type PagoPY = Totales & {
  id: string; desde: Date; hasta: Date; fecha: Date; llego: number; otrosCobros: number; notas: string | null;
  cuadre: ReturnType<typeof cuadrarPago> | null;
};

/** Lo que PedidosYa todavía no paga (agrupado por período) y los pagos ya anotados. */
export async function pagosPedidosYa(): Promise<{ pendientes: PeriodoPendiente[]; pagos: PagoPY[]; porPagar: number | null; faltante: number }> {
  const [ajuste, sinPago, pagosDb] = await Promise.all([
    leerAjuste(),
    prisma.ventaPedidosYa.findMany({ where: { pagoId: null }, orderBy: { venta: { fecha: "asc" } }, include: conVenta }),
    prisma.pagoPedidosYa.findMany({ orderBy: { desde: "desc" }, take: 60, include: { ventas: { include: conVenta } } }),
  ]);
  const hoy = diaISO(new Date());
  const grupos = new Map<string, { desde: Date; hasta: Date; ventas: VentaPY[] }>();
  for (const f of sinPago) {
    const p = periodoDe(f.venta.fecha, ajuste.frecuencia);
    const k = diaISO(p.desde);
    const g = grupos.get(k) ?? { ...p, ventas: [] };
    g.ventas.push(aVenta(f));
    grupos.set(k, g);
  }
  const pendientes = [...grupos.values()].map((g) => ({ desde: g.desde, hasta: g.hasta, terminado: diaISO(g.hasta) < hoy, ...totales(g.ventas) }));
  const pagos = pagosDb.map((p) => {
    const t = totales(p.ventas.map(aVenta), p.otrosCobros);
    return {
      id: p.id, desde: p.desde, hasta: p.hasta, fecha: p.fecha, llego: p.monto, otrosCobros: p.otrosCobros, notas: p.notas, ...t,
      cuadre: t.esperado == null ? null : cuadrarPago(t.esperado, p.monto),
    };
  });
  return {
    pendientes, pagos,
    porPagar: pendientes.some((p) => p.esperado == null) ? null : pendientes.reduce((s, p) => s + (p.esperado ?? 0), 0),
    faltante: pagos.reduce((s, p) => s + (p.cuadre?.estado === "falta" ? -p.cuadre.dif : 0), 0),
  };
}

/**
 * Lleva un pago a Ventas y Finanzas: marca lo cobrado de cada venta y anota como gasto lo
 * que se quedó PedidosYa. Se puede llamar las veces que haga falta (rehace lo anterior).
 */
export async function aplicarPago(db: Prisma.TransactionClient, pagoId: string) {
  const pago = await db.pagoPedidosYa.findUnique({ where: { id: pagoId }, include: { ventas: { include: conVenta } } });
  if (!pago) return;
  const ventas = pago.ventas.map(aVenta).sort((a, b) => a.fecha.getTime() - b.fecha.getTime());
  const t = totales(ventas, pago.otrosCobros);
  // Sin porcentaje no se sabe cuánto debía llegar: se toma lo que llegó como correcto.
  const cobran = t.cobran ?? Math.max(0, t.vendido - pago.monto);
  const { abonos, gasto } = repartirPago(ventas.map((v) => ({ id: v.ventaId, total: v.total })), cobran, pago.monto);

  await deshacerPago(db, ventas.map((v) => v.ventaId), pago.gastoId);
  if (abonos.length > 0) {
    await db.pago.createMany({ data: abonos.map((a) => ({ ventaId: a.id, medio: MEDIO_PEDIDOSYA, monto: a.monto, fecha: pago.fecha })) });
    const completas = abonos.filter((a) => a.monto >= (ventas.find((v) => v.ventaId === a.id)?.total ?? 0)).map((a) => a.id);
    await db.venta.updateMany({ where: { id: { in: completas } }, data: { estadoPago: "pagado" } });
  }
  const g = gasto > 0
    ? await db.gasto.create({
        data: { concepto: `PedidosYa: comisión y cobros (${diaISO(pago.desde)} al ${diaISO(pago.hasta)})`, monto: gasto, categoria: "comisiones", fecha: pago.fecha, origen: CANAL_PEDIDOSYA },
      })
    : null;
  await db.pagoPedidosYa.update({ where: { id: pagoId }, data: { gastoId: g?.id ?? null } });
}

/** Quita de Ventas y Finanzas lo que había dejado un pago. */
export async function deshacerPago(db: Prisma.TransactionClient, ventaIds: string[], gastoId: string | null) {
  await db.pago.deleteMany({ where: { ventaId: { in: ventaIds }, medio: MEDIO_PEDIDOSYA } });
  await db.venta.updateMany({ where: { id: { in: ventaIds } }, data: { estadoPago: POR_LIQUIDAR } });
  if (gastoId) await db.gasto.deleteMany({ where: { id: gastoId } });
}

/** Porcentaje y condiciones que se guardan en una venta de esa fecha. */
export function condicionesDe(a: AjustePedidosYa, fecha: Date) {
  return { pct: porcentajeDe(a, fecha), masIva: a.masIva, cobroFijo: a.cobroFijo };
}

/* ---------------------------------- Productos y costo ---------------------------------- */

export type ProductoPY = { id: string; nombre: string; formato: string | null; linea: string; enTienda: boolean; precioPagina: number | null; costo: number | null; tramos: Tramo[]; esPromo: boolean };

/** Productos activos del local, con su precio en la página y lo que le cuestan al local. */
export async function productosPedidosYa(): Promise<ProductoPY[]> {
  return (await catalogoConCosto()).productos;
}

/** El catálogo y una función que da el costo unitario según cuánto se vendió. */
async function catalogoConCosto(): Promise<{ productos: ProductoPY[]; costoDe: (productoId: string, cantidad: number) => number | null }> {
  const [prods, listas] = await Promise.all([
    prisma.producto.findMany({
      // Lo del local, más lo de ruta que también se publica en la página (la bacha).
      where: { activo: true, OR: [{ seccion: { not: "ruta" } }, { publicarTienda: true }] },
      orderBy: { nombre: "asc" },
      select: { id: true, nombre: true, formato: true, sku: true, linea: true, tipo: true, seccion: true, costo: true, publicarTienda: true, componentesPromo: true, comprasLocal: { orderBy: { desde: "asc" }, select: { desde: true, precio: true } } },
    }),
    // Precio de la página para particulares: lista del local ("sala") y, para promos, la "web".
    prisma.listaPrecio.findMany({
      where: { activo: true, zona: null, canal: { in: ["sala", "web"] } },
      orderBy: { createdAt: "asc" },
      include: { precios: { orderBy: { cantidadMinima: "asc" }, select: { productoId: true, precio: true } } },
    }),
  ]);
  const precio = new Map<string, number>();
  for (const canal of ["sala", "web"]) {
    const lista = listas.find((l) => l.canal === canal);
    for (const p of lista?.precios ?? []) if (!precio.has(p.productoId)) precio.set(p.productoId, num(p.precio));
  }
  const costos = new Map<string, ProductoCosto>(prods.map((p) => [p.id, {
    id: p.id, sku: p.sku, tipo: p.tipo, costo: numONull(p.costo), tramos: p.comprasLocal.map((t) => ({ desde: t.desde, precio: num(t.precio) })), componentes: leerComponentes(p.componentesPromo),
  }]));
  const porSku = new Map([...costos.values()].filter((c) => c.sku).map((c) => [c.sku!, c]));
  const productos = prods.map((p) => {
    const c = costos.get(p.id)!;
    return {
      id: p.id, nombre: p.nombre, formato: p.formato, linea: p.linea, enTienda: p.publicarTienda, precioPagina: precio.get(p.id) || null,
      costo: costoParaLocal(c, porSku), tramos: c.tramos, esPromo: c.componentes.length > 0,
    };
  });
  return {
    productos,
    costoDe: (id, cantidad) => { const c = costos.get(id); return c ? costoParaLocal(c, porSku, cantidad) : null; },
  };
}

/* ------------------------------------- Comparación ------------------------------------- */

export type LadoComparacion = {
  pedidos: number; vendido: number;
  /** Lo que cobran por vender por ahí: comisión de PedidosYa, o la moto externa en la página. */
  descuentos: number | null;
  /** Fondo para vender más: un monto fijo por pedido, igual en los dos lados. */
  fondo: number;
  queda: number | null;
  costo: number | null;
  /** Lo que queda para el local. */
  ganancia: number | null;
};
export type Comparacion = {
  py: LadoComparacion; pagina: LadoComparacion;
  /** Las mismas ventas de PedidosYa con el segundo porcentaje (null si no aplica). */
  conDespues: { pct: number; queda: number; ganancia: number | null } | null;
  /** Productos vendidos a los que les falta el precio de compra del local. */
  sinCosto: string[];
  /** Pedidos de negocios en la página: van aparte porque PedidosYa vende a personas. */
  negocios: { pedidos: number; vendido: number };
  porEntregar: number;
};

/** PedidosYa contra la página propia, en las mismas fechas [desde, hasta). */
export async function compararConPagina(desde: Date, hasta: Date): Promise<Comparacion> {
  const [ajuste, filas, pedidos, { costoDe }] = await Promise.all([
    leerAjuste(),
    prisma.ventaPedidosYa.findMany({ where: { venta: { fecha: { gte: desde, lt: hasta } } }, include: conVenta }),
    prisma.pedido.findMany({
      where: { canal: "online", estado: { notIn: SIN_ENTREGAR }, createdAt: { gte: desde, lt: hasta } },
      select: {
        estado: true, costoReparto: true, negocio: { select: { tipoCliente: true } },
        items: { select: { productoId: true, cantidad: true, precioUnit: true, producto: { select: { nombre: true } } } },
      },
    }),
    catalogoConCosto(),
  ]);
  const sinCosto = new Set<string>();
  // Cada línea con su propia cantidad: el tramo depende de lo que se llevó en esa venta.
  const costear = (items: { productoId: string | null; nombre: string; cantidad: number }[]) => {
    let suma = 0, completo = true;
    for (const i of items) {
      const c = i.productoId ? costoDe(i.productoId, i.cantidad) : null;
      if (c == null) { completo = false; sinCosto.add(i.nombre); } else suma += c * i.cantidad;
    }
    return completo ? suma : null;
  };
  const lado = (pedidosN: number, vendido: number, descuentos: number | null, costo: number | null): LadoComparacion => {
    const fondo = pedidosN * ajuste.fondoPedido;
    const queda = descuentos == null ? null : vendido - descuentos - fondo;
    return { pedidos: pedidosN, vendido, descuentos, fondo, queda, costo, ganancia: queda == null || costo == null ? null : queda - costo };
  };

  // PedidosYa
  const ventas = filas.map(aVenta);
  const t = totales(ventas);
  const costoPY = costear(ventas.flatMap((v) => v.items));
  const py = lado(t.n, t.vendido, t.cobran, costoPY);
  const despues = ajuste.pctDespues;
  const conDespues = despues != null && ventas.length > 0
    ? (() => {
        const queda = ventas.reduce((s, v) => s + desglosar(v.total, despues, ajuste.masIva, ajuste.cobroFijo).queda, 0) - py.fondo;
        return { pct: despues, queda, ganancia: costoPY == null ? null : queda - costoPY };
      })()
    : null;

  // Página: solo pedidos entregados (los otros todavía pueden cambiar o borrarse).
  const entregado = (e: string) => e === "entregado" || e === "finalizado";
  const totalDe = (p: (typeof pedidos)[number]) => p.items.reduce((s, i) => s + num(i.precioUnit) * i.cantidad, 0);
  const personas = pedidos.filter((p) => esParticular(p.negocio?.tipoCliente));
  const suyos = personas.filter((p) => entregado(p.estado));
  const deNegocios = pedidos.filter((p) => !esParticular(p.negocio?.tipoCliente) && entregado(p.estado));
  const motos = suyos.reduce((s, p) => s + num(p.costoReparto), 0);
  const pagina = lado(
    suyos.length, suyos.reduce((s, p) => s + totalDe(p), 0), motos,
    costear(suyos.flatMap((p) => p.items.map((i) => ({ productoId: i.productoId, nombre: i.producto.nombre, cantidad: i.cantidad })))),
  );

  return {
    py, pagina, conDespues, sinCosto: [...sinCosto].sort(),
    negocios: { pedidos: deNegocios.length, vendido: deNegocios.reduce((s, p) => s + totalDe(p), 0) },
    porEntregar: personas.length - suyos.length,
  };
}
