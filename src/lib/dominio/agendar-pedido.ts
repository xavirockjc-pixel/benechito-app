import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { totalPedido } from "./cobro-pedido";
import { ESTADOS_CERRADOS } from "./pedidos";
import { primerNombre } from "./cierre-pedido";
import { avisarCliente } from "./estado-pedido";
import { comoPagar } from "./pago-pedido";
import { esReparto, leerCuenta } from "./pagar-pedido";
import { iso, mensajeDia } from "./reparto-zona";
import { horaDe, mensajeElegido, mensajeElige, mensajeManana, mensajeRetiro, momento, opcionesDia } from "./dias-pedido";
import { enviarWhatsApp } from "@/lib/whatsapp";
import { site } from "@/lib/config";

/**
 * El día de un pedido: lo pone el local o el vendedor, o lo elige el cliente desde su enlace.
 * Sirve igual para retiro y reparto. Poner el día también lo confirma, y al cliente se le avisa.
 */
const conTodo = { items: true, venta: { select: { id: true } }, negocio: { select: { nombreNegocio: true, nombreContacto: true, tipoCliente: true, whatsapp: true, comuna: true } } } as const;
const leer = (id: string) => prisma.pedido.findUnique({ where: { id }, include: conTodo });
type P = NonNullable<Awaited<ReturnType<typeof leer>>>;
export type ErrorDia = "cerrado" | "dia" | "telefono" | "opciones" | "enlace";
const sector = (p: P) => (p.comuna || p.negocio?.comuna || "").replace(/^—$/, "");
const LUGAR = site.salaVentas.replace(/^Sala de ventas:\s*/i, "");
const ABIERTO = { estado: { notIn: ESTADOS_CERRADOS } };

/** Cuánto y cómo paga, si todavía no se le ha dicho. */
async function pagoDe(p: P): Promise<string | null> {
  if (p.datosPagoEn || p.pagado || p.venta) return null;
  return comoPagar({ medio: p.medioPago, reparto: esReparto(p.tipoEntrega), total: totalPedido(p.items), cuenta: p.medioPago === "transferencia" ? await leerCuenta() : null });
}
function mandar(p: P, mensaje: string, pago: string | null) {
  avisarCliente(p.id, p.negocio!.whatsapp, primerNombre(p.negocio), [mensaje, pago].filter(Boolean).join("\n\n"), pago ? { datosPagoEn: new Date() } : {});
}
const AVISANDO = { clienteAviso: "enviando", clienteAvisoDetalle: null };
const SIN_AVISO = { clienteAviso: null, clienteAvisoDetalle: null, clienteAvisoEn: null };

/** Lo pone el local o el vendedor. */
export async function ponerDia(o: { pedidoId: string; fecha: string; hora?: string }): Promise<ErrorDia | null> {
  const p = await leer(o.pedidoId);
  if (!p || ESTADOS_CERRADOS.includes(p.estado)) return "cerrado";
  const reparto = esReparto(p.tipoEntrega), cuando = momento(reparto, o.fecha, o.hora || "12:00");
  if (!cuando) return "dia";
  const tel = p.negocio?.whatsapp, nombre = primerNombre(p.negocio);
  // El mismo día y hora no se avisa dos veces, aunque toquen dos veces.
  const r = await prisma.pedido.updateMany({
    where: { id: p.id, ...ABIERTO, OR: [{ estado: "solicitud" }, { fechaAgenda: null }, { fechaAgenda: { not: cuando } }] },
    data: { fechaAgenda: cuando, recordadoDia: null, eligeToken: null, esperaMotivo: null, esperaEn: null, ...(p.estado === "solicitud" ? { estado: "confirmado" } : {}), ...(reparto && tel ? { diaAvisado: cuando } : {}), ...(tel ? { ...AVISANDO, clienteAvisoEn: new Date() } : SIN_AVISO) },
  });
  if (r.count === 1 && tel) mandar(p, reparto ? mensajeDia({ nombre, sector: sector(p) || "tu sector", fecha: o.fecha }) : mensajeRetiro({ nombre, fecha: o.fecha, hora: horaDe(cuando), lugar: LUGAR }), await pagoDe(p));
  return null;
}

/** Le manda al cliente un enlace con los días posibles. El pedido queda confirmado, esperando su día. */
export async function pedirQueElija(o: { pedidoId: string; base: string }): Promise<ErrorDia | null> {
  const p = await leer(o.pedidoId);
  if (!p || ESTADOS_CERRADOS.includes(p.estado)) return "cerrado";
  if (!p.negocio?.whatsapp) return "telefono";
  if (!o.base) return "enlace";
  const reparto = esReparto(p.tipoEntrega);
  if (opcionesDia(reparto, sector(p)).length === 0) return "opciones";
  const token = p.eligeToken ?? randomBytes(18).toString("base64url"), reciente = new Date(Date.now() - 60_000);
  const r = await prisma.pedido.updateMany({
    where: { id: p.id, ...ABIERTO, OR: [{ eligeToken: null }, { fechaAgenda: { not: null } }, { clienteAvisoEn: null }, { clienteAvisoEn: { lt: reciente } }] },
    data: { eligeToken: token, agendado: true, fechaAgenda: null, diaAvisado: null, recordadoDia: null, esperaMotivo: null, esperaEn: null, ...(p.estado === "solicitud" ? { estado: "confirmado" } : {}), ...AVISANDO, clienteAvisoEn: new Date() },
  });
  if (r.count === 1) mandar(p, mensajeElige({ nombre: primerNombre(p.negocio), reparto, enlace: `${o.base}/pedido/${token}` }), null);
  return null;
}

/** Lo que ve el cliente en su enlace. Nada de teléfonos ni direcciones. */
export async function pedidoPorEnlace(token: string) {
  if (!/^[\w-]{24}$/.test(token)) return null;
  const p = await prisma.pedido.findUnique({ where: { eligeToken: token }, include: { ...conTodo, items: { include: { producto: { select: { nombre: true } } } } } });
  if (!p || ESTADOS_CERRADOS.includes(p.estado)) return null;
  const reparto = esReparto(p.tipoEntrega);
  return {
    nombre: primerNombre(p.negocio), reparto, comuna: sector(p), dia: p.fechaAgenda, lugar: LUGAR, opciones: opcionesDia(reparto, sector(p)),
    items: p.items.map((it) => ({ id: it.id, cantidad: it.cantidad, nombre: it.producto.nombre })), total: totalPedido(p.items),
  };
}

/** El cliente toca un día. Vale la primera vez: para cambiarlo, escribe. */
export async function elegirDia(token: string, fecha: string, hora: string): Promise<boolean> {
  if (!/^[\w-]{24}$/.test(token)) return false;
  const id = (await prisma.pedido.findUnique({ where: { eligeToken: token }, select: { id: true } }))?.id, p = id ? await leer(id) : null;
  if (!p || ESTADOS_CERRADOS.includes(p.estado) || p.fechaAgenda) return false;
  const reparto = esReparto(p.tipoEntrega), cuando = opcionesDia(reparto, sector(p)).includes(fecha) ? momento(reparto, fecha, hora || "12:00") : null;
  if (!cuando) return false;
  const tel = p.negocio?.whatsapp;
  const r = await prisma.pedido.updateMany({ where: { id: p.id, ...ABIERTO, fechaAgenda: null, eligeToken: token }, data: { fechaAgenda: cuando, ...(reparto ? { diaAvisado: cuando } : {}), ...(tel ? { ...AVISANDO, clienteAvisoEn: new Date() } : {}) } });
  if (r.count === 1 && tel) mandar(p, mensajeElegido({ nombre: primerNombre(p.negocio), reparto, fecha, hora: horaDe(cuando) }), await pagoDe(p));
  return r.count === 1;
}

const DESDE = 11, HASTA = 20;
/**
 * Un día antes, se le recuerda al cliente. Lo revisa el servidor cada minuto, de 11:00 a 20:00.
 * No va si hoy mismo ya se le escribió, y cada día se recuerda una sola vez.
 */
export async function recordarManana(ahora = new Date()): Promise<number> {
  if (ahora.getHours() < DESDE || ahora.getHours() >= HASTA) return 0;
  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  const manana = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1), pasado = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 2);
  const lista = await prisma.pedido.findMany({
    where: { estado: { in: ["confirmado", "preparacion", "listo"] }, fechaAgenda: { gte: manana, lt: pasado }, AND: [{ OR: [{ recordadoDia: null }, { recordadoDia: { not: manana } }] }, { OR: [{ clienteAvisoEn: null }, { clienteAvisoEn: { lt: hoy } }] }] },
    include: conTodo, take: 50,
  });
  let n = 0;
  for (const p of lista) {
    if (!p.negocio?.whatsapp || !p.fechaAgenda) continue;
    // Se aparta antes de mandar: si dos procesos miran a la vez, sale uno solo.
    const r = await prisma.pedido.updateMany({ where: { id: p.id, ...ABIERTO, fechaAgenda: p.fechaAgenda, OR: [{ recordadoDia: null }, { recordadoDia: { not: manana } }] }, data: { recordadoDia: manana, ...AVISANDO, clienteAvisoEn: ahora } });
    if (r.count === 0) continue;
    const e = await enviarWhatsApp({ telefono: p.negocio.whatsapp, mensaje: mensajeManana({ nombre: primerNombre(p.negocio), reparto: esReparto(p.tipoEntrega), fecha: iso(p.fechaAgenda), hora: horaDe(p.fechaAgenda) }) });
    await prisma.pedido.update({ where: { id: p.id }, data: { clienteAviso: e.ok ? "enviado" : "fallo", clienteAvisoDetalle: e.ok ? null : "no salió el recordatorio de mañana", clienteAvisoEn: new Date() } }).catch(() => {});
    n++;
  }
  return n;
}
