import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ubicacionBodegaId, ubicacionProduccionId } from "./ubicaciones";
import { listaSabores } from "@/lib/sabores-eleccion";
import { POSTRE_LINEAS } from "./produccion";
import { pagoPorTurno } from "./pago-produccion";
import { fotoCorta } from "./fotos-producto";
import {
  BOLSA, FAMILIAS, LINEA_PALETAS, LINEA_TUYYO_AGUA, PACK_POSTRE, POR_ORDENAR, RESERVA, UNICOS, clasificar, cuadrar, familiaPorId, familiaPorLinea, norm, seccionBodega, SECCIONES_BODEGA,
  type FamiliaId, type Listas, type Tramos, type UnicoId,
} from "./bodega-familias";

/* Los stocks de Bodega son solo de la fábrica: nada de esto toca el local ni lo que muestra la página. */

/** Medianoche de hoy: el registro de Bodega parte solo cada día. */
export function hoyDesde() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }

const SKUS = FAMILIAS.map((f) => f.skuSurtido);
const NOMBRE_PACK = "Pack postres x16", NOMBRE_SUELTOS = "Postres sueltos", SKU_POSTRE = "HEL-postre-500-ml";
/** Los mismos helados con otro nombre (los de la lista de ruta): se muestran solo si alguien les anotó stock. */
const REPETIDOS = new Set(["prod_ruta_tuyyo", "prod_ruta_pal_leche", "prod_ruta_pal_agua", "prod_ruta_postre16"]);
/** El Tú y Yo de agua de la lista de ruta también es el mismo helado que el de fábrica. */
const repetido = (p: { id: string; nombre: string; seccion: string }) => REPETIDOS.has(p.id) || (p.seccion === "ruta" && /\btu y yo\b.*\bagua\b/.test(norm(p.nombre)));

const ORDEN: string[] = SECCIONES_BODEGA.map((s) => s.id);

type Db = Prisma.TransactionClient | typeof prisma;

export async function listasDeSabores(db: Db = prisma): Promise<Listas> {
  const ps = await db.producto.findMany({ where: { sku: { in: FAMILIAS.map((f) => f.skuSurtido) } }, select: { sku: true, saboresTienda: true } });
  const de = new Map(ps.map((p) => [p.sku, listaSabores(p.saboresTienda)]));
  return Object.fromEntries(FAMILIAS.map((f) => [f.id, de.get(f.skuSurtido) ?? []])) as Listas;
}

/* ------------------------------------ Stock ------------------------------------ */

export type ItemBodega = {
  id: string; nombre: string; porPack: number | null; cantidad: number; minimo: number; seccion: string; fotoUrl: string | null;
  entro: number; salio: number;
};

/** Lo que se cuenta en bolsas, packs o unidades. Las promos no son mercadería: no van. */
export async function productosBodega(bodegaId: string): Promise<ItemBodega[]> {
  const [ps, stock, movs] = await Promise.all([
    prisma.producto.findMany({ where: { activo: true, soloLocal: false, seccion: { not: "promo" } }, orderBy: { nombre: "asc" } }),
    prisma.stock.findMany({ where: { ubicacionId: bodegaId } }),
    prisma.movimientoBodega.findMany({ where: { zona: "bodega", clase: "producto", fecha: { gte: hoyDesde() } }, select: { refId: true, tipo: true, cantidad: true } }),
  ]);
  const de = new Map(stock.map((s) => [s.productoId, s.cantidad]));
  const suma = (id: string, tipos: string[]) => movs.filter((m) => m.refId === id && tipos.includes(m.tipo)).reduce((s, m) => s + Math.abs(m.cantidad), 0);
  const hayPack = ps.some((p) => p.nombre === NOMBRE_PACK);
  return ps
    .filter((p) => (de.get(p.id) ?? 0) !== 0 || !(repetido(p) || (hayPack && p.sku === SKU_POSTRE)))
    .map((p) => ({
      id: p.id, nombre: p.nombre === NOMBRE_PACK ? "Postres, pack de 16" : p.nombre, porPack: p.unidadesPack || null, cantidad: de.get(p.id) ?? 0, minimo: p.stockMinimo,
      seccion: seccionBodega(p.nombre, p.linea), fotoUrl: fotoCorta(p.id, p.fotoUrl), entro: suma(p.id, ["entrada", "mixto"]), salio: suma(p.id, ["salida", "merma"]),
    }))
    .sort((a, b) => ORDEN.indexOf(a.seccion) - ORDEN.indexOf(b.seccion) || a.nombre.localeCompare(b.nombre, "es"));
}

/** `cantidad` son los sellados y `reserva` los guardados sin sellar, los dos en helados. */
export type SaborBodega = { id: string; nombre: string; cantidad: number; reserva: number };
export type GrupoSabores = { familia: FamiliaId; nombre: string; surtidoId: string | null; surtido: string; bolsas: number; fotoUrl: string | null; sabores: SaborBodega[]; /** helados en bolsas sin sabor todavía */ porOrdenar: number };

/**
 * Los sabores por familia: los que tienen stock y los que se ofrecen en la página, aunque estén en cero.
 * El id de un sabor que nunca se ha anotado es "nuevo:<familia>:<nombre>"; se crea al contarlo.
 */
export async function saboresBodega(bodegaId: string) {
  const [listas, sabores, stock, surtidos, sinOrden] = await Promise.all([
    listasDeSabores(),
    prisma.sabor.findMany({ where: { activo: true, linea: { notIn: POSTRE_LINEAS } }, orderBy: { nombre: "asc" } }),
    prisma.stockSabor.findMany({ where: { ubicacionId: bodegaId } }),
    prisma.producto.findMany({ where: { sku: { in: SKUS } }, include: { stock: { where: { ubicacionId: bodegaId } } } }),
    prisma.stockSabor.findMany({ where: { ubicacionId: bodegaId, sabor: { OR: [{ nombre: POR_ORDENAR }, { nombre: { startsWith: RESERVA } }] } }, include: { sabor: { select: { linea: true, nombre: true } } } }),
  ]);
  const de = new Map(stock.map((s) => [s.saborId, s.cantidad]));
  const grupos: GrupoSabores[] = FAMILIAS.map((f) => {
    const p = surtidos.find((x) => x.sku === f.skuSurtido);
    const reservaDe = (nombre: string) => sinOrden.find((x) => x.sabor.linea === f.linea && norm(x.sabor.nombre) === norm(RESERVA + nombre))?.cantidad ?? 0;
    const propios = sabores.filter((s) => s.linea === f.linea && (clasificar(s, listas).destino === "sabor" || (de.get(s.id) ?? 0) !== 0)).map((s) => ({ id: s.id, nombre: s.nombre, cantidad: de.get(s.id) ?? 0, reserva: reservaDe(s.nombre) }));
    const ya = new Set(propios.map((s) => norm(s.nombre)));
    const faltan = listas[f.id].filter((n) => !ya.has(norm(n))).map((n) => ({ id: `nuevo:${f.id}:${n}`, nombre: n, cantidad: 0, reserva: 0 }));
    return {
      familia: f.id, nombre: f.nombre, surtidoId: p?.id ?? null, surtido: p?.nombre ?? "", bolsas: p?.stock[0]?.cantidad ?? 0, fotoUrl: p ? fotoCorta(p.id, p.fotoUrl) : null,
      porOrdenar: Math.max(0, sinOrden.find((x) => x.sabor.linea === f.linea && x.sabor.nombre === POR_ORDENAR)?.cantidad ?? 0),
      sabores: [...propios, ...faltan].sort((a, b) => b.cantidad + b.reserva - a.cantidad - a.reserva || a.nombre.localeCompare(b.nombre, "es")),
    };
  });
  // Paletas que se anotaron sin decir si son de leche o de agua, y lo que no es de ninguna familia.
  const porSeparar = sabores.filter((s) => s.linea === LINEA_PALETAS && (de.get(s.id) ?? 0) > 0).map((s) => ({ id: s.id, nombre: s.nombre, cantidad: de.get(s.id)! }));
  const otros = sabores.filter((s) => s.linea !== LINEA_PALETAS && !familiaPorLinea(s.linea) && (de.get(s.id) ?? 0) !== 0).map((s) => ({ id: s.id, nombre: s.nombre, cantidad: de.get(s.id)! }));
  return { grupos, porSeparar, otros };
}

/* ------------------------------ Llegó de Producción ------------------------------ */

/**
 * Lo que anotó Producción y falta recibir. El Tú y Yo y las paletas van juntos por familia ("fam"), porque
 * al fabricar no se sabe cuántos salen de cada sabor: `sabores` dice solo cuáles hicieron.
 */
export type Pendiente = {
  key: string; clase: "fam" | "unico" | "sab" | "prod" | "postre"; ids: string[]; nombre: string; unidades: number; familia: FamiliaId | null; sabores: string[]; fotoNombre: string;
  /** Los de un solo sabor: a qué producto entran. */ unico?: UnicoId; fotoUrl?: string | null;
};
const uno = (n: string) => n.replace("Paletas", "Paleta");

export async function pendientesDeProduccion(db: Db = prisma): Promise<Pendiente[]> {
  const prodUb = await ubicacionProduccionId();
  if (!prodUb) return [];
  const [listas, sab, prod] = await Promise.all([
    listasDeSabores(db),
    db.stockSabor.findMany({ where: { ubicacionId: prodUb, cantidad: { gt: 0 } }, include: { sabor: { select: { nombre: true, linea: true } } }, orderBy: { id: "asc" } }),
    db.stock.findMany({ where: { ubicacionId: prodUb, cantidad: { gt: 0 } }, include: { producto: { select: { nombre: true } } } }),
  ]);
  const filas = new Map<string, Pendiente>();
  const juntar = (key: string, n: number, id: string, base: Omit<Pendiente, "key" | "ids" | "unidades">) => {
    const f = filas.get(key) ?? { key, ids: [], unidades: 0, ...base };
    f.ids.push(id); f.unidades += n; filas.set(key, f);
  };
  for (const s of sab) {
    const { nombre, linea } = s.sabor;
    if (POSTRE_LINEAS.includes(linea)) { juntar("postre", s.cantidad, s.saborId, { clase: "postre", nombre: "Postres", familia: null, sabores: [], fotoNombre: "Postre" }); continue; }
    const c = clasificar(s.sabor, listas), f = c.familia ? familiaPorId(c.familia)! : null;
    if (c.destino === "otro") juntar(`sab:${s.saborId}`, s.cantidad, s.saborId, { clase: "sab", nombre, familia: null, sabores: [], fotoNombre: nombre });
    else if (c.destino === "unico") { const u = c.unico!; juntar(`unico:${u}`, s.cantidad, s.saborId, { clase: "unico", nombre: UNICOS[u].nombre, familia: "tuyyo", sabores: [], fotoNombre: UNICOS[u].nombre, unico: u }); }
    else juntar(`fam:${f?.id ?? "?"}`, s.cantidad, s.saborId, { clase: "fam", nombre: f?.nombre ?? "Paletas", familia: f?.id ?? null, sabores: [], fotoNombre: f ? uno(f.nombre) : "Paleta de leche" });
  }
  for (const s of prod) juntar(`prod:${s.productoId}`, s.cantidad, s.productoId, { clase: "prod", nombre: s.producto.nombre, familia: null, sabores: [], fotoNombre: s.producto.nombre });
  const unicos = [...filas.values()].filter((f) => f.unico);
  if (unicos.length) {
    const fotos = await db.producto.findMany({ where: { sku: { in: unicos.map((f) => UNICOS[f.unico!].sku) } }, select: { id: true, sku: true, fotoUrl: true } });
    for (const f of unicos) { const p = fotos.find((x) => x.sku === UNICOS[f.unico!].sku); f.fotoUrl = p ? fotoCorta(p.id, p.fotoUrl) : null; }
  }
  for (const f of filas.values()) if (f.clase === "fam") f.sabores = await saboresHechos(db, prodUb, f.ids, f.unidades);
  const orden = ["fam", "unico", "postre", "sab", "prod"];
  return [...filas.values()].sort((a, b) => orden.indexOf(a.clase) - orden.indexOf(b.clase) || a.nombre.localeCompare(b.nombre, "es"));
}

/** Producción deja escrito qué sabores hizo ("Frutilla, Menta (tuyyo)"): se leen los registros que suman lo pendiente. */
async function saboresHechos(db: Db, prodUb: string, ids: string[], unidades: number): Promise<string[]> {
  const movs = await db.movimientoBodega.findMany({ where: { zona: "produccion", tipo: "entrada", clase: "sabor", ubicacionId: prodUb, refId: { in: ids } }, orderBy: { fecha: "desc" }, take: 60, select: { nombre: true, cantidad: true } });
  const nombres = new Map<string, string>();
  let suma = 0;
  for (const m of movs) {
    if (suma >= unidades) break;
    suma += m.cantidad;
    for (const n of m.nombre.replace(/\s*\([^)]*\)\s*$/, "").replace(/^Ajuste cierre · /, "").split(",")) {
      const t = n.trim();
      if (t && !/^(sin separar|surtid|mixt)/i.test(t)) nombres.set(norm(t), t);
    }
  }
  return [...nombres.values()];
}
/** Cuántas cosas se pueden recibir ya. */
export async function cuantosPorRecibir(): Promise<number> { return (await pendientesDeProduccion()).length; }

/* ------------------------------------ Mover ------------------------------------ */

export type Quien = { sub?: string; nombre?: string } | null;
export class AvisoBodega extends Error {}
export type Resultado = { ok: true } | { ok: false; error: string };

const firma = (q: Quien) => ({ usuarioId: q?.sub ?? null, nombreUsuario: q?.nombre ?? null });
const entero = (n: unknown) => (Number.isInteger(n) && (n as number) > 0 && (n as number) <= 1_000_000 ? (n as number) : 0);

async function hacer(f: (tx: Prisma.TransactionClient) => Promise<void>): Promise<Resultado> {
  try { await prisma.$transaction(f, { timeout: 20_000 }); return { ok: true }; }
  catch (e) { if (e instanceof AvisoBodega) return { ok: false, error: e.message }; throw e; }
}
async function sumarProducto(tx: Prisma.TransactionClient, productoId: string, ubicacionId: string, n: number) {
  await tx.stock.upsert({ where: { productoId_ubicacionId: { productoId, ubicacionId } }, update: { cantidad: { increment: n } }, create: { productoId, ubicacionId, cantidad: n } });
}
async function sumarSabor(tx: Prisma.TransactionClient, saborId: string, ubicacionId: string, n: number) {
  await tx.stockSabor.upsert({ where: { saborId_ubicacionId: { saborId, ubicacionId } }, update: { cantidad: { increment: n } }, create: { saborId, ubicacionId, cantidad: n } });
}
/** El sabor con que se cuenta en Bodega: el de su familia. Si no está, se crea. */
async function saborDe(tx: Prisma.TransactionClient, familia: FamiliaId, nombre: string): Promise<{ id: string; nombre: string }> {
  const linea = familiaPorId(familia)!.linea, limpio = nombre.trim().slice(0, 60);
  const ya = (await tx.sabor.findMany({ where: { linea }, select: { id: true, nombre: true, activo: true } })).find((s) => norm(s.nombre) === norm(limpio));
  if (ya) { if (!ya.activo) await tx.sabor.update({ where: { id: ya.id }, data: { activo: true } }); return ya; }
  return tx.sabor.create({ data: { nombre: limpio.charAt(0).toUpperCase() + limpio.slice(1), linea, seccion: "helado" }, select: { id: true, nombre: true } });
}
/** "id", "nuevo:<familia>:<nombre>", "reserva:<cualquiera de los dos>" u "orden:<familia>". */
async function saborPorId(tx: Prisma.TransactionClient, id: string): Promise<{ id: string; nombre: string; linea?: string }> {
  if (id.startsWith("reserva:")) return cuentaReserva(tx, await saborPorId(tx, id.slice(8)));
  const orden = familiaPorId(id.replace(/^orden:/, ""));
  if (id.startsWith("orden:") && orden) return { ...(await cuentaPorOrdenar(tx, orden.id)), nombre: `${orden.nombre} por ordenar`, linea: orden.linea };
  const nuevo = /^nuevo:(tuyyo|leche|agua):(.+)$/.exec(id);
  if (nuevo) return { ...(await saborDe(tx, nuevo[1] as FamiliaId, nuevo[2])), linea: familiaPorId(nuevo[1])!.linea };
  const s = await tx.sabor.findUnique({ where: { id }, select: { id: true, nombre: true, linea: true } });
  if (!s) throw new AvisoBodega("Ese sabor ya no está.");
  return s;
}
/** La reserva sin sellar de un sabor. */
async function cuentaReserva(tx: Prisma.TransactionClient, s: { id: string; nombre: string }) {
  const { linea } = await tx.sabor.findUniqueOrThrow({ where: { id: s.id }, select: { linea: true } }), nombre = RESERVA + s.nombre;
  const c = (await tx.sabor.findFirst({ where: { nombre, linea }, select: { id: true } })) ?? (await tx.sabor.create({ data: { nombre, linea, seccion: "helado", activo: false }, select: { id: true } }));
  return { id: c.id, nombre: `${s.nombre}, de reserva`, linea };
}
async function productoPorSku(tx: Prisma.TransactionClient, sku: string, nombre: string) {
  const p = await tx.producto.findUnique({ where: { sku }, select: { id: true, nombre: true } });
  if (!p) throw new AvisoBodega(`Falta crear el producto de ${nombre} en el panel.`);
  return p;
}
const productoDeFamilia = (tx: Prisma.TransactionClient, familia: FamiliaId) => { const f = familiaPorId(familia)!; return productoPorSku(tx, f.skuSurtido, f.nombre); };
/** Los postres se guardan en bodega en packs de 16 y sueltos. Si no están, se crean. */
export async function productosDePostre(db: Db = prisma) {
  const de = async (nombre: string, unidadesPack: number | null) =>
    (await db.producto.findFirst({ where: { nombre }, select: { id: true, nombre: true } })) ??
    (await db.producto.create({ data: { nombre, linea: "postres_500", tipo: "propio", seccion: "propio", unidadesPack }, select: { id: true, nombre: true } }));
  return { pack: await de(NOMBRE_PACK, PACK_POSTRE), sueltos: await de(NOMBRE_SUELTOS, null) };
}

/** Baja del stock solo si alcanza: así dos toques seguidos no descuentan dos veces ni queda bajo cero. */
async function bajarSabor(tx: Prisma.TransactionClient, saborId: string, ubicacionId: string, n: number) {
  return (await tx.stockSabor.updateMany({ where: { saborId, ubicacionId, cantidad: { gte: n } }, data: { cantidad: { decrement: n } } })).count === 1;
}
async function bajarProducto(tx: Prisma.TransactionClient, productoId: string, ubicacionId: string, n: number) {
  return (await tx.stock.updateMany({ where: { productoId, ubicacionId, cantidad: { gte: n } }, data: { cantidad: { decrement: n } } })).count === 1;
}

/** La cuenta "por ordenar" de una familia. */
async function cuentaPorOrdenar(tx: Prisma.TransactionClient, familia: FamiliaId) {
  const linea = familiaPorId(familia)!.linea;
  return (await tx.sabor.findFirst({ where: { nombre: POR_ORDENAR, linea }, select: { id: true } })) ?? (await tx.sabor.create({ data: { nombre: POR_ORDENAR, linea, seccion: "helado", activo: false }, select: { id: true } }));
}

/**
 * Lo contado de cada cosa, en unidades. `vistas` es lo que mostraba la pantalla: si cambió, se avisa.
 * Con `todo`, lo que faltó o sobró queda anotado como diferencia; si no, lo que falta sigue pendiente.
 */
export type Llegada = { key: string; unidades: number; vistas: number; todo: boolean; familia?: FamiliaId | null };

/**
 * Recibe de Producción lo que la persona contó. El Tú y Yo y las paletas entran por su total, a "por
 * ordenar": un helado se suma a un sabor o a las surtidas recién al ordenarlo, nunca aquí.
 */
export async function recibirProduccion(items: Llegada[], quien: Quien): Promise<Resultado> {
  const [bod, prodUb] = [await ubicacionBodegaId(), await ubicacionProduccionId()];
  if (!bod || !prodUb) return { ok: false, error: "Falta crear la bodega en el panel." };
  const lista = items.filter((i) => Number.isInteger(i.unidades) && i.unidades >= 0 && i.unidades <= 1_000_000 && (i.unidades > 0 || i.todo));
  if (lista.length === 0) return { ok: false, error: "No hay nada que recibir." };
  const cambio = "Eso ya cambió. Revisa las cantidades de nuevo.";
  return hacer(async (tx) => {
    const pendientes = await pendientesDeProduccion(tx);
    for (const it of lista) {
      const p = pendientes.find((x) => x.key === it.key);
      if (!p || p.unidades !== it.vistas) throw new AvisoBodega(cambio);
      const familia = p.familia ?? (it.familia === "leche" || it.familia === "agua" ? it.familia : null);
      if (p.clase === "fam" && !familia) throw new AvisoBodega("¿Las paletas son de leche o de agua?");
      const cierra = it.todo || it.unidades >= p.unidades, dif = cierra ? it.unidades - p.unidades : 0;
      // Baja de Producción: todo si se cierra, o solo lo que llegó.
      let bajan = cierra ? p.unidades : it.unidades;
      for (const id of p.ids) {
        if (bajan <= 0) break;
        const hay = p.clase === "prod" ? p.unidades : (await tx.stockSabor.findUnique({ where: { saborId_ubicacionId: { saborId: id, ubicacionId: prodUb } } }))?.cantidad ?? 0;
        const n = Math.min(bajan, hay);
        if (n > 0 && !(p.clase === "prod" ? await bajarProducto(tx, id, prodUb, n) : await bajarSabor(tx, id, prodUb, n))) throw new AvisoBodega(cambio);
        bajan -= n;
      }
      if (bajan > 0) throw new AvisoBodega(cambio);
      const anotar = (clase: "sabor" | "producto", refId: string, nombre: string, cantidad: number, detalle = "Recibido de producción", tipo = "entrada", motivo = "produccion") =>
        tx.movimientoBodega.create({ data: { zona: "bodega", ubicacionId: bod, tipo, motivo, clase, refId, nombre, cantidad, detalle, ...firma(quien) } });
      let cuenta: { clase: "sabor" | "producto"; id: string; nombre: string; u: number };
      if (p.clase === "fam") {
        const c = await cuentaPorOrdenar(tx, familia!), nombre = `${familiaPorId(familia!)!.nombre} por ordenar`;
        if (it.unidades) { await sumarSabor(tx, c.id, bod, it.unidades); await anotar("sabor", c.id, nombre, it.unidades, p.sabores.join(", ") || "Recibido de producción"); }
        cuenta = { clase: "sabor", id: c.id, nombre, u: 1 };
      } else if (p.clase === "unico") {
        if (it.unidades % BOLSA) throw new AvisoBodega(`${p.nombre}: se recibe en bolsas de ${BOLSA}.`);
        const x = UNICOS[p.unico!], d = await productoPorSku(tx, x.sku, x.nombre);
        if (it.unidades) { await sumarProducto(tx, d.id, bod, it.unidades / BOLSA); await anotar("producto", d.id, d.nombre, it.unidades / BOLSA); }
        cuenta = { clase: "producto", id: d.id, nombre: d.nombre, u: BOLSA };
      } else if (p.clase === "postre") {
        const { pack, sueltos } = await productosDePostre(tx), packs = Math.floor(it.unidades / PACK_POSTRE), resto = it.unidades % PACK_POSTRE;
        if (packs) { await sumarProducto(tx, pack.id, bod, packs); await anotar("producto", pack.id, pack.nombre, packs, `Recibido de producción (${packs * PACK_POSTRE} u.)`); }
        if (resto) { await sumarProducto(tx, sueltos.id, bod, resto); await anotar("producto", sueltos.id, sueltos.nombre, resto); }
        cuenta = { clase: "producto", id: sueltos.id, nombre: sueltos.nombre, u: 1 };
      } else {
        const clase = p.clase === "prod" ? "producto" : "sabor", id = p.ids[0];
        if (it.unidades) { await (clase === "producto" ? sumarProducto : sumarSabor)(tx, id, bod, it.unidades); await anotar(clase, id, p.nombre, it.unidades); }
        cuenta = { clase, id, nombre: p.nombre, u: 1 };
      }
      if (dif) await anotar(cuenta.clase, cuenta.id, cuenta.nombre, Math.trunc(dif / cuenta.u) || Math.sign(dif), `Producción anotó ${p.unidades} y llegaron ${it.unidades}`, "ajuste", "recepcion");
    }
  });
}

/** Una paleta que quedó anotada sin decir si es de leche o de agua pasa a su familia. No cambia cuántas hay. */
export async function separarPaleta(saborId: string, familia: FamiliaId): Promise<Resultado> {
  const bod = await ubicacionBodegaId();
  if (!bod || (familia !== "leche" && familia !== "agua")) return { ok: false, error: "Elige leche o agua." };
  return hacer(async (tx) => {
    const s = await tx.stockSabor.findUnique({ where: { saborId_ubicacionId: { saborId, ubicacionId: bod } }, include: { sabor: { select: { nombre: true, linea: true } } } });
    if (!s || s.sabor.linea !== LINEA_PALETAS || s.cantidad <= 0) return;
    if (!(await bajarSabor(tx, saborId, bod, s.cantidad))) throw new AvisoBodega("Eso ya cambió. Prueba de nuevo.");
    const d = await saborDe(tx, familia, s.sabor.nombre);
    await sumarSabor(tx, d.id, bod, s.cantidad);
  });
}

/** Lo que falta ordenar de una familia y qué sabores traía, para proponer lo apartado. */
export async function loteDe(familia: FamiliaId): Promise<string[]> {
  const bod = await ubicacionBodegaId(), linea = familiaPorId(familia)?.linea;
  const c = bod && linea ? await prisma.sabor.findFirst({ where: { nombre: POR_ORDENAR, linea }, include: { stock: { where: { ubicacionId: bod } } } }) : null;
  const quedan = c?.stock[0]?.cantidad ?? 0;
  if (!c || quedan <= 0) return [];
  const llegadas = await prisma.movimientoBodega.findMany({ where: { zona: "bodega", tipo: "entrada", motivo: "produccion", refId: c.id }, orderBy: { fecha: "desc" }, take: 20, select: { cantidad: true, detalle: true } });
  const nombres = new Map<string, string>();
  let suma = 0;
  for (const m of llegadas) {
    if (suma >= quedan) break;
    suma += m.cantidad;
    if (m.detalle && m.detalle !== "Recibido de producción") for (const n of m.detalle.split(",")) if (n.trim()) nombres.set(norm(n), n.trim());
  }
  return [...nombres.values()];
}

/**
 * Ordena bolsas: salen de "por ordenar" y quedan aparte por sabor o surtidas. Se puede hacer por partes.
 * Lo apartado queda sellado o, con `reserva`, guardado sin sellar.
 * Si se ordenan más de las que había anotadas, avisa; con `igual`, esa diferencia queda registrada.
 */
export async function ordenarBolsas(familia: FamiliaId, sabores: { id: string; bolsas: number }[], surtidas: number, reserva: boolean, igual: boolean, quien: Quien): Promise<Resultado & { sobran?: number }> {
  const bod = await ubicacionBodegaId(), f = familiaPorId(familia);
  if (!bod || !f) return { ok: false, error: "Falta crear la bodega en el panel." };
  const usa = sabores.filter((s) => entero(s.bolsas)), sur = entero(surtidas), total = usa.reduce((s, x) => s + x.bolsas, sur) * BOLSA;
  if (!total) return { ok: false, error: "Escribe cuántas bolsas ordenaste." };
  if (new Set(usa.map((s) => s.id)).size !== usa.length) return { ok: false, error: "Hay un sabor repetido." };
  let sobran = 0;
  const r = await hacer(async (tx) => {
    const c = await cuentaPorOrdenar(tx, familia), comun = { ubicacionId: bod, ...firma(quien) };
    if (!(await bajarSabor(tx, c.id, bod, total))) {
      const hay = (await tx.stockSabor.findUnique({ where: { saborId_ubicacionId: { saborId: c.id, ubicacionId: bod } } }))?.cantidad ?? 0;
      if (!igual) { sobran = total - hay; throw new AvisoBodega("Son más bolsas de las que hay por ordenar."); }
      await sumarSabor(tx, c.id, bod, total - hay);
      await tx.movimientoBodega.create({ data: { ...comun, zona: "bodega", tipo: "ajuste", motivo: "ordenar", clase: "sabor", refId: c.id, nombre: `${f.nombre} por ordenar`, cantidad: total - hay, detalle: "Había más de lo anotado" } });
      if (!(await bajarSabor(tx, c.id, bod, total))) throw new AvisoBodega("Eso ya cambió. Prueba de nuevo.");
    }
    // Es un cambio dentro de la bodega: esta parte va en su propia zona, y no como salida.
    await tx.movimientoBodega.create({ data: { ...comun, zona: "surtido", tipo: "surtido", motivo: "ordenar", clase: "sabor", refId: c.id, nombre: `${f.nombre} por ordenar`, cantidad: -total } });
    for (const u of usa) {
      const s = await saborPorId(tx, reserva ? `reserva:${u.id}` : u.id);
      if (s.linea !== f.linea) throw new AvisoBodega(`${s.nombre} no es de ${f.nombre}.`);
      await sumarSabor(tx, s.id, bod, u.bolsas * BOLSA);
      await tx.movimientoBodega.create({ data: { ...comun, zona: "bodega", tipo: "mixto", motivo: "ordenar", clase: "sabor", refId: s.id, nombre: s.nombre, cantidad: u.bolsas * BOLSA, detalle: reserva ? "Guardado sin sellar" : "Sellado por sabor" } });
    }
    if (sur) {
      const p = await productoDeFamilia(tx, familia);
      await sumarProducto(tx, p.id, bod, sur);
      await tx.movimientoStock.create({ data: { productoId: p.id, tipo: "produccion", ubicacionDestinoId: bod, cantidad: sur, referencia: "mixto" } });
      await tx.movimientoBodega.create({ data: { ...comun, zona: "bodega", tipo: "mixto", motivo: "ordenar", clase: "producto", refId: p.id, nombre: p.nombre, cantidad: sur, detalle: "Surtidas" } });
    }
  });
  return sobran ? { ok: false, error: "Son más bolsas de las que hay por ordenar.", sobran } : r;
}

/** Ya no queda nada por ordenar: lo que figura todavía no apareció, y queda anotado como faltante. */
export async function cerrarOrden(familia: FamiliaId, quien: Quien): Promise<Resultado> {
  const bod = await ubicacionBodegaId(), f = familiaPorId(familia);
  if (!bod || !f) return { ok: false, error: "Falta crear la bodega en el panel." };
  return hacer(async (tx) => {
    const c = await cuentaPorOrdenar(tx, familia), n = (await tx.stockSabor.findUnique({ where: { saborId_ubicacionId: { saborId: c.id, ubicacionId: bod } } }))?.cantidad ?? 0;
    if (n <= 0) return;
    if (!(await bajarSabor(tx, c.id, bod, n))) throw new AvisoBodega("Eso ya cambió. Prueba de nuevo.");
    await tx.movimientoBodega.create({ data: { zona: "bodega", ubicacionId: bod, tipo: "ajuste", motivo: "ordenar", clase: "sabor", refId: c.id, nombre: `${f.nombre} por ordenar`, cantidad: -n, detalle: "No apareció al ordenar", ...firma(quien) } });
  });
}

export type Monton = "sellada" | "reserva" | "orden";
/** Cambia bolsas apartadas de montón: sellar la reserva, dejar de reserva, o pasarlas a surtir. */
export async function moverApartado(saborId: string, de: Monton, a: Monton, bolsas: number, quien: Quien): Promise<Resultado> {
  const bod = await ubicacionBodegaId(), n = entero(bolsas) * BOLSA;
  if (!bod || !n || de === a || de === "orden") return { ok: false, error: "Elige cuántas bolsas." };
  return hacer(async (tx) => {
    const s = await tx.sabor.findUnique({ where: { id: saborId }, select: { id: true, nombre: true, linea: true } }), f = s ? familiaPorLinea(s.linea) : null;
    if (!s || !f) throw new AvisoBodega("Ese sabor ya no está.");
    const cuenta = async (m: Monton) => (m === "sellada" ? s : m === "reserva" ? cuentaReserva(tx, s) : saborPorId(tx, `orden:${f.id}`));
    const desde = await cuenta(de), hasta = await cuenta(a);
    if (!(await bajarSabor(tx, desde.id, bod, n))) throw new AvisoBodega(`No hay ${bolsas === 1 ? "una bolsa entera" : `${bolsas} bolsas`} de ${s.nombre} ahí.`);
    await sumarSabor(tx, hasta.id, bod, n);
    // Es un cambio dentro de la bodega: no es entrada ni salida.
    for (const [c, k] of [[desde, -n], [hasta, n]] as const)
      await tx.movimientoBodega.create({ data: { zona: "surtido", ubicacionId: bod, tipo: "surtido", motivo: a === "orden" ? "surtir" : a === "reserva" ? "reserva" : "sellar", clase: "sabor", refId: c.id, nombre: c.nombre, cantidad: k, ...firma(quien) } });
  });
}

export const MOTIVOS = ["camion", "local", "distribuidor", "pedido", "venta", "fabrica", "otro"] as const;
/** clase "p" = producto, en su medida (bolsas, packs o unidades). clase "s" = un sabor, en unidades. */
export type Salida = { clase: "p" | "s"; id: string; cantidad: number };

/**
 * Saca de bodega. Si no alcanza, avisa y no toca nada; con `igual`, primero corrige el stock (había más
 * de lo anotado) y después saca, para que la diferencia quede a la vista en el control.
 */
export async function sacarDeBodega(items: Salida[], motivo: string, destino: string, igual: boolean, quien: Quien): Promise<Resultado & { faltan?: string[] }> {
  const bod = await ubicacionBodegaId();
  if (!bod) return { ok: false, error: "Falta crear la bodega en el panel." };
  const lista = items.filter((i) => (i.clase === "p" || i.clase === "s") && entero(i.cantidad));
  if (lista.length === 0) return { ok: false, error: "Elige qué sale." };
  if (!(MOTIVOS as readonly string[]).includes(motivo)) return { ok: false, error: "Elige a dónde va." };
  const para = destino.trim().slice(0, 80), alLocal = motivo === "local", faltan: string[] = [];
  const negocio = para ? (await prisma.negocio.findMany({ select: { id: true, nombreNegocio: true, nombreContacto: true }, take: 1000 })).find((n) => [n.nombreNegocio, n.nombreContacto].some((x) => x && norm(x) === norm(para))) : null;
  const r = await hacer(async (tx) => {
    for (const it of lista) {
      const sabor = it.clase === "s" ? await saborPorId(tx, it.id) : null;
      const prod = it.clase === "p" ? await tx.producto.findUnique({ where: { id: it.id }, select: { id: true, nombre: true, unidadesPack: true, sku: true } }) : null;
      if (!sabor && !prod) throw new AvisoBodega("Uno de los productos ya no está.");
      const id = sabor?.id ?? prod!.id, nombre = sabor ? sabor.nombre : prod!.nombre, clase = sabor ? "sabor" : "producto";
      const bajar = () => (sabor ? bajarSabor(tx, id, bod, it.cantidad) : bajarProducto(tx, id, bod, it.cantidad));
      if (!(await bajar())) {
        const hay = (sabor ? await tx.stockSabor.findUnique({ where: { saborId_ubicacionId: { saborId: id, ubicacionId: bod } } }) : await tx.stock.findUnique({ where: { productoId_ubicacionId: { productoId: id, ubicacionId: bod } } }))?.cantidad ?? 0;
        if (!igual) { faltan.push(`${nombre}: hay ${Math.max(0, hay).toLocaleString("es-CL")} y sacas ${it.cantidad.toLocaleString("es-CL")}`); continue; }
        const mas = it.cantidad - hay;
        if (sabor) await sumarSabor(tx, id, bod, mas); else await sumarProducto(tx, id, bod, mas);
        await tx.movimientoBodega.create({ data: { zona: "bodega", ubicacionId: bod, tipo: "ajuste", motivo: "conteo", clase, refId: id, nombre, cantidad: mas, detalle: "Había más de lo anotado", ...firma(quien) } });
        if (!(await bajar())) throw new AvisoBodega("Eso ya cambió. Prueba de nuevo.");
      }
      await tx.movimientoBodega.create({ data: { zona: "bodega", ubicacionId: bod, tipo: "salida", motivo, clase, refId: id, nombre, cantidad: -it.cantidad, detalle: para ? `Para: ${para}` : "Salida", ...firma(quien) } });
      // El local cuenta por unidad y vende el producto, no el sabor: va en camino así, y suma allá solo cuando dicen que llegó.
      let envio = { clase, refId: id, nombre, cantidad: it.cantidad };
      if (alLocal) {
        const familia = sabor?.linea ? familiaPorLinea(sabor.linea) : null;
        const vende = familia ? await productoDeFamilia(tx, familia.id) : prod && (prod.nombre === NOMBRE_PACK || prod.nombre === NOMBRE_SUELTOS) ? await tx.producto.findUnique({ where: { sku: SKU_POSTRE }, select: { id: true, nombre: true } }) : null;
        envio = { clase: vende ? "producto" : clase, refId: vende?.id ?? id, nombre: vende ? (sabor ? `${vende.nombre}, ${sabor.nombre.toLowerCase()}` : vende.nombre) : nombre, cantidad: it.cantidad * (prod?.unidadesPack || 1) };
      }
      await tx.salidaBodega.create({ data: { ...envio, paraLocal: alLocal, destinoTexto: para || null, negocioId: negocio?.id ?? null, ...firma(quien) } });
    }
    if (faltan.length) throw new AvisoBodega("No alcanza");
  });
  return faltan.length ? { ok: false, error: "No alcanza lo anotado.", faltan } : r;
}

/** Anota algo que entró sin pasar por Producción. */
export async function anotarEntrada(items: Salida[], nota: string, quien: Quien): Promise<Resultado> {
  const bod = await ubicacionBodegaId(), lista = items.filter((i) => entero(i.cantidad));
  if (!bod || lista.length === 0) return { ok: false, error: "Elige qué entró." };
  return hacer(async (tx) => {
    for (const it of lista) {
      const s = it.clase === "s" ? await saborPorId(tx, it.id) : await tx.producto.findUnique({ where: { id: it.id }, select: { id: true, nombre: true } });
      if (!s) throw new AvisoBodega("Uno de los productos ya no está.");
      if (it.clase === "s") await sumarSabor(tx, s.id, bod, it.cantidad); else await sumarProducto(tx, s.id, bod, it.cantidad);
      await tx.movimientoBodega.create({ data: { zona: "bodega", ubicacionId: bod, tipo: "entrada", motivo: "manual", clase: it.clase === "s" ? "sabor" : "producto", refId: s.id, nombre: s.nombre, cantidad: it.cantidad, detalle: nota.trim().slice(0, 120) || "Anotado a mano", ...firma(quien) } });
    }
  });
}

/** Guarda lo contado, y con `inventario` deja la foto de todo, que es el punto de partida del control siguiente. Lo que sobra o falta queda con su signo, para el control. Devuelve la diferencia por medida. */
export async function guardarConteo(items: { clase: "p" | "s"; id: string; hay: number }[], nota: string, inventario: boolean, quien: Quien) {
  const bod = await ubicacionBodegaId();
  const lista = items.filter((i) => Number.isInteger(i.hay) && i.hay >= 0 && i.hay <= 1_000_000);
  let distintos = 0;
  if (!bod || lista.length === 0) return { r: { ok: false, error: "No contaste nada." } as Resultado, n: 0, distintos };
  const r = await hacer(async (tx) => {
    for (const it of lista) {
      const s = it.clase === "s" ? await saborPorId(tx, it.id) : await tx.producto.findUnique({ where: { id: it.id }, select: { id: true, nombre: true } });
      if (!s) continue;
      const donde = it.clase === "s" ? null : { productoId_ubicacionId: { productoId: s.id, ubicacionId: bod } };
      const antes = (donde ? await tx.stock.findUnique({ where: donde }) : await tx.stockSabor.findUnique({ where: { saborId_ubicacionId: { saborId: s.id, ubicacionId: bod } } }))?.cantidad ?? 0;
      const dif = it.hay - antes;
      if (donde) await tx.stock.upsert({ where: donde, update: { cantidad: { increment: dif }, contadoEn: new Date() }, create: { productoId: s.id, ubicacionId: bod, cantidad: it.hay, contadoEn: new Date() } });
      else if (dif) await sumarSabor(tx, s.id, bod, dif);
      if (!dif) continue;
      distintos++;
      if (donde) await tx.movimientoStock.create({ data: { productoId: s.id, tipo: "ajuste", ubicacionDestinoId: dif > 0 ? bod : null, ubicacionOrigenId: dif < 0 ? bod : null, cantidad: Math.abs(dif), referencia: "conteo-bodega" } });
      await tx.movimientoBodega.create({ data: { zona: "bodega", ubicacionId: bod, tipo: "ajuste", motivo: "conteo", clase: it.clase === "s" ? "sabor" : "producto", refId: s.id, nombre: s.nombre, cantidad: dif, detalle: `Quedó en ${it.hay}${nota.trim() ? ` · ${nota.trim().slice(0, 200)}` : ""}`, ...firma(quien) } });
    }
    if (inventario) {
      const foto = await existencias(tx);
      await tx.movimientoBodega.create({ data: { zona: "inventario", ubicacionId: bod, tipo: "inventario", clase: "inventario", refId: "inventario", nombre: nota.trim().slice(0, 200) || "Inventario", cantidad: distintos, detalle: JSON.stringify(foto), ...firma(quien) } });
    }
  });
  return { r, n: lista.length, distintos };
}

/* ------------------------------ Control, de un inventario al otro ------------------------------ */

export const GRUPOS_CONTROL = [{ id: "tuyyo", nombre: "Tú y Yo" }, { id: "paletas", nombre: "Paletas" }, { id: "postres", nombre: "Postres" }] as const;
export type GrupoControl = (typeof GRUPOS_CONTROL)[number]["id"];
/** Lo que hay de cada cosa, en unidades. */
export type Existencia = { porRecibir: number; porOrdenar: number; reserva: number; selladas: number; surtidas: number };
type Foto = Record<GrupoControl, Existencia>;
export const enBodega = (e: Existencia) => e.porOrdenar + e.reserva + e.selladas + e.surtidas;

/** A qué grupo va cada producto y cada sabor, y cuántas unidades trae. */
async function mapaControl(db: Db) {
  const [prods, sabs] = await Promise.all([
    db.producto.findMany({ select: { id: true, nombre: true, linea: true, unidadesPack: true, seccion: true, soloLocal: true } }),
    db.sabor.findMany({ select: { id: true, linea: true, nombre: true } }),
  ]);
  const prod = new Map(prods.filter((p) => p.seccion !== "promo" && !p.soloLocal && !/premium/i.test(p.nombre)).map((p) => [p.id, { g: seccionBodega(p.nombre, p.linea), u: p.unidadesPack || 1 }]));
  const sab = new Map(sabs.map((s) => [s.id, { g: grupoDeLinea(s.linea), monton: s.nombre === POR_ORDENAR ? ("porOrdenar" as const) : s.nombre.startsWith(RESERVA) ? ("reserva" as const) : ("selladas" as const) }]));
  return { prod, sab };
}
const grupoDeLinea = (linea: string) => (linea === "tuyyo" || linea === LINEA_TUYYO_AGUA ? "tuyyo" : linea === LINEA_PALETAS || familiaPorLinea(linea) ? "paletas" : POSTRE_LINEAS.includes(linea) ? "postres" : "");

async function existencias(db: Db = prisma, mapa?: Awaited<ReturnType<typeof mapaControl>>): Promise<Foto> {
  const m = mapa ?? (await mapaControl(db)), [bod, prodUb] = [await ubicacionBodegaId(), await ubicacionProduccionId()];
  const ubis = [bod, prodUb].filter((x): x is string => Boolean(x));
  const [stock, stockSab] = await Promise.all([db.stock.findMany({ where: { ubicacionId: { in: ubis } } }), db.stockSabor.findMany({ where: { ubicacionId: { in: ubis } } })]);
  const foto = Object.fromEntries(GRUPOS_CONTROL.map((g) => [g.id, { porRecibir: 0, porOrdenar: 0, reserva: 0, selladas: 0, surtidas: 0 }])) as Foto;
  for (const s of stock) { const p = m.prod.get(s.productoId), f = foto[p?.g as GrupoControl]; if (p && f) f[s.ubicacionId === bod ? "surtidas" : "porRecibir"] += s.cantidad * (s.ubicacionId === bod ? p.u : 1); }
  for (const s of stockSab) { const x = m.sab.get(s.saborId), f = foto[x?.g as GrupoControl]; if (x && f) f[s.ubicacionId === bod ? x.monton : "porRecibir"] += s.cantidad; }
  return foto;
}

export type Inventario = { id: string; fecha: Date; quien: string | null; nota: string; foto: Foto };
/** Los inventarios completos, el más nuevo primero. */
export async function inventarios(cuantos = 9): Promise<Inventario[]> {
  const l = await prisma.movimientoBodega.findMany({ where: { zona: "inventario" }, orderBy: { fecha: "desc" }, take: cuantos });
  return l.flatMap((m) => { try { return [{ id: m.id, fecha: m.fecha, quien: m.nombreUsuario, nota: m.nombre === "Inventario" ? "" : m.nombre, foto: JSON.parse(m.detalle ?? "") as Foto }]; } catch { return []; } });
}

export type FilaControl = Tramos & ReturnType<typeof cuadrar> & { id: GrupoControl; nombre: string; ahora: Existencia };

/** Lo que pasó entre dos inventarios (o desde el último hasta ahora), en unidades y separado por tramo. */
export async function controlEntre(desde: Inventario, hasta: Inventario | null): Promise<FilaControl[]> {
  const bod = await ubicacionBodegaId();
  if (!bod) return [];
  const fecha = { gt: desde.fecha, ...(hasta ? { lte: hasta.fecha } : {}) };
  const mapa = await mapaControl(prisma);
  const [movs, stockMovs, foto] = await Promise.all([
    prisma.movimientoBodega.findMany({ where: { fecha, zona: { in: ["bodega", "produccion"] } }, select: { zona: true, tipo: true, motivo: true, clase: true, refId: true, cantidad: true, turno: true, detalle: true } }),
    // Lo que se mueve sin pasar por Sacar: ventas hechas desde el panel y lo que vuelve de la ruta.
    prisma.movimientoStock.findMany({ where: { fecha, OR: [{ tipo: "venta", ubicacionOrigenId: bod }, { referencia: "devolucion-ruta", ubicacionDestinoId: bod }] }, select: { tipo: true, productoId: true, cantidad: true } }),
    hasta ? hasta.foto : existencias(prisma, mapa),
  ]);
  return GRUPOS_CONTROL.map((g) => {
    const mio = (m: { clase: string; refId: string }) => (m.clase === "sabor" ? mapa.sab : mapa.prod).get(m.refId)?.g === g.id;
    const u = (m: { clase: string; refId: string; cantidad: number }) => Math.abs(m.cantidad) * (m.clase === "sabor" ? 1 : mapa.prod.get(m.refId)?.u ?? 1);
    const suma = (l: typeof movs) => l.reduce((s, m) => s + u(m), 0), deStock = (venta: boolean) => stockMovs.filter((m) => (m.tipo === "venta") === venta && mapa.prod.get(m.productoId)?.g === g.id).reduce((s, m) => s + m.cantidad * (mapa.prod.get(m.productoId)?.u ?? 1), 0);
    const de = movs.filter(mio), b = de.filter((m) => m.zona === "bodega"), entradas = b.filter((m) => m.tipo === "entrada");
    // "Helados producidos" (con turno) es solo para el pago: no mueve stock, y ya viene anotado aparte.
    const hecho = de.filter((m) => m.zona === "produccion" && (m.tipo === "entrada" || m.tipo === "merma") && !(m.clase === "producto" && m.turno) && !m.detalle?.startsWith("Devuelto de bodega"))
      .reduce((s, m) => s + (m.tipo === "merma" ? -1 : 1) * Math.abs(m.cantidad), 0);
    const antes = desde.foto[g.id], ahora = foto[g.id];
    const t: Tramos = {
      habia: enBodega(antes), pendienteAntes: antes.porRecibir, hecho, pendiente: ahora.porRecibir, recibido: suma(entradas.filter((m) => m.motivo === "produccion")),
      otras: suma(entradas.filter((m) => m.motivo !== "produccion")) + deStock(false), salio: suma(b.filter((m) => m.tipo === "salida" || m.tipo === "merma")) + deStock(true), hay: enBodega(ahora),
    };
    return { ...t, ...cuadrar(t), id: g.id, nombre: g.nombre, ahora };
  });
}

/** Lo que se pagó por fabricar entre dos fechas, por grupo. Usa el mismo cálculo del pago, sin cambiarlo. */
export async function pagadoEntre(desde: Date, hasta: Date): Promise<Record<string, { unidades: number; monto: number; sinPrecio: boolean }>> {
  const r: Record<string, { unidades: number; monto: number; sinPrecio: boolean }> = {};
  for (const t of await pagoPorTurno(desde, hasta)) for (const f of t.filas) {
    const linea = /\(([a-z_0-9]+)\)\s*$/.exec(f.producto)?.[1], g = linea ? grupoDeLinea(linea) : seccionBodega(f.producto, "");
    const x = (r[g] ??= { unidades: 0, monto: 0, sinPrecio: false });
    x.unidades += f.unidades; x.monto += f.monto; if (f.precio <= 0) x.sinPrecio = true;
  }
  return r;
}
