import { prisma } from "@/lib/prisma";
import type { Disponibilidad } from "@/lib/disponibilidad-ui";

export { ETIQUETA_DISP, type Disponibilidad } from "@/lib/disponibilidad-ui";

/**
 * Disponibilidad para la tienda y la página de mayoristas, leída del stock que ya
 * registra Bodega (la ubicación tipo "bodega"). No inventa nada: si un producto no
 * tiene fila de stock en bodega, no se muestra aviso (queda "consultar").
 */

/** Unidades en bodega por producto (solo los que bodega cuenta). */
export async function stockBodegaPorProducto(ids: string[]): Promise<Map<string, number>> {
  const mapa = new Map<string, number>();
  if (ids.length === 0) return mapa;
  const bodegas = await prisma.ubicacion.findMany({ where: { tipo: "bodega", activo: true }, select: { id: true } });
  if (bodegas.length === 0) return mapa;
  const filas = await prisma.stock.findMany({
    where: { productoId: { in: ids }, ubicacionId: { in: bodegas.map((b) => b.id) } },
    select: { productoId: true, cantidad: true },
  });
  for (const f of filas) mapa.set(f.productoId, (mapa.get(f.productoId) ?? 0) + Math.max(0, f.cantidad));
  return mapa;
}

/** Hay = alcanza para al menos 2 pedidos mínimos; pocas = algo; encargo = 0 en bodega. */
export function estadoDisponible(unidades: number | undefined, minimo: number): Disponibilidad {
  if (unidades === undefined) return null;
  if (unidades <= 0) return "encargo";
  if (unidades < Math.max(1, minimo) * 2) return "pocas";
  return "hay";
}
