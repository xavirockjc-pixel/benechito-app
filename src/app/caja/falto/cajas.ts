import "server-only";
import { prisma } from "@/lib/prisma";

/** Las cajas a las que se les puede agregar una venta que faltó: la abierta y la última cerrada (hasta 3 días). */
export async function cajasParaAgregar() {
  const sala = (await prisma.ubicacion.findFirst({ where: { tipo: "sala" } })) ?? (await prisma.ubicacion.findFirst());
  if (!sala) return [];
  const [abierta, cerrada] = await Promise.all([
    prisma.sesionCaja.findFirst({ where: { ubicacionId: sala.id, estado: "abierta" }, orderBy: { fechaApertura: "asc" } }),
    prisma.sesionCaja.findFirst({ where: { ubicacionId: sala.id, estado: "cerrada", fechaCierre: { gte: new Date(Date.now() - 3 * 86_400_000) } }, orderBy: { fechaCierre: "desc" } }),
  ]);
  return [abierta, cerrada].filter((s) => s != null).map((s) => ({ id: s.id, ubicacionId: s.ubicacionId, apertura: s.fechaApertura, cierre: s.estado === "cerrada" ? s.fechaCierre : null, sesion: s }));
}
