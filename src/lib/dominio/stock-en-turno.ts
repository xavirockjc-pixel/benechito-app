import { esPromo } from "./promos-vendedor";
import { stockDelPedido, type EstadoStock, type StockLugar } from "./stock-pedidos";

type Pedido = { estado: string; fechaAgenda: Date | null; createdAt: Date; items: ({ id: string } & Parameters<typeof stockDelPedido>[0][number] & { producto: { seccion: string } })[] };

/**
 * El stock de Bodega alcanza una sola vez: se reparte entre los pedidos con reparto en orden, primero los
 * confirmados por su día y después los que faltan por confirmar. Así dos pedidos no cuentan la misma bolsa.
 * Lo usan el vendedor y la central, para que los dos digan lo mismo. Las promos van aparte: las arma el local.
 */
export function stockEnTurno(pedidos: Pedido[], bodega: StockLugar): Map<string, EstadoStock> {
  const turno = [...pedidos].sort((a, b) =>
    Number(a.estado === "solicitud") - Number(b.estado === "solicitud")
    || (a.fechaAgenda?.getTime() ?? Number.MAX_SAFE_INTEGER) - (b.fechaAgenda?.getTime() ?? Number.MAX_SAFE_INTEGER)
    || a.createdAt.getTime() - b.createdAt.getTime());
  const sueltos = turno.flatMap((p) => p.items.filter((it) => !esPromo(it))), estados = stockDelPedido(sueltos, bodega);
  return new Map(sueltos.map((it, i) => [it.id, estados[i]]));
}
