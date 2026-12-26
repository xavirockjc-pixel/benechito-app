import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ubicacionBodegaId, ubicacionProduccionId } from "./ubicaciones";
import { listaSabores } from "@/lib/sabores-eleccion";
import { POSTRE_LINEAS } from "./produccion";
import { fotoCorta } from "./fotos-producto";
import {
  BOLSA, FAMILIAS, LINEA_PALETAS, PACK_POSTRE, clasificar, cuadrar, familiaPorId, familiaPorLinea, norm, seccionBodega, SECCIONES_BODEGA,
  type Destino, type FamiliaId, type Listas,
} from "./bodega-familias";

/* Los stocks de Bodega son solo de la fábrica: nada de esto toca el local ni lo que muestra la página. */

/** Medianoche de hoy: el registro de Bodega parte solo cada día. */
export function hoyDesde() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }

const SKUS = FAMILIAS.flatMap((f) => [f.skuSurtido, ...(f.skuUnico ? [f.skuUnico] : [])]);
const NOMBRE_PACK = "Pack postres x16", NOMBRE_SUELTOS = "Postres sueltos", SKU_POSTRE = "HEL-postre-500-ml";
/** Los mismos helados con otro nombre (los de la lista de ruta): se muestran solo si alguien les anotó stock. */
const REPETIDOS = new Set(["prod_ruta_tuyyo", "prod_ruta_pal_leche", "prod_ruta_pal_agua", "prod_ruta_postre16"]);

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
    .filter((p) => (de.get(p.id) ?? 0) !== 0 || !(REPETIDOS.has(p.id) || (hayPack && p.sku === SKU_POSTRE)))
    .map((p) => ({
      id: p.id, nombre: p.nombre === NOMBRE_PACK ? "Postres, pack de 16" : p.nombre, porPack: p.unidadesPack || null, cantidad: de.get(p.id) ?? 0, minimo: p.stockMinimo,
      seccion: seccionBodega(p.nombre, p.linea), fotoUrl: fotoCorta(p.id, p.fotoUrl), entro: suma(p.id, ["entrada", "mixto"]), salio: suma(p.id, ["salida", "merma"]),
    }))
    .sort((a, b) => ORDEN.indexOf(a.seccion) - ORDEN.indexOf(b.seccion) || a.nombre.localeCompare(b.nombre, "es"));
}

export type SaborBodega = { id: string; nombre: string; cantidad: number };
export type GrupoSabores = { familia: FamiliaId; nombre: string; surtidoId: string | null; surtido: string; bolsas: number; fotoUrl: string | null; sabores: SaborBodega[] };

/**
 * Los sabores por familia: los que tienen stock y los que se ofrecen en la página, aunque estén en cero.
 * El id de un sabor que nunca se ha anotado es "nuevo:<familia>:<nombre>"; se crea al contarlo.
 */
export async function saboresBodega(bodegaId: string) {
  const [listas, sabores, stock, surtidos] = await Promise.all([
    listasDeSabores(),
    prisma.sabor.findMany({ where: { activo: true, linea: { notIn: POSTRE_LINEAS } }, orderBy: { nombre: "asc" } }),
    prisma.stockSabor.findMany({ where: { ubicacionId: bodegaId } }),
    prisma.producto.findMany({ where: { sku: { in: SKUS } }, include: { stock: { where: { ubicacionId: bodegaId } } } }),
  ]);
  const de = new Map(stock.map((s) => [s.saborId, s.cantidad]));
  const grupos: GrupoSabores[] = FAMILIAS.map((f) => {
    const p = surtidos.find((x) => x.sku === f.skuSurtido);
    const propios = sabores.filter((s) => s.linea === f.linea && (clasificar(s, listas).destino === "sabor" || (de.get(s.id) ?? 0) !== 0)).map((s) => ({ id: s.id, nombre: s.nombre, cantidad: de.get(s.id) ?? 0 }));
    const ya = new Set(propios.map((s) => norm(s.nombre)));
    const faltan = listas[f.id].filter((n) => !ya.has(norm(n))).map((n) => ({ id: `nuevo:${f.id}:${n}`, nombre: n, cantidad: 0 }));
    return {
      familia: f.id, nombre: f.nombre, surtidoId: p?.id ?? null, surtido: p?.nombre ?? "", bolsas: p?.stock[0]?.cantidad ?? 0, fotoUrl: p ? fotoCorta(p.id, p.fotoUrl) : null,
      sabores: [...propios, ...faltan].sort((a, b) => b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre, "es")),
    };
  });
  // Paletas que se anotaron sin decir si son de leche o de agua, y lo que no es de ninguna familia.
  const porSeparar = sabores.filter((s) => s.linea === LINEA_PALETAS && (de.get(s.id) ?? 0) > 0).map((s) => ({ id: s.id, nombre: s.nombre, cantidad: de.get(s.id)! }));
  const otros = sabores.filter((s) => s.linea !== LINEA_PALETAS && !familiaPorLinea(s.linea) && (de.get(s.id) ?? 0) !== 0).map((s) => ({ id: s.id, nombre: s.nombre, cantidad: de.get(s.id)! }));
  return { grupos, porSeparar, otros };
}

/* ------------------------------ Llegó de Producción ------------------------------ */

export type Pendiente = {
  key: string; clase: "sab" | "prod" | "postre"; refId: string; nombre: string; unidades: number; destino: Destino | "producto" | "postre"; familia: FamiliaId | null; fotoNombre: string;
};

export async function pendientesDeProduccion(): Promise<Pendiente[]> {
  const prodUb = await ubicacionProduccionId();
  if (!prodUb) return [];
  const [listas, sab, prod] = await Promise.all([
    listasDeSabores(),
    prisma.stockSabor.findMany({ where: { ubicacionId: prodUb, cantidad: { gt: 0 } }, include: { sabor: { select: { nombre: true, linea: true } } } }),
    prisma.stock.findMany({ where: { ubicacionId: prodUb, cantidad: { gt: 0 } }, include: { producto: { select: { nombre: true } } } }),
  ]);
  const postres = sab.filter((s) => POSTRE_LINEAS.includes(s.sabor.linea)).reduce((n, s) => n + s.cantidad, 0);
  const filas: Pendiente[] = sab.filter((s) => !POSTRE_LINEAS.includes(s.sabor.linea)).map((s) => {
    const { familia, destino } = clasificar(s.sabor, listas), f = familia ? familiaPorId(familia) : null;
    const nombre = destino === "surtido" ? `${f!.nombre}, surtido` : destino === "unico" ? "Tú y Yo tradicional" : s.sabor.nombre;
    return { key: `sab:${s.saborId}`, clase: "sab", refId: s.saborId, nombre, unidades: s.cantidad, destino, familia, fotoNombre: f?.nombre.replace("Paletas", "Paleta") ?? (s.sabor.linea === LINEA_PALETAS ? "Paleta de leche" : s.sabor.nombre) };
  });
  if (postres > 0) filas.push({ key: "postre", clase: "postre", refId: "", nombre: "Postres", unidades: postres, destino: "postre", familia: null, fotoNombre: "Postre" });
  filas.push(...prod.map((s) => ({ key: `prod:${s.productoId}`, clase: "prod" as const, refId: s.productoId, nombre: s.producto.nombre, unidades: s.cantidad, destino: "producto" as const, familia: null, fotoNombre: s.producto.nombre })));
  return filas.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
/** Cuántas cosas se pueden recibir ya. Las surtidas que no completan una bolsa esperan a la próxima. */
export async function cuantosPorRecibir(): Promise<number> {
  return (await pendientesDeProduccion()).filter((f) => !(f.destino === "surtido" || f.destino === "unico") || f.unidades >= BOLSA).length;
}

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
/** "id" o "nuevo:<familia>:<nombre>". */
async function saborPorId(tx: Prisma.TransactionClient, id: string): Promise<{ id: string; nombre: string; linea?: string }> {
  const nuevo = /^nuevo:(tuyyo|leche|agua):(.+)$/.exec(id);
  if (nuevo) return saborDe(tx, nuevo[1] as FamiliaId, nuevo[2]);
  const s = await tx.sabor.findUnique({ where: { id }, select: { id: true, nombre: true, linea: true } });
  if (!s) throw new AvisoBodega("Ese sabor ya no está.");
  return s;
}
async function productoDeFamilia(tx: Prisma.TransactionClient, familia: FamiliaId, unico = false) {
  const f = familiaPorId(familia)!, sku = unico && f.skuUnico ? f.skuUnico : f.skuSurtido;
  const p = await tx.producto.findUnique({ where: { sku }, select: { id: true, nombre: true } });
  if (!p) throw new AvisoBodega(`Falta crear el producto de ${f.nombre} en el panel.`);
  return p;
}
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

export type Llegada = { key: string; unidades: number; familia?: FamiliaId | null };

/**
 * Recibe de Producción lo que la persona contó. Un helado entra una sola vez: por sabor si viene por
 * sabor, o en bolsas si Producción ya lo entregó surtido. Lo que no se recibe sigue pendiente.
 */
export async function recibirProduccion(items: Llegada[], quien: Quien): Promise<Resultado> {
  const [bod, prodUb] = [await ubicacionBodegaId(), await ubicacionProduccionId()];
  if (!bod || !prodUb) return { ok: false, error: "Falta crear la bodega en el panel." };
  const lista = items.filter((i) => entero(i.unidades));
  if (lista.length === 0) return { ok: false, error: "No hay nada que recibir." };
  const cambio = "Eso ya cambió. Revisa las cantidades de nuevo.";
  return hacer(async (tx) => {
    const listas = await listasDeSabores(tx);
    const anotar = (clase: "sabor" | "producto", refId: string, nombre: string, cantidad: number, detalle = "Recibido de producción") =>
      tx.movimientoBodega.create({ data: { zona: "bodega", ubicacionId: bod, tipo: "entrada", motivo: "produccion", clase, refId, nombre, cantidad, detalle, ...firma(quien) } });
    for (const it of lista) {
      const [clase, refId] = it.key.split(":");
      if (clase === "postre") {
        let faltan = it.unidades;
        for (const s of await tx.stockSabor.findMany({ where: { ubicacionId: prodUb, cantidad: { gt: 0 }, sabor: { linea: { in: POSTRE_LINEAS } } }, orderBy: { id: "asc" } })) {
          if (faltan <= 0) break;
          const n = Math.min(faltan, s.cantidad);
          if (!(await bajarSabor(tx, s.saborId, prodUb, n))) throw new AvisoBodega(cambio);
          faltan -= n;
        }
        if (faltan > 0) throw new AvisoBodega(cambio);
        const { pack, sueltos } = await productosDePostre(tx), packs = Math.floor(it.unidades / PACK_POSTRE), resto = it.unidades % PACK_POSTRE;
        if (packs) { await sumarProducto(tx, pack.id, bod, packs); await anotar("producto", pack.id, pack.nombre, packs, `Recibido de producción (${packs * PACK_POSTRE} u.)`); }
        if (resto) { await sumarProducto(tx, sueltos.id, bod, resto); await anotar("producto", sueltos.id, sueltos.nombre, resto); }
      } else if (clase === "prod") {
        if (!(await bajarProducto(tx, refId, prodUb, it.unidades))) throw new AvisoBodega(cambio);
        const p = await tx.producto.findUnique({ where: { id: refId }, select: { nombre: true } });
        await sumarProducto(tx, refId, bod, it.unidades); await anotar("producto", refId, p?.nombre ?? "Producto", it.unidades);
      } else {
        const s = await tx.sabor.findUnique({ where: { id: refId ?? "" }, select: { id: true, nombre: true, linea: true } });
        if (!s) throw new AvisoBodega(cambio);
        const c = clasificar(s, listas), familia = c.familia ?? (it.familia === "leche" || it.familia === "agua" ? it.familia : null);
        if (c.destino === "elegir" && !familia) throw new AvisoBodega(`¿${s.nombre} es de leche o de agua?`);
        if (!(await bajarSabor(tx, s.id, prodUb, it.unidades))) throw new AvisoBodega(cambio);
        const surtido = c.destino === "surtido" || (c.destino === "elegir" && /surtid|mixt/i.test(s.nombre));
        if (surtido || c.destino === "unico") {
          if (it.unidades % BOLSA) throw new AvisoBodega(`${s.nombre}: se recibe en bolsas de ${BOLSA}.`);
          const p = await productoDeFamilia(tx, familia!, c.destino === "unico");
          await sumarProducto(tx, p.id, bod, it.unidades / BOLSA); await anotar("producto", p.id, p.nombre, it.unidades / BOLSA, `Recibido de producción (${it.unidades} u.)`);
        } else {
          const d = familia ? await saborDe(tx, familia, s.nombre) : s;
          await sumarSabor(tx, d.id, bod, it.unidades); await anotar("sabor", d.id, d.nombre, it.unidades);
        }
      }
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

/** Arma bolsas surtidas: baja las unidades usadas de cada sabor y suma las bolsas. Tiene que calzar justo. */
export async function armarSurtido(familia: FamiliaId, bolsas: number, usos: { id: string; unidades: number }[], quien: Quien): Promise<Resultado> {
  const bod = await ubicacionBodegaId();
  if (!bod) return { ok: false, error: "Falta crear la bodega en el panel." };
  const f = familiaPorId(familia), usa = usos.filter((u) => entero(u.unidades)), total = usa.reduce((s, u) => s + u.unidades, 0);
  if (!f || !entero(bolsas)) return { ok: false, error: "Escribe cuántas bolsas armaste." };
  if (total !== bolsas * BOLSA) return { ok: false, error: `${bolsas} ${bolsas === 1 ? "bolsa lleva" : "bolsas llevan"} ${bolsas * BOLSA} helados y anotaste ${total}.` };
  if (new Set(usa.map((u) => u.id)).size !== usa.length) return { ok: false, error: "Hay un sabor repetido." };
  return hacer(async (tx) => {
    const p = await productoDeFamilia(tx, familia), partes: string[] = [];
    for (const u of usa) {
      const s = await saborPorId(tx, u.id);
      if (s.linea && s.linea !== f.linea) throw new AvisoBodega(`${s.nombre} no es de ${f.nombre}.`);
      if (!(await bajarSabor(tx, s.id, bod, u.unidades))) throw new AvisoBodega(`No alcanza ${s.nombre} para ${u.unidades}.`);
      // Va en su propia zona: es un cambio dentro de la bodega, no una entrada ni una salida.
      await tx.movimientoBodega.create({ data: { zona: "surtido", ubicacionId: bod, tipo: "surtido", motivo: "surtido", clase: "sabor", refId: s.id, nombre: s.nombre, cantidad: -u.unidades, detalle: p.nombre, ...firma(quien) } });
      partes.push(`${u.unidades} ${s.nombre}`);
    }
    await sumarProducto(tx, p.id, bod, bolsas);
    await tx.movimientoStock.create({ data: { productoId: p.id, tipo: "produccion", ubicacionDestinoId: bod, cantidad: bolsas, referencia: "mixto" } });
    await tx.movimientoBodega.create({ data: { zona: "bodega", ubicacionId: bod, tipo: "mixto", motivo: "mixto", clase: "producto", refId: p.id, nombre: p.nombre, cantidad: bolsas, detalle: partes.join(", "), ...firma(quien) } });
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

/** Guarda lo contado. Lo que sobra o falta queda con su signo, para el control. Devuelve la diferencia por medida. */
export async function guardarConteo(items: { clase: "p" | "s"; id: string; hay: number }[], nota: string, quien: Quien) {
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
  });
  return { r, n: lista.length, distintos };
}

/* ------------------------------ Control con Producción ------------------------------ */

export type FilaControl = { id: string; nombre: string; habia: number; hecho: number; otras: number; salio: number; deberia: number; hay: number; diferencia: number; porRecibir: number; porSabor: number; bolsas: number };

/** Todo en unidades: lo hecho en Producción contra lo que hay por sabor, lo surtido y lo que salió. */
export async function controlProduccion(desde: Date): Promise<FilaControl[]> {
  const [bod, prodUb] = [await ubicacionBodegaId(), await ubicacionProduccionId()];
  if (!bod) return [];
  const ubis = [bod, ...(prodUb ? [prodUb] : [])];
  const [prods, sabs, stock, stockSab, movs, devueltos, ventas] = await Promise.all([
    prisma.producto.findMany({ select: { id: true, nombre: true, linea: true, unidadesPack: true, seccion: true, soloLocal: true } }),
    prisma.sabor.findMany({ select: { id: true, linea: true } }),
    prisma.stock.findMany({ where: { ubicacionId: { in: ubis } } }),
    prisma.stockSabor.findMany({ where: { ubicacionId: { in: ubis } } }),
    prisma.movimientoBodega.findMany({ where: { fecha: { gte: desde }, zona: { in: ["bodega", "produccion", "ajuste"] } } }),
    prisma.movimientoStock.findMany({ where: { fecha: { gte: desde }, referencia: "devolucion-ruta", ubicacionDestinoId: bod } }),
    // Ventas hechas desde el panel directo de bodega: bajan el stock sin pasar por Sacar.
    prisma.movimientoStock.findMany({ where: { fecha: { gte: desde }, tipo: "venta", ubicacionOrigenId: bod } }),
  ]);
  const GRUPOS = [{ id: "tuyyo", nombre: "Tú y Yo" }, { id: "paletas", nombre: "Paletas" }, { id: "postres", nombre: "Postres" }];
  const grupoProd = new Map(prods.filter((p) => p.seccion !== "promo" && !p.soloLocal && !/premium/i.test(p.nombre)).map((p) => [p.id, seccionBodega(p.nombre, p.linea)]));
  const pack = new Map(prods.map((p) => [p.id, p.unidadesPack || 1]));
  const grupoSab = new Map(sabs.map((s) => [s.id, s.linea === "tuyyo" ? "tuyyo" : s.linea === LINEA_PALETAS || familiaPorLinea(s.linea) ? "paletas" : POSTRE_LINEAS.includes(s.linea) ? "postres" : ""]));
  return GRUPOS.map((g) => {
    const mio = (m: { clase: string; refId: string }) => (m.clase === "sabor" ? grupoSab : grupoProd).get(m.refId) === g.id;
    const u = (m: { clase: string; refId: string; cantidad: number }) => m.cantidad * (m.clase === "sabor" ? 1 : pack.get(m.refId) ?? 1);
    const de = movs.filter(mio), suma = (l: typeof de) => l.reduce((s, m) => s + u(m), 0);
    // "Helados producidos" (con turno) es solo para el pago: no mueve stock, y ya viene anotado por sabor.
    const hecho = de.filter((m) => m.zona === "produccion" && (m.tipo === "entrada" || m.tipo === "merma") && !(m.clase === "producto" && m.turno) && !m.detalle?.startsWith("Devuelto de bodega")).reduce((s, m) => s + (m.tipo === "merma" ? -Math.abs(m.cantidad) : m.cantidad), 0);
    const enBodega = de.filter((m) => m.zona === "bodega");
    const otras = suma(enBodega.filter((m) => m.tipo === "entrada" && m.motivo !== "produccion"));
    const deStock = (l: typeof devueltos) => l.filter((d) => grupoProd.get(d.productoId) === g.id).reduce((s, d) => s + d.cantidad * (pack.get(d.productoId) ?? 1), 0);
    const salio = enBodega.filter((m) => m.tipo === "salida" || m.tipo === "merma").reduce((s, m) => s + Math.abs(u(m)), 0) + deStock(ventas);
    const corregido = suma(de.filter((m) => (m.zona === "bodega" && m.tipo === "ajuste" && m.motivo === "conteo") || m.zona === "ajuste"));
    const devuelto = deStock(devueltos);
    const porRecibir = stockSab.filter((s) => s.ubicacionId !== bod && grupoSab.get(s.saborId) === g.id).reduce((s, x) => s + x.cantidad, 0) + stock.filter((s) => s.ubicacionId !== bod && grupoProd.get(s.productoId) === g.id).reduce((s, x) => s + x.cantidad, 0);
    const porSabor = stockSab.filter((s) => s.ubicacionId === bod && grupoSab.get(s.saborId) === g.id).reduce((s, x) => s + x.cantidad, 0);
    const bolsas = stock.filter((s) => s.ubicacionId === bod && grupoProd.get(s.productoId) === g.id).reduce((s, x) => s + x.cantidad * (pack.get(x.productoId) ?? 1), 0);
    const hay = porRecibir + porSabor + bolsas, c = cuadrar({ hecho, otras, devuelto, salio, corregido, hay });
    return { ...g, ...c, hecho, otras: otras + devuelto, salio, hay, porRecibir, porSabor, bolsas };
  });
}
