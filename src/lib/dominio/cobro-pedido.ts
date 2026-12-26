// Cobrar un pedido en la caja del local: queda como venta del turno (con su medio de
// pago), descuenta el stock y pasa a entregado, todo junto. Un pedido se cobra una vez.

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { crearDocumentoVenta } from "@/lib/facturacion";
import { documentoLegacy, MEDIO_PAGADO_ANTES } from "./ventas";
import { avisarFacturaPedida, clienteDeFactura, pedirFacturaDeVenta, type DatosFactura } from "./facturas";
import { rutValido } from "./rut";
import { getCanales } from "./canales";
import { ESTADOS_CERRADOS } from "./pedidos";
import { aportarAlFondo, descontarVenta } from "./venta-local";

/** Medios con que se cobra un pedido en el local. */
export const MEDIOS_COBRO = ["efectivo", "debito", "transferencia"] as const;

export type ErrorCobro = "medio" | "precio" | "factura" | "entregado" | "pedido";
export type ResultadoCobro = { ok: true; ventaId: string; total: number } | { ok: false; error: ErrorCobro };

type Sesion = { id: string; ubicacionId: string };

export const totalPedido = (items: { precioUnit: unknown; cantidad: number }[]) =>
  items.reduce((s, it) => s + Number(it.precioUnit) * it.cantidad, 0);

/** El cliente pidió factura al hacer el pedido en la página. */
export const pideFactura = (notas: string | null | undefined) => (notas ?? "").includes("Documento: FACTURA");

/** Deja la entrega en la ficha del cliente (historial). */
export async function anotarEntrega(pedidoId: string) {
  const p = await prisma.pedido.findUnique({
    where: { id: pedidoId },
    include: { items: { include: { producto: { select: { nombre: true } } } } },
  });
  if (!p?.negocioId) return;
  const detalle = p.items.map((it) => `${it.cantidad}x ${it.producto.nombre}`).join(", ");
  await prisma.actividad.create({
    data: { negocioId: p.negocioId, tipo: "pedido", descripcion: `Pedido entregado (${p.tipoEntrega ?? "—"}): ${detalle} · $${totalPedido(p.items).toLocaleString("es-CL")}` },
  }).catch(() => {});
}

export async function cobrarPedido(o: { pedidoId: string; medio: string; tipoDocumento: string; sesion: Sesion; factura?: DatosFactura | null; pedidaPor?: string | null }): Promise<ResultadoCobro> {
  const pedido = await prisma.pedido.findUnique({
    where: { id: o.pedidoId },
    include: { negocio: true, items: true, venta: { include: { pagos: true } } },
  });
  // Los de reparto los entrega y cobra el vendedor en su ruta.
  if (!pedido || pedido.destino === "reparto") return { ok: false, error: "pedido" };
  const total = totalPedido(pedido.items);
  const cerrado = ESTADOS_CERRADOS.includes(pedido.estado);
  // Doble toque: ya quedó cobrado y entregado.
  if (cerrado && pedido.venta?.estadoPago === "pagado") return { ok: true, ventaId: pedido.venta.id, total: Number(pedido.venta.total) };
  if (cerrado) return { ok: false, error: "entregado" };
  if (total <= 0) return { ok: false, error: "precio" };
  const yaPagado = pedido.pagado || pedido.venta?.estadoPago === "pagado";
  if (!yaPagado && !(MEDIOS_COBRO as readonly string[]).includes(o.medio)) return { ok: false, error: "medio" };
  const tipoDoc = o.tipoDocumento === "factura" ? "factura" : "boleta";
  // El RUT y a dónde mandarla se anotan al cobrar; si no vinieron, sirven los de su ficha.
  if (tipoDoc === "factura") {
    if (o.factura) await clienteDeFactura({ ...o.factura, clienteId: pedido.negocioId });
    else if (!rutValido(pedido.negocio.rut) || !(pedido.negocio.whatsapp || pedido.negocio.emailFacturacion)) return { ok: false, error: "factura" };
  }

  // Lo ya pagado en línea entra a la venta, pero no al efectivo ni a la máquina.
  // Una transferencia que alguien confirmó queda como transferencia.
  const medio = !pedido.pagado ? o.medio : pedido.pagadoPor && pedido.medioPago === "transferencia" ? "transferencia" : MEDIO_PAGADO_ANTES;
  const lineas = pedido.items.map((it) => ({ productoId: it.productoId, cantidad: it.cantidad }));
  const online = pedido.canal === "online";
  await getCanales(); // asegura que exista el canal "Web"

  let venta: { id: string; nueva: boolean };
  try {
    venta = await prisma.$transaction(async (tx) => {
      let id: string;
      let nueva = false;
      if (pedido.venta) {
        // La oficina ya le había hecho la venta (sin cobrar): se cobra esa misma.
        id = pedido.venta.id;
        const falta = Number(pedido.venta.total) - pedido.venta.pagos.reduce((s, p) => s + Number(p.monto), 0);
        if (falta > 0) {
          const r = await tx.venta.updateMany({ where: { id, sesionCajaId: null }, data: { sesionCajaId: o.sesion.id, estadoPago: "pagado" } });
          if (r.count === 0) return { id, nueva }; // el otro toque ya la cobró
          await tx.pago.create({ data: { ventaId: id, medio, monto: falta } });
        }
      } else {
        nueva = true;
        id = (await tx.venta.create({
          data: {
            pedidoId: pedido.id, negocioId: pedido.negocioId, ubicacionId: o.sesion.ubicacionId, sesionCajaId: o.sesion.id,
            total, estadoPago: "pagado", documento: documentoLegacy(tipoDoc), canal: online ? "web" : "local",
            etiqueta: online ? "Pedido de la página" : "Pedido",
            pagos: { create: { medio, monto: total } },
          },
          select: { id: true },
        })).id;
      }
      if (!(await tx.movimientoStock.findFirst({ where: { referencia: id, tipo: "venta" }, select: { id: true } }))) {
        await descontarVenta(tx, { ventaId: id, ubicacionId: o.sesion.ubicacionId, lineas });
      }
      if (online) await aportarAlFondo(tx, { ventaId: id, concepto: "Pedido de la página" });
      await tx.pedido.update({ where: { id: pedido.id }, data: { estado: "entregado", pagado: true } });
      return { id, nueva };
    });
  } catch (e) {
    // Dos toques a la vez: el otro ya creó la venta de este pedido.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const v = await prisma.venta.findUnique({ where: { pedidoId: pedido.id }, select: { id: true, total: true } });
      if (v) return { ok: true, ventaId: v.id, total: Number(v.total) };
    }
    throw e;
  }

  if (venta.nueva) {
    // Guarda el detalle, deja la boleta o factura y le manda el comprobante al cliente.
    await crearDocumentoVenta({
      ventaId: venta.id, negocioId: pedido.negocioId, tipo: tipoDoc, total,
      items: pedido.items.map((it) => ({ productoId: it.productoId, cantidad: it.cantidad, precioUnit: Number(it.precioUnit) })),
      ...(tipoDoc === "factura" && o.factura ? { factura: { ...o.factura, pedidaPor: o.pedidaPor } } : {}),
    });
  }
  // La oficina ya había hecho la venta: se le pide la factura a esa misma.
  if (!venta.nueva && tipoDoc === "factura" && o.factura) {
    const id = await pedirFacturaDeVenta(venta.id, o.factura, o.pedidaPor ?? null);
    if (id) void avisarFacturaPedida(id);
  }
  await anotarEntrega(pedido.id);
  return { ok: true, ventaId: venta.id, total: pedido.venta ? Number(pedido.venta.total) : total };
}
