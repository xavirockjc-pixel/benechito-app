import { prisma } from "@/lib/prisma";
import { ESTADOS_CERRADOS, SIN_ENTREGAR } from "@/lib/dominio/pedidos";
import { textoAviso } from "@/lib/dominio/avisos-pedido";
import { pideFactura, totalPedido } from "@/lib/dominio/cobro-pedido";
import { empiezaAContar } from "@/lib/dominio/demora-pedido";
import { textoCliente } from "@/lib/dominio/estado-pedido";
import { primerNombre } from "@/lib/dominio/cierre-pedido";
import { opcionesDia } from "@/lib/dominio/dias-pedido";
import { esReparto } from "@/lib/dominio/pagar-pedido";
import { stockDelLocalParaPedidos, stockDelPedido } from "@/lib/dominio/stock-pedidos";

/** Avisos de la pantalla de pedidos después de tocar un botón. */
export const ERROR_COBRO: Record<string, string> = {
  caja: "Primero abre la caja: el pedido se cobra en el turno abierto.",
  medio: "Elige cómo paga el cliente.",
  precio: "Este pedido no tiene precio. Pide que lo completen en Pedidos antes de cobrarlo.",
  factura: "Para la factura falta el RUT o a dónde mandarla.",
  entregado: "Ese pedido ya estaba entregado.",
  pedido: "Ese pedido no se cobra aquí.",
  motivo: "Elige el motivo. Si es otro, escríbelo.",
  venta: "Ese pedido ya tiene una venta hecha. Anula la venta primero.",
  cerrado: "Ese pedido ya no estaba en la lista.",
  telefono: "Ese cliente no dejó WhatsApp.",
  dia: "Ese día u hora no sirve. El local tiene que estar abierto.",
  opciones: "No hay días para ofrecerle. Pon el día tú.",
  enlace: "No se pudo armar el enlace. Pon el día tú.",
  cuenta: "Falta la cuenta para transferir. La escribe el dueño en Pedidos online, Cuenta.",
};
export const HECHO: Record<string, string> = {
  cancelado: "Pedido cancelado.",
  quitado: "Listo, ya no está en la lista.",
  entregado: "Quedó como entregado.",
  devuelto: "El pedido volvió a la lista.",
  dia: "Listo, quedó con su día.",
  elige: "Le mandamos el enlace. Cuando elija el día, aparece aquí.",
  armada: "Quedó armada. El vendedor pasa a buscarla.",
  sinarmar: "Volvió a la lista por armar.",
  preguntado: "Le preguntamos al cliente. Queda esperando su respuesta.",
};

export type Grupo = "agendado" | "aceptar" | "espera" | "armar" | "listo" | "atrasado";
export const GRUPOS: { id: Grupo; titulo: string }[] = [
  { id: "aceptar", titulo: "Por confirmar" }, { id: "armar", titulo: "Por armar" }, { id: "listo", titulo: "Listos" },
  { id: "espera", titulo: "Esperan respuesta del cliente" }, { id: "agendado", titulo: "Esperan su día" }, { id: "atrasado", titulo: "Atrasados" },
];
// El reparto de ruta es del vendedor. Incluye pedidos antiguos sin destino definido.
const DEL_LOCAL = { OR: [{ destino: { not: "reparto" } }, { destino: null }] };

/** Pedidos que prepara el LOCAL: retiro y despacho con moto. */
export async function pedidosDelLocal() {
  const [pedidos, stock] = await Promise.all([prisma.pedido.findMany({
    where: { estado: { notIn: ESTADOS_CERRADOS }, ...DEL_LOCAL },
    orderBy: { createdAt: "asc" },
    include: {
      negocio: { select: { nombreNegocio: true, nombreContacto: true, tipoCliente: true, whatsapp: true, latitud: true, longitud: true, direccion: true, comuna: true } },
      venta: { select: { estadoPago: true } },
      items: { include: { producto: { select: { id: true, nombre: true, fotoUrl: true, fotoCaja: true, sku: true, seccion: true, componentesPromo: true } } } },
    },
  }), stockDelLocalParaPedidos()]);
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const manana = new Date(hoy); manana.setDate(manana.getDate() + 1);
  const para = (p: { fechaAgenda: Date | null; createdAt: Date }) => (p.fechaAgenda ?? p.createdAt).getTime();
  return pedidos.map((p) => {
    const nuevo = p.estado === "solicitud", listo = p.estado === "listo";
    const otroDia = Boolean(p.fechaAgenda && p.fechaAgenda >= manana);
    // Agendado sin día: espera a que haya, no está atrasado.
    const guardado = p.agendado && !p.fechaAgenda && (nuevo || p.estado === "confirmado");
    const atrasado = !guardado && (p.fechaAgenda ?? empiezaAContar(p)) < hoy;
    const grupo: Grupo = atrasado ? "atrasado" : p.esperaMotivo ? "espera" : nuevo ? "aceptar" : guardado ? "agendado" : listo ? "listo" : "armar";
    return {
      ...p, grupo, atrasado,
      total: totalPedido(p.items),
      // Lo que ya está listo se separó: el stock que queda no es de este pedido.
      stock: listo ? null : stockDelPedido(p.items, stock),
      reparto: esReparto(p.tipoEntrega), sector: (p.comuna || p.negocio?.comuna || "").replace(/^—$/, ""),
      dias: opcionesDia(esReparto(p.tipoEntrega), p.comuna || p.negocio?.comuna),
      pagadoYa: p.pagado || p.venta?.estadoPago === "pagado",
      nombre: primerNombre(p.negocio),
      productos: [...new Set(p.items.map((it) => `${it.producto.nombre}${it.sabor ? ` (${it.sabor.replace(/^\P{L}+/u, "")})` : ""}`))],
      factura: pideFactura(p.notas),
      // Los pedidos antiguos traían "Comisión de preparación" en la nota: ya no se usa.
      notas: (p.notas ?? "").split(" · ").filter((t) => t && !t.startsWith("Comisión de preparación")).join(" · ") || null,
      aviso: textoAviso(p),
      cliente: textoCliente(p),
      // Lo que escribió el cliente, sin los datos que la pantalla ya muestra (tarifa, entrega, documento).
      nota: (p.notas ?? "").split(" · ").find((t) => t.startsWith("Nota: "))?.slice(6) ?? (/Tarifa: /.test(p.notas ?? "") ? null : p.notas),
      listo,
      // Para otro día primero se acepta; para hoy, se acepta y se empieza de una vez.
      siguiente: listo ? null
        : nuevo && (otroDia || guardado) ? { estado: "confirmado", texto: "Confirmar" }
        : p.estado === "preparacion" ? { estado: "listo", texto: "Marcar listo" }
        : { estado: "preparacion", texto: nuevo ? "Confirmar y preparar" : "Empezar a preparar" },
    };
  }).sort((a, b) => para(a) - para(b));
}
export type PedidoLocal = Awaited<ReturnType<typeof pedidosDelLocal>>[number];

/** Lo cancelado y quitado en los últimos 7 días, para revisarlo o deshacerlo. */
export async function cerradosDelLocal() {
  const lista = await prisma.pedido.findMany({
    where: { cierreEn: { gte: new Date(Date.now() - 7 * 86_400_000) }, AND: [DEL_LOCAL, { OR: [{ estado: { in: SIN_ENTREGAR } }, { estado: "entregado", cierreAntes: { not: null }, venta: null }] }] },
    orderBy: { cierreEn: "desc" }, take: 30,
    select: { id: true, estado: true, cierreMotivo: true, cierrePor: true, cierreEn: true, pagado: true, clienteAviso: true, clienteAvisoDetalle: true, clienteAvisoEn: true, negocio: { select: { nombreNegocio: true } }, items: { select: { precioUnit: true, cantidad: true } } },
  });
  return lista.map((p) => ({ ...p, total: totalPedido(p.items), cliente: textoCliente(p) }));
}
