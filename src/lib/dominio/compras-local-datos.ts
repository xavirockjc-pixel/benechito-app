// Compras del local: guardar un documento, anularlo, recibir de la fábrica y contar.
// Todo pasa en una sola operación: o queda completo (stock, caja y gasto) o no queda nada.

import { Prisma } from "@prisma/client";
import { fotoDeCaja } from "@/lib/dominio/fotos-producto";
import { PRODUCTOS_LOCAL, vendeLaPagina } from "@/lib/dominio/catalogo-caja";
import { prisma } from "@/lib/prisma";
import {
  MEDIOS_COMPRA, TIPOS_DOC, UNIDADES_INSUMO, categoriaInsumo, claveDocumento, factorAlTotal, lineaReventa,
  normalizar, pareceInsumo, parecido, porCajaDelTexto, revisarCompra, rutLimpio, soloDigitos,
  type CompraNueva, type Destino, type DocLeido, type LineaCompra, type TipoDoc,
} from "./compras-local";

type Tx = Prisma.TransactionClient;
export type Quien = { sub: string; nombre: string } | null;
export type Resultado = { ok: true; id: string } | { ok: false; error: string; repetida?: boolean };

/** Ubicación del local (la sala). Sin sala no se mueve nada: nunca se usa otra por descarte. */
export async function salaDelLocal(db: Tx | typeof prisma = prisma) {
  return db.ubicacion.findFirst({ where: { tipo: "sala" }, select: { id: true, nombre: true } });
}

export const tituloDoc = (d: { tipo: string; numero: string | null; proveedor: string }) =>
  `${TIPOS_DOC[d.tipo as TipoDoc] ?? "Documento"}${d.numero ? ` ${d.numero}` : ""}, ${d.proveedor}`;

/* ---------------------------------- Proponer ---------------------------------- */

export type Opcion = { id: string; nombre: string };
export type OpcionInsumo = Opcion & { unidad: string };
export type LineaPropuesta = {
  texto: string; destino: Destino; cajas: number; porCaja: number; total: number;
  productoId: string; materiaId: string; nombre: string;
  conocida: boolean; // ya se recibió antes con este nombre: no hace falta preguntar
};

export async function opcionesCompra(): Promise<{ productos: Opcion[]; insumos: OpcionInsumo[]; proveedores: string[] }> {
  const [productos, insumos, docs] = await Promise.all([
    prisma.producto.findMany({ where: PRODUCTOS_LOCAL, orderBy: { nombre: "asc" }, select: { id: true, nombre: true, formato: true } }),
    prisma.materiaPrima.findMany({ where: { activo: true }, orderBy: { nombre: "asc" }, select: { id: true, nombre: true, unidad: true } }),
    prisma.documentoCompra.findMany({ distinct: ["proveedorClave"], orderBy: { createdAt: "desc" }, take: 40, select: { proveedor: true } }),
  ]);
  return {
    productos: productos.map((p) => ({ id: p.id, nombre: [p.nombre, p.formato].filter(Boolean).join(" · ") })),
    insumos, proveedores: docs.map((d) => d.proveedor),
  };
}

/** "Azúcar 1K" → "Azúcar 1k": nombre de partida para un producto nuevo. */
const nombreBonito = (t: string) => {
  const x = t.replace(/\s+/g, " ").trim().toLowerCase();
  return x.charAt(0).toUpperCase() + x.slice(1);
};

/** Reconoce cada línea leída: primero por lo que ya se confirmó antes con ese proveedor. */
export async function proponerLineas(doc: DocLeido): Promise<LineaPropuesta[]> {
  const claves = doc.lineas.map((l) => normalizar(l.texto));
  const [alias, op] = await Promise.all([
    prisma.aliasCompra.findMany({ where: { proveedorClave: normalizar(doc.proveedor), textoClave: { in: claves } } }),
    opcionesCompra(),
  ]);
  const aliasDe = new Map(alias.map((a) => [a.textoClave, a]));
  const mejor = <T extends Opcion>(texto: string, xs: T[]) => {
    let m: T | null = null, p = 0.6;
    for (const x of xs) { const q = parecido(texto, x.nombre); if (q > p) { m = x; p = q; } }
    return m;
  };
  return doc.lineas.map((l, i) => {
    const base = { texto: l.texto, cajas: l.cajas, total: l.total, nombre: nombreBonito(l.texto) };
    const a = aliasDe.get(claves[i]);
    const vive = a && (a.destino === "nada" || op.productos.some((p) => p.id === a.productoId) || op.insumos.some((m) => m.id === a.materiaPrimaId));
    if (a && vive) {
      return { ...base, destino: a.destino as Destino, porCaja: a.porCaja, productoId: a.productoId ?? "", materiaId: a.materiaPrimaId ?? "", conocida: true };
    }
    const porCaja = l.porCaja ?? porCajaDelTexto(l.texto) ?? 1;
    if (pareceInsumo(l.texto)) return { ...base, destino: "fabrica" as const, porCaja, productoId: "", materiaId: mejor(l.texto, op.insumos)?.id ?? "", conocida: false };
    return { ...base, destino: "local" as const, porCaja, productoId: mejor(l.texto, op.productos)?.id ?? "", materiaId: "", conocida: false };
  });
}

/** El mismo papel, si ya está anotado. */
export async function documentoRepetido(db: Tx | typeof prisma, d: Pick<CompraNueva, "proveedor" | "rut" | "tipo" | "numero" | "total" | "fecha">) {
  const numero = soloDigitos(d.numero);
  const rut = rutLimpio(d.rut);
  const mismo: Prisma.DocumentoCompraWhereInput[] = [{ proveedorClave: normalizar(d.proveedor) }, ...(rut ? [{ rut }] : [])];
  if (!numero) {
    return db.documentoCompra.findFirst({ omit: { foto: true }, where: { estado: "vigente", OR: mismo, total: d.total, fecha: new Date(`${d.fecha}T12:00:00`) } });
  }
  const clave = claveDocumento(d)!;
  return db.documentoCompra.findFirst({ omit: { foto: true }, where: { estado: "vigente", OR: [{ clave }, { numero, OR: mismo }] } });
}

/** Salidas de la caja de los últimos 3 días por el mismo monto: puede ser esta misma compra. */
export async function gastosParecidos(total: number) {
  if (total <= 0) return [];
  const desde = new Date(Date.now() - 3 * 24 * 3600_000);
  const g = await prisma.gasto.findMany({
    where: { origen: "caja_local", documentoCompraId: null, monto: total, fecha: { gte: desde } },
    orderBy: { fecha: "desc" }, take: 3, select: { id: true, concepto: true, fecha: true },
  });
  return g.map((x) => ({ id: x.id, concepto: x.concepto, fecha: x.fecha.toISOString() }));
}

/* ----------------------------------- Guardar ----------------------------------- */

class Aviso extends Error {}

async function productoDe(tx: Tx, l: LineaCompra): Promise<{ id: string; nombre: string; tipo: string }> {
  if (l.productoId) {
    const p = await tx.producto.findUnique({ where: { id: l.productoId }, select: { id: true, nombre: true, tipo: true } });
    if (!p) throw new Aviso(`El producto de “${l.texto}” ya no existe. Elígelo de nuevo.`);
    return p;
  }
  const nombre = l.nuevo!.nombre.trim().slice(0, 80);
  const ya = await tx.producto.findFirst({ where: { nombre: { equals: nombre, mode: "insensitive" }, activo: true }, select: { id: true, nombre: true, tipo: true } });
  if (ya) return ya;
  const p = await tx.producto.create({
    data: { nombre, linea: lineaReventa(nombre), categoria: "Distribución", tipo: "reventa", seccion: "distribucion", soloLocal: true, activo: true },
    select: { id: true, nombre: true, tipo: true },
  });
  const lista = (await tx.listaPrecio.findFirst({ where: { canal: "sala" } })) ?? (await tx.listaPrecio.findFirst({ where: { activo: true } }));
  if (lista) await tx.precioProducto.create({ data: { productoId: p.id, listaId: lista.id, cantidadMinima: 1, precio: Math.round(l.nuevo!.precio ?? 0) } });
  return p;
}

async function insumoDe(tx: Tx, l: LineaCompra): Promise<{ id: string; nombre: string }> {
  if (l.materiaId) {
    const m = await tx.materiaPrima.findUnique({ where: { id: l.materiaId }, select: { id: true, nombre: true } });
    if (!m) throw new Aviso(`El insumo de “${l.texto}” ya no existe. Elígelo de nuevo.`);
    return m;
  }
  const nombre = l.nuevo!.nombre.trim().slice(0, 80);
  const ya = await tx.materiaPrima.findFirst({ where: { nombre: { equals: nombre, mode: "insensitive" }, activo: true }, select: { id: true, nombre: true } });
  if (ya) return ya;
  const unidad = (UNIDADES_INSUMO as readonly string[]).includes(l.nuevo!.unidad ?? "") ? l.nuevo!.unidad! : "unidad";
  return tx.materiaPrima.create({ data: { nombre, unidad, categoria: categoriaInsumo(nombre) }, select: { id: true, nombre: true } });
}

/** Suma (o resta) al stock del local y deja el movimiento con su motivo. */
async function moverLocal(tx: Tx, m: { productoId: string; ubicacionId: string; delta: number; tipo: string; referencia: string; motivo: string }) {
  if (m.delta === 0) return;
  // Si lo habían quitado de la Caja porque no quedaba, al llegar más vuelve solo.
  if (m.delta > 0) await tx.producto.updateMany({ where: { id: m.productoId, ocultoCaja: true }, data: { ocultoCaja: false } });
  await tx.stock.upsert({
    where: { productoId_ubicacionId: { productoId: m.productoId, ubicacionId: m.ubicacionId } },
    update: { cantidad: { increment: m.delta } },
    create: { productoId: m.productoId, ubicacionId: m.ubicacionId, cantidad: m.delta },
  });
  await tx.movimientoStock.create({
    data: {
      productoId: m.productoId, tipo: m.tipo, cantidad: Math.abs(m.delta), referencia: m.referencia, motivo: m.motivo,
      ubicacionDestinoId: m.delta > 0 ? m.ubicacionId : null, ubicacionOrigenId: m.delta < 0 ? m.ubicacionId : null,
    },
  });
}

/** Guarda el documento revisado: stock, insumos, caja y gasto, una sola vez. */
export async function guardarCompra(c: CompraNueva, quien: Quien): Promise<Resultado> {
  const problema = revisarCompra(c);
  if (problema) return { ok: false, error: problema };
  const factor = factorAlTotal(c.lineas, c)!;
  const numero = soloDigitos(c.numero) || null;
  const proveedorClave = normalizar(c.proveedor);
  const iva = c.tipo === "factura" ? Math.min(Math.max(0, Math.round(c.iva)), c.total) : 0;
  const fecha = new Date(`${c.fecha}T12:00:00`);

  try {
    const id = await prisma.$transaction(async (tx) => {
      // Candado: dos personas (o dos toques) anotando a la vez pasan de a una.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('benechito_compra_local'))`;
      const ya = await documentoRepetido(tx, c);
      if (ya && (numero || !c.otraCompra)) throw new Prisma.PrismaClientKnownRequestError("repetida", { code: "P2002", clientVersion: "" });

      const sala = await salaDelLocal(tx);
      if (!sala) throw new Aviso("Falta crear la ubicación del local en Inventario.");

      // El mismo proveedor queda siempre con el mismo nombre, aunque se escriba distinto.
      const antes = await tx.documentoCompra.findFirst({ where: { proveedorClave }, orderBy: { createdAt: "asc" }, select: { proveedor: true } });
      const proveedor = antes?.proveedor ?? c.proveedor.trim().slice(0, 80);
      const doc = await tx.documentoCompra.create({
        data: {
          proveedor, proveedorClave, rut: rutLimpio(c.rut) || null, tipo: c.tipo, numero, fecha,
          total: c.total, iva, medio: c.medio, pagadoEn: c.medio === "por_pagar" ? null : new Date(),
          origen: c.origen, foto: c.foto || null, clave: claveDocumento(c), usuarioId: quien?.sub ?? null, recibidoPor: quien?.nombre ?? null,
        },
      });
      const titulo = tituloDoc({ tipo: c.tipo, numero, proveedor });

      let deFabrica = 0;
      for (const l of c.lineas) {
        const unidades = l.cajas * l.porCaja;
        const total = Math.round(l.total * factor);
        const costoUnidad = l.destino === "nada" || unidades <= 0 ? 0 : Math.round((total / unidades) * 100) / 100;
        let productoId: string | null = null, materiaPrimaId: string | null = null, nombre = l.texto;
        if (l.destino === "local") {
          const p = await productoDe(tx, l);
          productoId = p.id; nombre = p.nombre;
          await moverLocal(tx, { productoId: p.id, ubicacionId: sala.id, delta: unidades, tipo: "ingreso", referencia: doc.id, motivo: titulo });
          await tx.movimientoBodega.create({
            data: { zona: "sala", ubicacionId: sala.id, tipo: "entrada", motivo: "compra", clase: "producto", refId: p.id, nombre, cantidad: unidades, detalle: titulo, usuarioId: quien?.sub ?? null, nombreUsuario: quien?.nombre ?? null },
          });
          // El costo de los helados propios lo pone la fábrica, no una compra.
          if (p.tipo === "reventa" && costoUnidad > 0) await tx.producto.update({ where: { id: p.id }, data: { costo: costoUnidad } });
        } else if (l.destino === "fabrica") {
          const m = await insumoDe(tx, l);
          materiaPrimaId = m.id; nombre = m.nombre; deFabrica += total;
          await tx.materiaPrima.update({ where: { id: m.id }, data: { stock: { increment: unidades } } });
          await tx.movimientoMateria.create({ data: { materiaPrimaId: m.id, tipo: "entrada", cantidad: unidades, motivo: titulo, referencia: doc.id, usuarioId: quien?.sub ?? null, nombreUsuario: quien?.nombre ?? null } });
        }
        await tx.documentoCompraLinea.create({
          data: { documentoId: doc.id, texto: l.texto.slice(0, 120), destino: l.destino, productoId, materiaPrimaId, nombre, cajas: l.cajas, porCaja: l.porCaja, unidades, total, costoUnidad },
        });
        const recuerdo = { destino: l.destino, productoId, materiaPrimaId, porCaja: l.porCaja };
        const donde = { proveedorClave, textoClave: normalizar(l.texto) };
        if (donde.textoClave) await tx.aliasCompra.upsert({ where: { proveedorClave_textoClave: donde }, update: recuerdo, create: { ...donde, ...recuerdo } });
      }

      if (c.medio === "ya_anotado") {
        // La plata ya salió de la caja: se completa ese gasto, no se crea otro.
        const g = await tx.gasto.updateMany({
          where: { id: c.gastoId ?? "", origen: "caja_local", documentoCompraId: null, monto: c.total },
          data: { documentoCompraId: doc.id, proveedor, conFactura: iva > 0, iva: iva || null },
        });
        if (g.count !== 1) throw new Aviso("No encontré esa salida de la caja. Elige otra forma de pago.");
      } else {
        const deLocal = c.total - deFabrica;
        const ivaFabrica = Math.round((iva * deFabrica) / c.total);
        const gasto = (monto: number, ivaParte: number, datos: { concepto: string; categoria: string; origen: string | null }) =>
          tx.gasto.create({ data: { ...datos, monto, fecha, proveedor, conFactura: iva > 0, iva: iva > 0 ? ivaParte : null, documentoCompraId: doc.id, notas: c.medio === "por_pagar" ? "Por pagar" : MEDIOS_COMPRA[c.medio] } });
        if (deLocal > 0) await gasto(deLocal, iva - ivaFabrica, { concepto: `Compra del local: ${titulo}`, categoria: "proveedores", origen: "caja_local" });
        if (deFabrica > 0) await gasto(deFabrica, ivaFabrica, { concepto: `Insumos de la fábrica: ${titulo}`, categoria: "insumos", origen: "local_para_fabrica" });
        if (c.medio === "efectivo") await sacarDeCaja(tx, doc.id, sala.id, `Compra ${titulo}`, c.total);
      }
      return doc.id;
    }, { timeout: 20_000 });
    return { ok: true, id };
  } catch (e) {
    if (e instanceof Aviso) return { ok: false, error: e.message };
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { ok: false, repetida: true, error: numero ? "Este documento ya está anotado. No se sumó otra vez." : "Ya hay una compra igual de ese día y proveedor." };
    }
    throw e;
  }
}

/** Saca de la caja abierta lo que se pagó en efectivo. */
async function sacarDeCaja(tx: Tx, documentoId: string, salaId: string, concepto: string, monto: number) {
  const sesion = await tx.sesionCaja.findFirst({ where: { ubicacionId: salaId, estado: "abierta" }, orderBy: { fechaApertura: "asc" }, select: { id: true } });
  if (!sesion) throw new Aviso("La caja está cerrada. Ábrela primero, o elige otra forma de pago.");
  const m = await tx.movimientoCaja.create({ data: { sesionCajaId: sesion.id, tipo: "egreso", concepto: concepto.slice(0, 160), monto } });
  await tx.documentoCompra.update({ where: { id: documentoId }, data: { movimientoCajaId: m.id } });
}

/** Paga un documento que había quedado por pagar. El gasto ya estaba anotado. */
export async function pagarCompra(id: string, medio: "efectivo" | "transferencia"): Promise<Resultado> {
  try {
    await prisma.$transaction(async (tx) => {
      const n = await tx.documentoCompra.updateMany({ where: { id, estado: "vigente", medio: "por_pagar", pagadoEn: null }, data: { pagadoEn: new Date(), medio } });
      if (n.count !== 1) throw new Aviso("Ese documento ya estaba pagado.");
      const d = await tx.documentoCompra.findUniqueOrThrow({ where: { id } });
      await tx.gasto.updateMany({ where: { documentoCompraId: id }, data: { notas: MEDIOS_COMPRA[medio] } });
      if (medio === "efectivo") {
        const sala = await salaDelLocal(tx);
        if (!sala) throw new Aviso("Falta crear la ubicación del local en Inventario.");
        await sacarDeCaja(tx, id, sala.id, `Pago ${tituloDoc(d)}`, d.total);
      }
    });
    return { ok: true, id };
  } catch (e) {
    if (e instanceof Aviso) return { ok: false, error: e.message };
    throw e;
  }
}

/** Deshace un documento: devuelve el stock, los insumos y el gasto. Solo el dueño. */
export async function anularCompra(id: string, quien: Quien): Promise<Resultado> {
  try {
    await prisma.$transaction(async (tx) => {
      const n = await tx.documentoCompra.updateMany({ where: { id, estado: "vigente" }, data: { estado: "anulado", clave: null } });
      if (n.count !== 1) throw new Aviso("Ese documento ya estaba anulado.");
      const d = await tx.documentoCompra.findUniqueOrThrow({ where: { id }, include: { lineas: true } });
      const sala = await salaDelLocal(tx);
      const motivo = `Anulado: ${tituloDoc(d)}`;
      for (const l of d.lineas) {
        if (l.destino === "local" && l.productoId && sala) {
          await moverLocal(tx, { productoId: l.productoId, ubicacionId: sala.id, delta: -Math.round(l.unidades), tipo: "ajuste", referencia: d.id, motivo });
        } else if (l.destino === "fabrica" && l.materiaPrimaId) {
          await tx.materiaPrima.update({ where: { id: l.materiaPrimaId }, data: { stock: { decrement: l.unidades } } });
          await tx.movimientoMateria.create({ data: { materiaPrimaId: l.materiaPrimaId, tipo: "ajuste", cantidad: -l.unidades, motivo, referencia: d.id, usuarioId: quien?.sub ?? null, nombreUsuario: quien?.nombre ?? null } });
        }
      }
      // Si el gasto venía de la caja, queda como estaba; si lo creó el documento, se va con él.
      if (d.medio === "ya_anotado") await tx.gasto.updateMany({ where: { documentoCompraId: id }, data: { documentoCompraId: null, conFactura: false, iva: null } });
      else await tx.gasto.deleteMany({ where: { documentoCompraId: id } });
      // El efectivo vuelve a la caja solo si ese turno sigue abierto: un cierre no se cambia.
      if (d.movimientoCajaId) await tx.movimientoCaja.deleteMany({ where: { id: d.movimientoCajaId, sesion: { estado: "abierta" } } });
    });
    return { ok: true, id };
  } catch (e) {
    if (e instanceof Aviso) return { ok: false, error: e.message };
    throw e;
  }
}

/* ------------------------------ Desde la fábrica ------------------------------ */

const PROVEEDOR_FABRICA = "fabrica benechito";

/** Lo que bodega mandó al local y todavía no se cuenta. */
export async function enCamino() {
  const envios = await prisma.salidaBodega.findMany({ where: { paraLocal: true, recibidoEn: null }, orderBy: { fecha: "asc" }, take: 60 });
  const deSabor = envios.filter((e) => e.clase === "sabor");
  if (deSabor.length === 0) return envios.map((e) => ({ ...e, productoId: e.refId }));
  // Un sabor suma al producto que se vende con ese sabor: el que se eligió antes, o el de su línea.
  const [alias, sabores, productos] = await Promise.all([
    prisma.aliasCompra.findMany({ where: { proveedorClave: PROVEEDOR_FABRICA } }),
    prisma.sabor.findMany({ where: { id: { in: deSabor.map((e) => e.refId) } }, select: { id: true, linea: true } }),
    prisma.producto.findMany({ where: PRODUCTOS_LOCAL, orderBy: { nombre: "asc" }, select: { id: true, linea: true } }),
  ]);
  const aliasDe = new Map(alias.map((a) => [a.textoClave, a.productoId]));
  const lineaDe = new Map(sabores.map((x) => [x.id, x.linea]));
  return envios.map((e) => {
    if (e.clase !== "sabor") return { ...e, productoId: e.refId };
    const deLinea = productos.filter((p) => p.linea === lineaDe.get(e.refId));
    return { ...e, productoId: aliasDe.get(normalizar(e.nombre)) ?? (deLinea.length === 1 ? deLinea[0].id : "") };
  });
}

/** La persona del local contó lo que llegó de la fábrica: recién ahí suma. */
export async function recibirDeFabrica(id: string, cantidad: number, productoId: string, quien: Quien): Promise<Resultado> {
  if (!Number.isInteger(cantidad) || cantidad < 0 || cantidad > 1_000_000) return { ok: false, error: "Revisa la cantidad que llegó." };
  try {
    await prisma.$transaction(async (tx) => {
      const e = await tx.salidaBodega.findUnique({ where: { id } });
      const destino = e?.clase === "producto" ? e.refId : productoId;
      const p = destino ? await tx.producto.findUnique({ where: { id: destino }, select: { id: true, nombre: true } }) : null;
      if (!e || !e.paraLocal || !p) throw new Aviso("Falta elegir a qué producto suma.");
      const n = await tx.salidaBodega.updateMany({
        where: { id, paraLocal: true, recibidoEn: null },
        data: { recibidoEn: new Date(), cantidadRecibida: cantidad, recibidoPor: quien?.nombre ?? null, estado: "interna", resueltaEn: new Date() },
      });
      if (n.count !== 1) throw new Aviso("Eso ya se había recibido.");
      const sala = await salaDelLocal(tx);
      if (!sala) throw new Aviso("Falta crear la ubicación del local en Inventario.");
      await moverLocal(tx, { productoId: p.id, ubicacionId: sala.id, delta: cantidad, tipo: "ingreso", referencia: e.id, motivo: `Llegó de la fábrica${e.clase === "sabor" ? `, ${e.nombre}` : ""}` });
      if (cantidad > 0) await tx.movimientoBodega.create({ data: { zona: "sala", ubicacionId: sala.id, tipo: "entrada", motivo: "fabrica", clase: "producto", refId: p.id, nombre: p.nombre, cantidad, detalle: "Llegó de la fábrica", usuarioId: quien?.sub ?? null, nombreUsuario: quien?.nombre ?? null } });
      if (e.clase === "sabor") {
        const donde = { proveedorClave: PROVEEDOR_FABRICA, textoClave: normalizar(e.nombre) };
        const recuerdo = { destino: "local", productoId: p.id, porCaja: 1 };
        await tx.aliasCompra.upsert({ where: { proveedorClave_textoClave: donde }, update: recuerdo, create: { ...donde, ...recuerdo } });
      }
    });
    return { ok: true, id };
  } catch (e) {
    if (e instanceof Aviso) return { ok: false, error: e.message };
    throw e;
  }
}

/* ------------------------------------ Stock ------------------------------------ */

export type FilaStock = {
  id: string; nombre: string; fotoUrl: string | null; propio: boolean; cantidad: number; contado: boolean; minimo: number; costo: number | null;
  entro: number; salio: number; movs: { texto: string; delta: number }[];
};

const CANAL: Record<string, string> = { local: "Mesón", web: "Tu página", pedidosya: "PedidosYa" };

/** El formato se muestra solo si dice algo que el nombre no dice: "Bebida cola · 350 ml", pero "Paleta de Agua". */
export function nombreCorto(nombre: string, formato: string | null): string {
  const f = (formato ?? "").replace(/\s*\(.*\)\s*$/, "").trim();
  return !f || /^unidad$/i.test(f) || nombre.toLowerCase().includes(f.toLowerCase()) ? nombre : `${nombre} · ${f}`;
}

/** Todo lo que hay para vender en el local, con lo que entró y salió hoy. */
export async function stockDelLocal(): Promise<FilaStock[]> {
  const sala = await salaDelLocal();
  if (!sala) return [];
  const desde = new Date(); desde.setHours(0, 0, 0, 0);
  const [productos, stock, movs] = await Promise.all([
    prisma.producto.findMany({ where: PRODUCTOS_LOCAL, orderBy: [{ linea: "asc" }, { nombre: "asc" }], select: { id: true, nombre: true, formato: true, fotoUrl: true, fotoCaja: true, ocultoCaja: true, publicarTienda: true, tiendaPronto: true, tipo: true, stockMinimo: true, costo: true } }),
    prisma.stock.findMany({ where: { ubicacionId: sala.id } }),
    prisma.movimientoStock.findMany({ where: { fecha: { gte: desde }, OR: [{ ubicacionDestinoId: sala.id }, { ubicacionOrigenId: sala.id }] }, orderBy: { fecha: "desc" } }),
  ]);
  const ventas = await prisma.venta.findMany({
    where: { id: { in: [...new Set(movs.filter((m) => m.tipo === "venta" && m.referencia).map((m) => m.referencia!))] } }, select: { id: true, canal: true },
  });
  const canalDe = new Map(ventas.map((v) => [v.id, CANAL[v.canal] ?? "Otra venta"]));
  const stockDe = new Map(stock.map((s) => [s.productoId, s]));

  const porProducto = new Map<string, { entro: number; salio: number; movs: Map<string, number> }>();
  for (const m of movs) {
    const delta = m.ubicacionDestinoId === sala.id ? m.cantidad : -m.cantidad;
    const f = porProducto.get(m.productoId) ?? { entro: 0, salio: 0, movs: new Map() };
    if (delta > 0) f.entro += delta; else f.salio -= delta;
    const texto = m.tipo === "venta" ? `Vendido: ${canalDe.get(m.referencia ?? "") ?? "Mesón"}` : m.motivo ?? (m.tipo === "ajuste" ? "Ajuste por conteo" : delta > 0 ? "Anotado a mano" : "Salida anotada");
    f.movs.set(texto, (f.movs.get(texto) ?? 0) + delta);
    porProducto.set(m.productoId, f);
  }
  // Lo que quitaron de la Caja y ya no queda no se lista; si aún queda algo, se sigue viendo.
  return productos.filter((p) => !p.ocultoCaja || vendeLaPagina(p) || (stockDe.get(p.id)?.cantidad ?? 0) > 0 || porProducto.has(p.id)).map((p) => {
    const s = stockDe.get(p.id), f = porProducto.get(p.id);
    return {
      id: p.id, fotoUrl: fotoDeCaja(p), nombre: nombreCorto(p.nombre, p.formato), propio: p.tipo === "propio", cantidad: s?.cantidad ?? 0, contado: Boolean(s?.contadoEn),
      minimo: p.stockMinimo, costo: p.costo == null ? null : Number(p.costo), entro: f?.entro ?? 0, salio: f?.salio ?? 0,
      movs: [...(f?.movs ?? [])].map(([texto, delta]) => ({ texto, delta })),
    };
  });
}

/** Deja el stock del local en lo que se contó. Lo que no se contó no se toca. */
export async function contarLocal(items: { id: string; cantidad: number }[], quien: Quien): Promise<{ faltan: number; sobran: number; contados: number }> {
  const buenos = items.filter((i) => typeof i?.id === "string" && Number.isInteger(i.cantidad) && i.cantidad >= 0 && i.cantidad <= 1_000_000).slice(0, 1000);
  const r = { faltan: 0, sobran: 0, contados: 0 };
  await prisma.$transaction(async (tx) => {
    const sala = await salaDelLocal(tx);
    if (!sala) return;
    for (const it of buenos) {
      const donde = { productoId_ubicacionId: { productoId: it.id, ubicacionId: sala.id } };
      const p = await tx.producto.findUnique({ where: { id: it.id }, select: { nombre: true } });
      if (!p) continue;
      const antes = await tx.stock.findUnique({ where: donde });
      const delta = it.cantidad - (antes?.cantidad ?? 0);
      const primera = !antes?.contadoEn;
      await tx.stock.upsert({ where: donde, update: { cantidad: it.cantidad, contadoEn: new Date() }, create: { productoId: it.id, ubicacionId: sala.id, cantidad: it.cantidad, contadoEn: new Date() } });
      r.contados++;
      if (delta === 0) continue;
      // En el primer conteo no falta ni sobra nada: es el punto de partida.
      if (!primera) { if (delta < 0) r.faltan -= delta; else r.sobran += delta; }
      const motivo = primera ? "Primer conteo" : "Ajuste por conteo";
      await tx.movimientoStock.create({ data: { productoId: it.id, tipo: "ajuste", cantidad: Math.abs(delta), referencia: "conteo-sala", motivo, ubicacionDestinoId: delta > 0 ? sala.id : null, ubicacionOrigenId: delta < 0 ? sala.id : null } });
      await tx.movimientoBodega.create({ data: { zona: "sala", ubicacionId: sala.id, tipo: "ajuste", clase: "producto", refId: it.id, nombre: p.nombre, cantidad: Math.abs(delta), detalle: `${motivo}: quedó en ${it.cantidad}`, usuarioId: quien?.sub ?? null, nombreUsuario: quien?.nombre ?? null } });
    }
  }, { timeout: 30_000 });
  return r;
}
