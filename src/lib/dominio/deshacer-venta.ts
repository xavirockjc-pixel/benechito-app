// Quitar una venta: todo o nada. Si algo falla, no se toca ni la venta ni el stock.

import { prisma } from "@/lib/prisma";
import { aplicarPago } from "./pedidosya-datos";
import { reabrirPedido } from "./venta-local";

export type Deshecha = { ok: true } | { ok: false; motivo: "no_esta" | "emitida" | "fallo" };

export const NO_SE_PUDO: Record<string, string> = {
  no_esta: "La venta ya no existe.",
  emitida: "Esa venta ya tiene su boleta o factura emitida, así que no se puede eliminar.",
  fallo: "No se pudo. La venta y el stock quedaron como estaban.",
};

/**
 * Devuelve el stock que la venta descontó y la borra con su documento, sus pagos y su detalle.
 * La venta se aparta primero: dos toques a la vez no devuelven el stock dos veces.
 */
export async function deshacerVentaEntera(o: { ventaId: string; accion: "eliminar" | "anular" | "deshacer"; por?: string; aunqueEmitida?: boolean }): Promise<Deshecha> {
  const { ventaId } = o;
  try {
    return await prisma.$transaction(async (tx): Promise<Deshecha> => {
      await tx.$queryRaw`SELECT id FROM "Venta" WHERE id = ${ventaId} FOR UPDATE`;
      const venta = await tx.venta.findUnique({
        where: { id: ventaId },
        select: { total: true, pedidoId: true, documentos: { select: { estado: true } }, pedidosYa: { select: { pagoId: true } } },
      });
      if (!venta) return { ok: false, motivo: "no_esta" };
      if (!o.aunqueEmitida && venta.documentos.some((d) => ["emitido", "enviado"].includes(d.estado))) return { ok: false, motivo: "emitida" };

      const movs = await tx.movimientoStock.findMany({ where: { referencia: ventaId, tipo: "venta" } });
      for (const m of movs) {
        if (!m.ubicacionOrigenId) continue;
        await tx.stock.upsert({
          where: { productoId_ubicacionId: { productoId: m.productoId, ubicacionId: m.ubicacionOrigenId } },
          update: { cantidad: { increment: m.cantidad } },
          create: { productoId: m.productoId, ubicacionId: m.ubicacionOrigenId, cantidad: m.cantidad },
        });
      }
      await tx.movimientoStock.deleteMany({ where: { referencia: ventaId } });
      await tx.documentoVenta.deleteMany({ where: { ventaId } });
      // Lo que se había apuntado y quedó en esta venta vuelve a estar pendiente.
      await tx.apunteCaja.updateMany({ where: { ventaId }, data: { estado: "pendiente", ventaId: null, resueltoEn: null } });
      await tx.cambioPago.deleteMany({ where: { ventaId } });
      await tx.auditoria.create({
        data: { accion: o.accion, entidad: "Venta", entidadId: ventaId, detalle: JSON.stringify({ total: Number(venta.total), lineasRepuestas: movs.length, por: o.por ?? "?" }) },
      });
      await tx.venta.delete({ where: { id: ventaId } });
      await reabrirPedido(tx, venta.pedidoId);
      if (venta.pedidosYa?.pagoId) await aplicarPago(tx, venta.pedidosYa.pagoId); // rehace el cuadre de ese pago
      return { ok: true };
    }, { timeout: 15_000 });
  } catch (e) {
    console.error("[deshacer venta]", e instanceof Error ? e.message : "error");
    return { ok: false, motivo: "fallo" };
  }
}
