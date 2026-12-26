import { prisma } from "@/lib/prisma";
import { totalPedido } from "./cobro-pedido";
import { ESTADOS_CERRADOS } from "./pedidos";
import { comoPagar, cuentaCompleta, type Cuenta } from "./pago-pedido";
import { avisarCliente } from "./estado-pedido";
import { primerNombre } from "./cierre-pedido";

export const esReparto = (tipoEntrega: string | null) => tipoEntrega === "reparto" || tipoEntrega === "delivery" || tipoEntrega === "despacho";

export async function leerCuenta(): Promise<Cuenta | null> {
  return prisma.cuentaTransferencia.findUnique({ where: { id: "unico" }, select: { titular: true, rut: true, banco: true, tipo: true, numero: true, correo: true } });
}
export const hayCuenta = async () => cuentaCompleta(await leerCuenta());

const ABIERTO = { estado: { notIn: ESTADOS_CERRADOS } };

/** El cliente mandó el comprobante. No queda pagado: falta ver la plata en la cuenta. */
export async function llegoComprobante(pedidoId: string, por: string) {
  await prisma.pedido.updateMany({ where: { id: pedidoId, ...ABIERTO, pagado: false, medioPago: "transferencia", comprobanteEn: null }, data: { comprobanteEn: new Date(), comprobantePor: por } });
}
/** Se tocó por error, o el comprobante no servía. */
export async function sinComprobante(pedidoId: string) {
  await prisma.pedido.updateMany({ where: { id: pedidoId, ...ABIERTO, pagado: false }, data: { comprobanteEn: null, comprobantePor: null } });
}
/** Alguien vio la plata en la cuenta: queda pagado, con quién y cuándo, y se le avisa al cliente. */
export async function confirmarPago(pedidoId: string, por: string) {
  const p = await prisma.pedido.findUnique({ where: { id: pedidoId }, include: { items: true, negocio: { select: { nombreNegocio: true, nombreContacto: true, tipoCliente: true, whatsapp: true } } } });
  if (!p) return;
  const tel = p.negocio?.whatsapp;
  const r = await prisma.pedido.updateMany({
    where: { id: pedidoId, ...ABIERTO, pagado: false, medioPago: "transferencia", comprobanteEn: { not: null } },
    data: { pagado: true, pagadoEn: new Date(), pagadoPor: por, ...(tel ? { clienteAviso: "enviando", clienteAvisoDetalle: null, clienteAvisoEn: new Date() } : {}) },
  });
  if (r.count === 1 && tel) {
    const nombre = primerNombre(p.negocio);
    avisarCliente(p.id, tel, nombre, `Hola${nombre ? ` ${nombre}` : ""}, te escribimos de Benechito. Llegó tu pago de $${Math.round(totalPedido(p.items)).toLocaleString("es-CL")}. ¡Gracias!`);
  }
}
/** Vuelve a "Por revisar" un pago confirmado por error. Con la venta ya hecha, no. */
export async function deshacerPago(pedidoId: string) {
  await prisma.pedido.updateMany({ where: { id: pedidoId, ...ABIERTO, venta: null, pagado: true, pagadoPor: { not: null } }, data: { pagado: false, pagadoEn: null, pagadoPor: null } });
}
/** Manda (de nuevo) cuánto y cómo pagar. */
export async function mandarComoPagar(pedidoId: string): Promise<"cuenta" | "telefono" | "cerrado" | null> {
  const [p, cuenta] = await Promise.all([
    prisma.pedido.findUnique({ where: { id: pedidoId }, include: { items: true, negocio: { select: { nombreNegocio: true, nombreContacto: true, tipoCliente: true, whatsapp: true } } } }),
    leerCuenta(),
  ]);
  if (!p || p.pagado || ESTADOS_CERRADOS.includes(p.estado)) return "cerrado";
  const tel = p.negocio?.whatsapp, nombre = primerNombre(p.negocio);
  if (!tel) return "telefono";
  const pago = comoPagar({ medio: p.medioPago, reparto: esReparto(p.tipoEntrega), total: totalPedido(p.items), cuenta });
  if (!pago) return "cuenta";
  // Dos toques seguidos mandan uno solo.
  const r = await prisma.pedido.updateMany({
    where: { id: p.id, OR: [{ clienteAviso: null }, { clienteAviso: { not: "enviando" } }, { clienteAvisoEn: { lt: new Date(Date.now() - 2 * 60_000) } }] },
    data: { clienteAviso: "enviando", clienteAvisoDetalle: null, clienteAvisoEn: new Date() },
  });
  if (r.count === 1) avisarCliente(p.id, tel, nombre, `Hola${nombre ? ` ${nombre}` : ""}, te escribimos de Benechito. ${pago}`, { datosPagoEn: new Date() });
  return null;
}
