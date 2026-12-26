import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { enviarWhatsApp } from "@/lib/whatsapp";
import { anotarEntrega, totalPedido } from "./cobro-pedido";
import { ESTADOS_CERRADOS, type EstadoPedido } from "./pedidos";
import { site } from "@/lib/config";
import { esperaEscrita, mensajeCancelado, mensajePregunta, motivoEscrito, primerNombre } from "./cierre-pedido";
import { porque } from "./avisos-pedido";
import { comoPagar } from "./pago-pedido";
import { esReparto, leerCuenta } from "./pagar-pedido";

/**
 * Cambios de estado de un pedido y el aviso al cliente. Cada cambio se guarda solo si el
 * pedido no estaba ya así: un doble toque no manda dos mensajes. Nada se borra.
 */
const conCliente = { items: true, venta: { select: { id: true } }, negocio: { select: { nombreNegocio: true, nombreContacto: true, tipoCliente: true, whatsapp: true } } } as const;

/** Manda el mensaje DESPUÉS de responder la pantalla, y deja anotado si salió. */
export function avisarCliente(pedidoId: string, telefono: string, nombre: string, mensaje: string, siSale: { datosPagoEn?: Date } = {}) {
  after(async () => {
    const r = await enviarWhatsApp({ telefono, nombre, mensaje }).catch(() => ({ ok: false, motivo: "error_red" }));
    await prisma.pedido.update({
      where: { id: pedidoId },
      data: { clienteAviso: r.ok ? "enviado" : "fallo", clienteAvisoDetalle: r.ok ? null : porque(r.motivo).slice(0, 300), clienteAvisoEn: new Date(), ...(r.ok ? siSale : {}) },
    }).catch(() => {});
  });
}

const cuando = (d: Date | null) => d
  ? ` para el ${d.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" })} a las ${d.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false })}`
  : "";

function mensajeEstado(estado: EstadoPedido, nombre: string, p: { tipoEntrega: string | null; fechaAgenda: Date | null }): string | null {
  const hola = `Hola${nombre ? ` ${nombre}` : ""}, te escribimos de Benechito.`;
  const retira = p.tipoEntrega === "retiro" || p.tipoEntrega === "local";
  if (estado === "confirmado" && !retira) return `${hola} Aceptamos tu pedido${p.fechaAgenda ? `. El reparto sería el ${p.fechaAgenda.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" }).replace(",", "")}, y te confirmamos el día por aquí` : ". Te avisamos por aquí qué día andaremos por tu sector"}.`;
  if (estado === "confirmado") return `${hola} Aceptamos tu pedido${cuando(p.fechaAgenda)}. Te avisamos cuando empecemos a prepararlo.`;
  if (estado === "preparacion") return `${hola} Ya estamos preparando tu pedido${cuando(p.fechaAgenda)}. Te avisamos cuando esté listo.`;
  if (estado === "listo") return retira ? `${hola} Tu pedido está listo para retirar en el local. ¡Te esperamos!` : `${hola} Tu pedido está listo y va en camino.`;
  if (estado === "entregado") return `${hola} Entregamos tu pedido. ¡Gracias por preferirnos, que lo disfrutes!`;
  return null;
}

/** Pasa el pedido a otro estado. `avisar` = mandarle WhatsApp al cliente. */
export async function pasarPedidoA(pedidoId: string, estado: EstadoPedido, avisar = true): Promise<boolean> {
  const p = await prisma.pedido.findUnique({ where: { id: pedidoId }, include: conCliente });
  if (!p) return false;
  const nombre = primerNombre(p.negocio), tel = p.negocio?.whatsapp;
  let mensaje = avisar && tel ? mensajeEstado(estado, nombre, p) : null;
  // Al aceptarlo se le dice cuánto y cómo paga, una sola vez. Si falta la cuenta, eso no va y la pantalla lo avisa.
  let pago: string | null = null;
  // Si quedó agendado sin día, todavía no se le pide que pague.
  const sinDia = p.agendado && !p.fechaAgenda && estado === "confirmado";
  if (mensaje && !sinDia && !p.datosPagoEn && !p.pagado && !p.venta && (estado === "confirmado" || estado === "preparacion")) {
    pago = comoPagar({ medio: p.medioPago, reparto: esReparto(p.tipoEntrega), total: totalPedido(p.items), cuenta: p.medioPago === "transferencia" ? await leerCuenta() : null });
    if (pago) mensaje = `${mensaje}\n\n${pago}`;
  }
  const r = await prisma.pedido.updateMany({
    where: { id: pedidoId, estado: { not: estado } },
    data: { estado, esperaMotivo: null, esperaEn: null, cierreMotivo: null, cierrePor: null, cierreEn: null, cierreAntes: null, clienteAviso: mensaje ? "enviando" : null, clienteAvisoDetalle: null, clienteAvisoEn: mensaje ? new Date() : null },
  });
  if (r.count === 0) return false;
  if (mensaje && tel) avisarCliente(pedidoId, tel, nombre, mensaje, pago ? { datosPagoEn: new Date() } : {});
  // Al entregar queda en la ficha del cliente (historial).
  if (estado === "entregado") await anotarEntrega(pedidoId);
  return true;
}

export type ErrorCierre = "motivo" | "venta" | "cerrado";

/** Cancela con motivo. El pedido queda guardado y no cuenta como venta. */
export async function cancelarPedido(o: { pedidoId: string; motivo: string; otro: string; avisar: boolean; por: string }): Promise<ErrorCierre | null> {
  const escrito = motivoEscrito(o.motivo, o.otro);
  if (!escrito) return "motivo";
  const p = await prisma.pedido.findUnique({ where: { id: o.pedidoId }, include: conCliente });
  if (!p || ESTADOS_CERRADOS.includes(p.estado)) return "cerrado";
  if (p.venta) return "venta";
  const tel = p.negocio?.whatsapp, avisar = Boolean(o.avisar && tel), nombre = primerNombre(p.negocio);
  const r = await prisma.pedido.updateMany({
    where: { id: p.id, estado: p.estado, venta: null },
    data: { estado: "cancelado", cierreAntes: p.estado, cierreMotivo: escrito, cierrePor: o.por, cierreEn: new Date(), clienteAviso: avisar ? "enviando" : null, clienteAvisoDetalle: null, clienteAvisoEn: avisar ? new Date() : null },
  });
  if (r.count === 0) return "cerrado";
  if (avisar && tel) avisarCliente(p.id, tel, nombre, mensajeCancelado({ nombre, motivo: o.motivo, otro: o.otro, pagado: p.pagado ? totalPedido(p.items) : 0 }));
  return null;
}

/** Dónde queda el local, para los mensajes al cliente. */
export const lugarRetiro = () => `${site.salaVentas.replace(/^Sala de ventas:\s*/i, "")}, ${site.horarioRetiro}`;

/** El pedido no puede salir como lo pidió: se le pregunta al cliente si lo agenda o lo retira. */
export async function preguntarCliente(o: { pedidoId: string; motivo: string; producto: string }): Promise<ErrorCierre | "telefono" | null> {
  const escrito = esperaEscrita(o.motivo, o.producto);
  if (!escrito) return "motivo";
  const p = await prisma.pedido.findUnique({ where: { id: o.pedidoId }, include: conCliente });
  if (!p || ESTADOS_CERRADOS.includes(p.estado)) return "cerrado";
  const tel = p.negocio?.whatsapp, nombre = primerNombre(p.negocio);
  if (!tel) return "telefono";
  // La misma pregunta no se manda dos veces por un doble toque.
  const r = await prisma.pedido.updateMany({
    where: { id: p.id, estado: p.estado, OR: [{ esperaMotivo: null }, { esperaMotivo: { not: escrito } }] },
    data: { esperaMotivo: escrito, esperaEn: new Date(), clienteAviso: "enviando", clienteAvisoDetalle: null, clienteAvisoEn: new Date() },
  });
  if (r.count === 1) avisarCliente(p.id, tel, nombre, mensajePregunta({ nombre, motivo: o.motivo, producto: o.producto, local: lugarRetiro() }));
  return null;
}

/** Saca de la lista un pedido que ya pasó. No le avisa a nadie. */
export async function quitarPedido(pedidoId: string, por: string): Promise<ErrorCierre | null> {
  const p = await prisma.pedido.findUnique({ where: { id: pedidoId }, select: { estado: true, venta: { select: { id: true } } } });
  if (!p || ESTADOS_CERRADOS.includes(p.estado)) return "cerrado";
  if (p.venta) return "venta";
  const r = await prisma.pedido.updateMany({
    where: { id: pedidoId, estado: p.estado, venta: null },
    data: { estado: "quitado", cierreAntes: p.estado, cierreMotivo: "Ya pasó y no se preparó", cierrePor: por, cierreEn: new Date(), clienteAviso: null, clienteAvisoDetalle: null, clienteAvisoEn: null },
  });
  return r.count === 0 ? "cerrado" : null;
}

/** Vuelve a la lista un pedido cancelado, quitado o cerrado como entregado sin venta. */
export async function deshacerCierre(pedidoId: string): Promise<boolean> {
  const p = await prisma.pedido.findUnique({ where: { id: pedidoId }, select: { estado: true, cierreAntes: true } });
  if (!p?.cierreAntes) return false;
  const r = await prisma.pedido.updateMany({
    where: { id: pedidoId, estado: p.estado, venta: null, cierreAntes: p.cierreAntes },
    data: { estado: p.cierreAntes, cierreAntes: null, cierreMotivo: null, cierrePor: null, cierreEn: null, clienteAviso: null, clienteAvisoDetalle: null, clienteAvisoEn: null },
  });
  return r.count === 1;
}

/** Se entregó otro día y ya está en las ventas de la caja: se cierra sin cobrar ni avisar. */
export async function cerrarEntregado(pedidoId: string, por: string): Promise<ErrorCierre | null> {
  const p = await prisma.pedido.findUnique({ where: { id: pedidoId }, select: { estado: true } });
  if (!p || ESTADOS_CERRADOS.includes(p.estado)) return "cerrado";
  const r = await prisma.pedido.updateMany({
    where: { id: pedidoId, estado: p.estado },
    data: { estado: "entregado", cierreAntes: p.estado, cierreMotivo: "Se entregó y ya estaba cobrado", cierrePor: por, cierreEn: new Date(), clienteAviso: null, clienteAvisoDetalle: null, clienteAvisoEn: null },
  });
  if (r.count === 0) return "cerrado";
  await anotarEntrega(pedidoId);
  return null;
}

/** Si el aviso al cliente salió, en palabras simples. */
export function textoCliente(p: { clienteAviso: string | null; clienteAvisoDetalle: string | null; clienteAvisoEn: Date | null }): { ok: boolean; texto: string } | null {
  const hora = p.clienteAvisoEn?.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false });
  if (p.clienteAviso === "enviando") {
    const viejo = p.clienteAvisoEn && Date.now() - p.clienteAvisoEn.getTime() > 2 * 60_000;
    return viejo ? { ok: false, texto: "No se sabe si le llegó el aviso al cliente." } : { ok: true, texto: "Avisándole al cliente…" };
  }
  if (p.clienteAviso === "enviado") return { ok: true, texto: `Se le avisó al cliente a las ${hora}` };
  if (p.clienteAviso === "fallo") return { ok: false, texto: `El aviso al cliente no salió: ${p.clienteAvisoDetalle ?? "no se pudo mandar"}.` };
  return null;
}
