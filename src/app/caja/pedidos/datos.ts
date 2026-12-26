import { prisma } from "@/lib/prisma";
import { ESTADOS_PEDIDO } from "@/lib/dominio/pedidos";
import { textoAviso } from "@/lib/dominio/avisos-pedido";
import { pideFactura, totalPedido } from "@/lib/dominio/cobro-pedido";

/** Avisos de la pantalla de pedidos después de tocar un botón. */
export const ERROR_COBRO: Record<string, string> = {
  caja: "Primero abre la caja: el pedido se cobra en el turno abierto.",
  medio: "Elige cómo paga el cliente.",
  precio: "Este pedido no tiene precio. Pide que lo completen en Pedidos antes de cobrarlo.",
  factura: "Para factura faltan datos del cliente (RUT, razón social o giro). Cóbralo con boleta o completa su ficha.",
  entregado: "Ese pedido ya estaba entregado.",
  pedido: "Ese pedido no se cobra aquí.",
};

/** Pedidos que prepara el LOCAL: retiro y despacho con moto (el reparto de ruta es del vendedor). */
export async function pedidosDelLocal() {
  const pedidos = await prisma.pedido.findMany({
    // Incluye pedidos antiguos sin destino definido.
    where: { estado: { notIn: ["entregado", "finalizado"] }, OR: [{ destino: { not: "reparto" } }, { destino: null }] },
    orderBy: { createdAt: "asc" },
    include: {
      negocio: { select: { nombreNegocio: true, whatsapp: true, latitud: true, longitud: true, direccion: true } },
      venta: { select: { estadoPago: true } },
      items: { include: { producto: { select: { nombre: true, fotoUrl: true } } } },
    },
  });
  return pedidos.map((p) => {
    const i = (ESTADOS_PEDIDO as readonly string[]).indexOf(p.estado);
    return {
      ...p,
      total: totalPedido(p.items),
      factura: pideFactura(p.notas),
      // Los pedidos antiguos traían "Comisión de preparación" en la nota: ya no se usa.
      notas: (p.notas ?? "").split(" · ").filter((t) => t && !t.startsWith("Comisión de preparación")).join(" · ") || null,
      aviso: textoAviso(p),
      // Lo que escribió el cliente, sin los datos que la pantalla ya muestra (tarifa, entrega, documento).
      nota: (p.notas ?? "").split(" · ").find((t) => t.startsWith("Nota: "))?.slice(6) ?? (/Tarifa: /.test(p.notas ?? "") ? null : p.notas),
      listo: p.estado === "listo",
      siguiente: i >= 0 && i < ESTADOS_PEDIDO.length - 1 ? ESTADOS_PEDIDO[i + 1] : null,
    };
  });
}
