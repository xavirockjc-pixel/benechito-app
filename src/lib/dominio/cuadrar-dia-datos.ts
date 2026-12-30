import "server-only";
import { prisma } from "@/lib/prisma";
import { cajasParaAgregar } from "@/app/caja/falto/cajas";
import { SE_VE_EN_CAJA, escalerasCaja } from "./catalogo-caja";
import { nombreCorto } from "./compras-local-datos";
import { resumenCajaLocal } from "./caja-local-resumen";
import { fotoDeCaja, fotoProducto } from "./fotos-producto";
import { seccionDe } from "./secciones-local";
import { grupoTuyYo, juntarTuyYo } from "./tuyyo-caja";
import { separar, type Apunte, type VentaDia } from "./cuadrar-dia";
import { interpretarVenta } from "./voz-local";

export type ProdCuadre = {
  id: string; nombre: string; seccion: string; promo: boolean; foto: { src: string; recorte: boolean; fondo: string } | null;
  escalera: { desde: number; precio: number }[];
  /** Lo que debería quedar según la app, y si alguna vez se contó (sin eso no se puede comparar). */
  queda: number; contado: boolean;
};
const DIAS_ESTUDIO = 30, EN_PANTALLA = 6;

/** Los productos de la Caja con un solo Tú y Yo, y a cuál corresponde cada uno de los que lleva dentro. */
export async function productosCuadre() {
  const sala = (await prisma.ubicacion.findFirst({ where: { tipo: "sala" } })) ?? (await prisma.ubicacion.findFirst());
  const [prods, precios, stock] = await Promise.all([
    prisma.producto.findMany({ where: SE_VE_EN_CAJA, orderBy: { nombre: "asc" } }),
    prisma.precioProducto.findMany({ include: { lista: { select: { canal: true } } } }),
    sala ? prisma.stock.findMany({ where: { ubicacionId: sala.id } }) : Promise.resolve([]),
  ]);
  const g = grupoTuyYo(prods), stockDe = new Map(stock.map((s) => [s.productoId, s])), escaleraDe = escalerasCaja(precios);
  const canon = (id: string) => (g && (g.sueltos.some((p) => p.id === id) || g.otros.some((p) => p.id === id)) ? g.base.id : id);
  const dentro = (id: string) => (g && id === g.base.id ? g.sueltos.map((p) => p.id) : [id]);
  const productos: ProdCuadre[] = juntarTuyYo(prods, new Map()).prods.map((p) => {
    const ids = dentro(p.id), nombre = p.seccion === "promo" ? p.nombre : nombreCorto(p.nombre, p.formato);
    return {
      id: p.id, nombre, seccion: seccionDe(p), promo: p.seccion === "promo", foto: fotoProducto(nombre, fotoDeCaja(p)),
      escalera: escaleraDe(p).map((e) => ({ desde: e.desde, precio: e.precio })),
      queda: ids.reduce((s, id) => s + (stockDe.get(id)?.cantidad ?? 0), 0), contado: ids.some((id) => stockDe.get(id)?.contadoEn),
    };
  });
  return { productos, canon, dentro, stockDe, salaId: sala?.id ?? null };
}

/** Lo que más veces se vende en el local en el último mes: cuenta ventas, no unidades, para que una de 100 no mande. */
export async function loMasVendido(productos: ProdCuadre[], canon: (id: string) => string, cuantos = EN_PANTALLA): Promise<string[]> {
  const filas = await prisma.ventaItem.groupBy({
    by: ["productoId"], where: { productoId: { not: null }, venta: { canal: "local", fecha: { gte: new Date(Date.now() - DIAS_ESTUDIO * 86_400_000) } } }, _count: { _all: true },
  });
  const veces = new Map<string, number>();
  for (const f of filas) { const id = canon(f.productoId!); veces.set(id, (veces.get(id) ?? 0) + f._count._all); }
  const orden = productos.filter((p) => !p.promo && p.escalera.length > 0).map((p) => ({ id: p.id, n: veces.get(p.id) ?? 0, helado: p.seccion === "helados" })).sort((a, b) => b.n - a.n || Number(b.helado) - Number(a.helado));
  return orden.slice(0, cuantos).map((x) => x.id);
}

const apunte = (a: { id: string; tipo: string; productoId: string | null; texto: string | null; hora: Date; noEs: string }): Apunte =>
  ({ id: a.id, tipo: a.tipo === "nota" ? "nota" : "raya", productoId: a.productoId, texto: a.texto, hora: a.hora.toISOString(), noEs: a.noEs.split(",").filter(Boolean) });

/** Lo apuntado que falta agregar, separado: lo de la caja abierta, lo de la última cerrada y lo que ya es de otros días. */
export async function apuntesPendientes(cajas?: Awaited<ReturnType<typeof cajasParaAgregar>>) {
  const [cs, todos] = await Promise.all([cajas ?? cajasParaAgregar(), prisma.apunteCaja.findMany({ where: { estado: "pendiente" }, orderBy: { hora: "asc" }, take: 500 })]);
  const abierta = cs.find((c) => !c.cierre), cerrada = cs.find((c) => c.cierre), de = new Map<string, Apunte[]>(cs.map((c) => [c.id, []]));
  const viejos: string[] = [];
  for (const a of todos) {
    // Después del último cierre es de la caja de hoy, aunque se haya apuntado antes de abrirla.
    const caja = cerrada && a.hora <= cerrada.cierre! ? (a.hora >= cerrada.apertura ? cerrada : null) : a.hora.getTime() > Date.now() - 2 * 86_400_000 ? abierta : null;
    if (caja) de.get(caja.id)!.push(apunte(a)); else if (!abierta && (!cerrada || a.hora > cerrada.cierre!)) continue; else viejos.push(a.id);
  }
  return { de, viejos };
}

export async function ventasDelDia(cajaId: string, canon: (id: string) => string) {
  const [ventas, cambios] = await Promise.all([
    prisma.venta.findMany({ where: { sesionCajaId: cajaId }, include: { pagos: true, items: true, negocio: { select: { nombreNegocio: true } } }, orderBy: { fecha: "desc" } }),
    prisma.cambioPago.findMany(),
  ]);
  const usadas = await prisma.apunteCaja.findMany({ where: { ventaId: { in: ventas.map((v) => v.id) } }, select: { ventaId: true } });
  const dia: VentaDia[] = ventas.map((v) => {
    const cambio = cambios.find((c) => c.ventaId === v.id), medio = v.pagos[0]?.medio ?? "";
    return {
      id: v.id, hora: v.fecha.toISOString(), total: Number(v.total), medio: cambio?.medio ?? medio, ...(cambio ? { antes: medio } : {}),
      items: v.items.map((i) => ({ id: i.productoId ? canon(i.productoId) : null, nombre: i.nombre, n: i.cantidad })),
      faltaba: v.etiqueta === "faltaba", unPago: v.pagos.length === 1 && Number(v.pagos[0].monto) === Number(v.total),
    };
  });
  return { crudas: ventas, dia, usadas: usadas.map((x) => x.ventaId!) };
}

/** Lo apuntado de una caja que falta en las ventas. Si no hay nada apuntado, no lee las ventas. */
export async function apuntesQueFaltan(cajaId: string, apuntes: Apunte[], base?: Awaited<ReturnType<typeof productosCuadre>>): Promise<Apunte[]> {
  if (apuntes.length === 0) return [];
  const b = base ?? (await productosCuadre()), { dia, usadas } = await ventasDelDia(cajaId, b.canon);
  return separar(apuntes, dia, usadas, leer(b.productos)).faltan;
}
const leer = (productos: ProdCuadre[]) => (t: string) => interpretarVenta(t, productos).lineas.map((l) => ({ id: l.id, n: l.n })).filter((l) => l.n > 0);

/** Todo lo que necesita "Cuadrar el día" de una caja. */
export async function datosCuadre(cajaId?: string) {
  const cajas = await cajasParaAgregar(), caja = cajas.find((c) => c.id === cajaId) ?? cajas[0];
  if (!caja) return null;
  const base = await productosCuadre();
  const [{ crudas, dia, usadas }, movs, pend, top, iguales] = await Promise.all([
    ventasDelDia(caja.id, base.canon),
    prisma.movimientoCaja.findMany({ where: { sesionCajaId: caja.id } }),
    apuntesPendientes(cajas),
    loMasVendido(base.productos, base.canon),
    prisma.apunteCaja.findMany({ where: { estado: "repetido", hora: { gte: new Date(caja.apertura.getTime() - 3_600_000) } }, orderBy: { hora: "asc" } }),
  ]);
  const r = resumenCajaLocal(caja.sesion, crudas, movs);
  // Lo que salió por ventas de esta caja, contando lo que traen las promos.
  const salidas = await prisma.movimientoStock.findMany({ where: { tipo: "venta", referencia: { in: crudas.map((v) => v.id) } }, select: { productoId: true, cantidad: true } });
  const vendidos: Record<string, number> = {}, veces: Record<string, number> = {};
  for (const s of salidas) { const id = base.canon(s.productoId); vendidos[id] = (vendidos[id] ?? 0) + s.cantidad; veces[id] = (veces[id] ?? 0) + 1; }
  const { faltan, yaEstan } = separar(pend.de.get(caja.id) ?? [], dia, usadas, leer(base.productos));
  // Un cambio de pago marcado cuenta desde ya en el cuadre, aunque falte la clave.
  const mover = (m: string) => dia.reduce((s, v) => s + (v.antes ? (v.medio === m ? v.total : 0) - (v.antes === m ? v.total : 0) : 0), 0);
  return {
    caja: { id: caja.id, apertura: caja.apertura.toISOString(), cierre: caja.cierre?.toISOString() ?? null },
    cajas: cajas.map((c) => ({ id: c.id, apertura: c.apertura.toISOString(), cierre: c.cierre?.toISOString() ?? null })),
    plata: { fondo: r.fondo, ingresos: r.ingresos, egresos: r.egresos, efectivo: r.efectivoVentas + mover("efectivo"), debito: r.debito + mover("debito"), transferencia: r.transferencia + mover("transferencia"), esperado: r.esperado + mover("efectivo"), total: r.totalVentas },
    ventas: dia, productos: base.productos, top, vendidos, veces, cambios: dia.filter((v) => v.antes).length,
    apuntes: faltan, yaEstan,
    iguales: iguales.filter((a) => a.ventaId && dia.some((v) => v.id === a.ventaId)).map((a) => ({ ...apunte(a), ventaId: a.ventaId! })),
  };
}
export type DatosCuadre = NonNullable<Awaited<ReturnType<typeof datosCuadre>>>;

