import { prisma } from "@/lib/prisma";
import { ESTADOS_CERRADOS } from "./pedidos";
import { stockDelLocalParaPedidos, stockDelPedido } from "./stock-pedidos";

/**
 * Las promociones se arman en el local, aunque después las lleve el vendedor. Aquí salen los pedidos con
 * reparto, ya confirmados, que traen una promo. Marcarla armada no mueve stock ni le escribe al cliente.
 */
export const CON_PROMO = { destino: "reparto", items: { some: { producto: { seccion: "promo" } } } } as const;
const POR_ARMAR = { ...CON_PROMO, estado: { notIn: [...ESTADOS_CERRADOS, "solicitud"] } };

export const esPromo = (it: { producto: { seccion: string } }) => it.producto.seccion === "promo";

export async function promosParaArmar() {
  const [pedidos, stock] = await Promise.all([
    prisma.pedido.findMany({
      where: POR_ARMAR, orderBy: [{ fechaAgenda: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
      include: { negocio: { select: { nombreNegocio: true, comuna: true } }, items: { include: { producto: { select: { id: true, nombre: true, sku: true, seccion: true, componentesPromo: true, fotoUrl: true, fotoCaja: true } } } } },
    }),
    stockDelLocalParaPedidos(),
  ]);
  return pedidos.map((p) => {
    const promos = p.items.filter(esPromo), st = stockDelPedido(promos, stock);
    return {
      id: p.id, nombre: p.negocio?.nombreNegocio ?? "Cliente", comuna: (p.comuna || p.negocio?.comuna || "").replace(/^—$/, ""), llego: p.createdAt, dia: p.fechaAgenda, armada: Boolean(p.promoArmadaEn), armadaPor: p.promoArmadaPor,
      promos: promos.map((it, i) => ({ ...it, stock: st[i] })), resto: p.items.filter((it) => !esPromo(it)).map((it) => ({ cantidad: it.cantidad, nombre: it.producto.nombre })),
    };
  });
}
export type PromoParaArmar = Awaited<ReturnType<typeof promosParaArmar>>[number];

export async function marcarArmada(pedidoId: string, por: string | null) {
  await prisma.pedido.updateMany({ where: { id: pedidoId, ...POR_ARMAR, promoArmadaEn: por ? null : { not: null } }, data: { promoArmadaEn: por ? new Date() : null, promoArmadaPor: por } });
}

/** Lo que el local tiene pendiente: los suyos y las promos por armar. `nuevos` = lo que nadie ha empezado y tiene que sonar. */
export async function pendientesDelLocal(): Promise<{ pendientes: number; nuevos: string[] }> {
  const [suyos, promos] = await Promise.all([
    // El reparto es del vendedor. Incluye pedidos antiguos sin destino definido.
    prisma.pedido.findMany({ where: { estado: { notIn: ESTADOS_CERRADOS }, OR: [{ destino: { not: "reparto" } }, { destino: null }] }, select: { id: true, estado: true } }),
    prisma.pedido.findMany({ where: { ...POR_ARMAR, promoArmadaEn: null }, select: { id: true } }),
  ]);
  return { pendientes: suyos.length + promos.length, nuevos: [...suyos.filter((p) => p.estado === "solicitud").map((p) => p.id), ...promos.map((p) => claveArmar(p.id))] };
}
export const claveArmar = (id: string) => `${id}:armar`;
