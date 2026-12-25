"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { crearDocumentoVenta } from "@/lib/facturacion";
import { ROLES_CAJA, ROLES_FULL } from "@/lib/dominio/permisos";
import { documentoLegacy } from "@/lib/dominio/ventas";
import { getCanales } from "@/lib/dominio/canales";
import { CANAL_PEDIDOSYA, POR_LIQUIDAR, deISO, diaISO, esFrecuencia } from "@/lib/dominio/pedidosya";
import { aplicarPago, condicionesDe, deshacerPago, leerAjuste } from "@/lib/dominio/pedidosya-datos";

const PANEL = "/admin/pedidos-online/pedidosya";
const txt = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
/** Pesos escritos con o sin puntos ("12.500" o "12500"). */
const pesos = (fd: FormData, k: string) => Number(txt(fd, k).replace(/\D/g, "")) || 0;
/** Porcentaje "20", "20,5" o "20.5" (null si está vacío o no sirve). */
const porcentaje = (fd: FormData, k: string) => {
  const t = txt(fd, k).replace("%", "").replace(",", ".");
  const n = Number(t);
  return t && Number.isFinite(n) && n >= 0 && n < 100 ? n : null;
};

async function quien(roles: string[]) {
  const u = await usuarioActual();
  return u && roles.includes(u.rol) ? u : null;
}

function refrescar() {
  for (const r of [PANEL, "/admin/pedidos-online", "/admin/ventas", "/admin/finanzas", "/admin", "/caja/pedidosya", "/caja/pos/pedidosya"]) revalidatePath(r);
}

/** Cliente con el que quedan las ventas de PedidosYa (sin WhatsApp: a nadie se le escribe). */
async function clientePedidosYa() {
  const existe = await prisma.negocio.findFirst({ where: { nombreNegocio: "PedidosYa" } });
  if (existe) return existe;
  return prisma.negocio.create({
    data: {
      nombreContacto: "PedidosYa", nombreNegocio: "PedidosYa", whatsapp: "", comuna: "", tipoCliente: "consumidor",
      estado: "punto_activo", origen: "pos",
    },
  });
}

/**
 * Anota una venta hecha en PedidosYa: crea la Venta (canal pedidosya), descuenta el stock
 * del local igual que la caja y guarda el porcentaje que corre ese día. No entra al
 * cajón: la plata llega después, en el pago de PedidosYa.
 */
export async function anotarVentaPedidosYa(formData: FormData) {
  const u = await quien([...ROLES_FULL, ...ROLES_CAJA]);
  if (!u) return;
  const volverRaw = txt(formData, "volver");
  const volver = ["/caja/pedidosya", "/caja/pos/pedidosya"].includes(volverRaw) ? volverRaw : PANEL;
  const error = (e: string): never => redirect(`${volver}?error=${e}`);

  // Cantidades: un campo "c_<producto>" por cada producto (así funciona aun sin JavaScript).
  const cantidades = new Map<string, number>();
  for (const [k, v] of formData.entries()) {
    const n = Math.floor(Number(v));
    if (k.startsWith("c_") && n > 0 && n <= 9999) cantidades.set(k.slice(2), n);
  }
  if (cantidades.size === 0) error("productos");
  const total = pesos(formData, "total");
  if (total <= 0) error("total");

  const hoy = new Date();
  const dia = deISO(txt(formData, "fecha"));
  if (dia && diaISO(dia) > diaISO(hoy)) error("fecha");
  // Hoy: con la hora real. Otro día: a mediodía, para que caiga en ese día.
  const fecha = !dia || diaISO(dia) === diaISO(hoy) ? hoy : new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), 12);

  const clave = txt(formData, "clave");
  if (!clave) error("productos");
  if (await prisma.ventaPedidosYa.findUnique({ where: { clave }, select: { id: true } })) redirect(`${volver}?ok=1`);
  const numero = txt(formData, "numero").replace(/^#/, "").slice(0, 40) || null;
  if (numero) {
    // El mismo número en fechas cercanas es la misma venta anotada dos veces.
    const cerca = 30 * 86400000;
    const repetida = await prisma.ventaPedidosYa.findFirst({
      where: { numero: { equals: numero, mode: "insensitive" }, venta: { fecha: { gte: new Date(fecha.getTime() - cerca), lte: new Date(fecha.getTime() + cerca) } } },
      select: { id: true },
    });
    if (repetida) error("repetida");
  }

  const sala = (await prisma.ubicacion.findFirst({ where: { tipo: "sala" } })) ?? (await prisma.ubicacion.findFirst());
  const productos = await prisma.producto.findMany({ where: { id: { in: [...cantidades.keys()] } }, select: { id: true, nombre: true, formato: true } });
  if (!sala || productos.length === 0) return error("productos");

  // Precio de cada línea: lo cobrado se reparte según el precio normal, para que las
  // líneas sumen el total aunque en PedidosYa se venda más caro que en el local.
  const lista = await prisma.listaPrecio.findFirst({ where: { canal: "sala", activo: true }, orderBy: { createdAt: "asc" } });
  const precios = lista ? await prisma.precioProducto.findMany({ where: { listaId: lista.id, productoId: { in: productos.map((p) => p.id) } }, orderBy: { cantidadMinima: "asc" } }) : [];
  const normal = new Map<string, number>();
  for (const p of precios) if (!normal.has(p.productoId)) normal.set(p.productoId, Number(p.precio));
  const web = await prisma.precioProducto.findMany({ where: { lista: { canal: "web", activo: true, zona: null }, productoId: { in: productos.map((p) => p.id) } }, orderBy: { cantidadMinima: "asc" } });
  for (const p of web) if (!normal.has(p.productoId)) normal.set(p.productoId, Number(p.precio));
  // Si a alguno le falta precio, se reparte parejo por unidad (para que ninguna línea quede en 0).
  const suma = productos.every((p) => normal.get(p.id)) ? productos.reduce((s, p) => s + normal.get(p.id)! * cantidades.get(p.id)!, 0) : 0;
  const unidades = productos.reduce((s, p) => s + cantidades.get(p.id)!, 0);
  const items = productos.map((p) => ({
    productoId: p.id,
    nombre: p.formato ? `${p.nombre} ${p.formato}` : p.nombre,
    cantidad: cantidades.get(p.id)!,
    precioUnit: Math.round((suma > 0 ? ((normal.get(p.id) ?? 0) * total) / suma : total / unidades) * 100) / 100,
  }));

  const cliente = await clientePedidosYa();
  await getCanales(); // asegura que exista el canal "PedidosYa"
  const tipoDoc = txt(formData, "tipoDocumento") === "sin_documento" ? "sin_documento" : "boleta";

  let ventaId = "";
  try {
    ventaId = await prisma.$transaction(async (tx) => {
      let ajuste = await leerAjuste(tx);
      // Sin fecha de inicio, el plazo del primer porcentaje parte con la primera venta.
      if (!ajuste.inicio && ajuste.pctInicial != null) {
        const inicio = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
        await tx.ajustePedidosYa.update({ where: { id: "unico" }, data: { inicio } });
        ajuste = { ...ajuste, inicio };
      }
      // Si ese período ya tiene un pago anotado, la venta entra ahí y se rehace el cuadre.
      const elDia = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
      const pago = await tx.pagoPedidosYa.findFirst({ where: { desde: { lte: elDia }, hasta: { gte: elDia } }, select: { id: true } });
      const venta = await tx.venta.create({
        data: {
          negocioId: cliente.id, ubicacionId: sala.id, vendedorId: null, total, fecha,
          canal: CANAL_PEDIDOSYA, estadoPago: POR_LIQUIDAR, documento: documentoLegacy(tipoDoc),
          etiqueta: numero ? `N° ${numero}` : null,
          pedidosYa: { create: { clave, numero, anotadoPor: u.nombre, pagoId: pago?.id ?? null, ...condicionesDe(ajuste, fecha) } },
        },
      });
      for (const it of items) {
        await tx.stock.upsert({
          where: { productoId_ubicacionId: { productoId: it.productoId, ubicacionId: sala.id } },
          update: { cantidad: { decrement: it.cantidad } },
          create: { productoId: it.productoId, ubicacionId: sala.id, cantidad: -it.cantidad },
        });
        await tx.movimientoStock.create({
          data: { productoId: it.productoId, tipo: "venta", ubicacionOrigenId: sala.id, cantidad: it.cantidad, referencia: venta.id, fecha },
        });
      }
      if (pago) await aplicarPago(tx, pago.id);
      return venta.id;
    });
  } catch (e) {
    // Doble toque a la vez: la otra petición ya la guardó.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") redirect(`${volver}?ok=1`);
    throw e;
  }
  // Guarda las líneas y deja la boleta igual que en la caja.
  await crearDocumentoVenta({ ventaId, negocioId: cliente.id, tipo: tipoDoc, total, items });

  refrescar();
  redirect(`${volver}?ok=1`);
}

/** Borra una venta mal anotada: devuelve el stock y rehace el cuadre si ya estaba pagada. */
export async function borrarVentaPedidosYa(formData: FormData) {
  const u = await quien(ROLES_FULL);
  const ventaId = txt(formData, "ventaId");
  if (!u || !ventaId) return;
  const v = await prisma.ventaPedidosYa.findUnique({ where: { ventaId }, include: { venta: { select: { total: true, documentos: { select: { estado: true } } } } } });
  if (!v) return;
  // Con boleta ya emitida no se borra: eso se corrige con nota de crédito.
  if (v.venta.documentos.some((d) => ["emitido", "enviado"].includes(d.estado))) redirect(`${PANEL}?error=boleta`);

  await prisma.$transaction(async (tx) => {
    const movs = await tx.movimientoStock.findMany({ where: { referencia: ventaId, tipo: "venta" } });
    for (const m of movs) {
      if (!m.ubicacionOrigenId) continue;
      await tx.stock.update({
        where: { productoId_ubicacionId: { productoId: m.productoId, ubicacionId: m.ubicacionOrigenId } },
        data: { cantidad: { increment: m.cantidad } },
      });
    }
    await tx.movimientoStock.deleteMany({ where: { referencia: ventaId } });
    await tx.documentoVenta.deleteMany({ where: { ventaId } });
    await tx.auditoria.create({
      data: { accion: "eliminar", entidad: "Venta", entidadId: ventaId, detalle: JSON.stringify({ canal: CANAL_PEDIDOSYA, total: Number(v.venta.total), numero: v.numero, por: u.nombre }) },
    });
    await tx.venta.delete({ where: { id: ventaId } });
    if (v.pagoId) await aplicarPago(tx, v.pagoId);
  });
  refrescar();
}

/** Anota la plata que llegó de PedidosYa por las ventas de un período. */
export async function anotarPagoPedidosYa(formData: FormData) {
  if (!(await quien(ROLES_FULL))) return;
  const desde = deISO(txt(formData, "desde"));
  const hasta = deISO(txt(formData, "hasta"));
  const monto = pesos(formData, "monto");
  if (!desde || !hasta || hasta < desde || monto <= 0) redirect(`${PANEL}?v=pagos&error=pago`);
  const fecha = deISO(txt(formData, "fecha")) ?? new Date();
  const fin = new Date(hasta.getFullYear(), hasta.getMonth(), hasta.getDate() + 1);

  await prisma.$transaction(async (tx) => {
    const ventas = await tx.ventaPedidosYa.findMany({ where: { pagoId: null, venta: { fecha: { gte: desde, lt: fin } } }, select: { id: true } });
    if (ventas.length === 0) return; // ya se anotó (doble toque) o no hay ventas
    const pago = await tx.pagoPedidosYa.create({
      data: { desde, hasta, monto, fecha, otrosCobros: pesos(formData, "otrosCobros"), notas: txt(formData, "notas") || null },
    });
    await tx.ventaPedidosYa.updateMany({ where: { id: { in: ventas.map((v) => v.id) }, pagoId: null }, data: { pagoId: pago.id } });
    await aplicarPago(tx, pago.id);
  }, { isolationLevel: "Serializable" });
  refrescar();
  redirect(`${PANEL}?v=pagos`);
}

/** Corrige un pago ya anotado (llegó otro depósito, o se escribió mal). */
export async function corregirPagoPedidosYa(formData: FormData) {
  if (!(await quien(ROLES_FULL))) return;
  const id = txt(formData, "id");
  const monto = pesos(formData, "monto");
  if (!id || monto <= 0) return;
  await prisma.$transaction(async (tx) => {
    await tx.pagoPedidosYa.update({ where: { id }, data: { monto, otrosCobros: pesos(formData, "otrosCobros") } });
    await aplicarPago(tx, id);
  });
  refrescar();
}

/** Borra un pago mal anotado: sus ventas vuelven a quedar por pagar. */
export async function borrarPagoPedidosYa(formData: FormData) {
  if (!(await quien(ROLES_FULL))) return;
  const id = txt(formData, "id");
  await prisma.$transaction(async (tx) => {
    const p = await tx.pagoPedidosYa.findUnique({ where: { id }, include: { ventas: { select: { ventaId: true } } } });
    if (!p) return;
    await deshacerPago(tx, p.ventas.map((v) => v.ventaId), p.gastoId);
    await tx.pagoPedidosYa.delete({ where: { id } }); // las ventas quedan sin pago (SET NULL)
  });
  refrescar();
}

/** Guarda las condiciones. Se aplican a las ventas nuevas y a las que aún no se pagan. */
export async function guardarAjustePedidosYa(formData: FormData) {
  if (!(await quien(ROLES_FULL))) return;
  const frecuencia = txt(formData, "frecuencia");
  const data = {
    inicio: deISO(txt(formData, "inicio")),
    pctInicial: porcentaje(formData, "pctInicial"),
    meses: Math.min(60, pesos(formData, "meses")) || null,
    pctDespues: porcentaje(formData, "pctDespues"),
    masIva: txt(formData, "masIva") === "1",
    cobroFijo: pesos(formData, "cobroFijo"),
    fondoPedido: pesos(formData, "fondoPedido"),
    frecuencia: esFrecuencia(frecuencia) ? frecuencia : "semanal",
  };
  await prisma.$transaction(async (tx) => {
    if (!data.inicio) {
      const primera = await tx.ventaPedidosYa.findFirst({ orderBy: { venta: { fecha: "asc" } }, select: { venta: { select: { fecha: true } } } });
      const f = primera?.venta.fecha;
      if (f) data.inicio = new Date(f.getFullYear(), f.getMonth(), f.getDate());
    }
    await tx.ajustePedidosYa.upsert({ where: { id: "unico" }, update: data, create: { id: "unico", ...data } });
    const ajuste = await leerAjuste(tx);
    const abiertas = await tx.ventaPedidosYa.findMany({ where: { pagoId: null }, select: { id: true, venta: { select: { fecha: true } } } });
    for (const v of abiertas) await tx.ventaPedidosYa.update({ where: { id: v.id }, data: condicionesDe(ajuste, v.venta.fecha) });
  });
  refrescar();
  redirect(`${PANEL}?v=ajustes&ok=1`);
}

/**
 * Guarda a cuánto le compra el local cada producto a la fábrica. Cada tramo viene en dos
 * campos, "kd_<n>_<producto>" (desde) y "kp_<n>_<producto>" (precio); vacío = se quita.
 */
export async function guardarComprasLocal(formData: FormData) {
  if (!(await quien(ROLES_FULL))) return;
  const porProducto = new Map<string, Map<number, number>>();
  for (const k of formData.keys()) {
    const m = /^kp_(\d+)_(.+)$/.exec(k);
    if (!m) continue;
    const tramos = porProducto.get(m[2]) ?? new Map<number, number>();
    const precio = pesos(formData, k);
    const desde = Math.max(1, pesos(formData, `kd_${m[1]}_${m[2]}`) || (m[1] === "0" ? 1 : 0));
    // Un tramo extra sin "desde" no se guarda: pisaría el precio normal.
    if (precio > 0 && (m[1] === "0" || desde > 1)) tramos.set(desde, precio);
    porProducto.set(m[2], tramos);
  }
  await prisma.$transaction(async (tx) => {
    for (const [productoId, tramos] of porProducto) {
      await tx.compraLocal.deleteMany({ where: { productoId, desde: { notIn: [...tramos.keys()] } } });
      for (const [desde, precio] of tramos) {
        await tx.compraLocal.upsert({ where: { productoId_desde: { productoId, desde } }, update: { precio }, create: { productoId, desde, precio } });
      }
    }
  });
  refrescar();
  redirect(`${PANEL}?v=precios&ok=1`);
}
