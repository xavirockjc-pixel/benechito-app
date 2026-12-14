import { prisma } from "@/lib/prisma";
import { turnoCajaVecina } from "./caja-turno";

/** Movimientos de Caja Vecina de hoy y su turno actual (desde la última apertura). */
export async function turnoCajaVecinaHoy() {
  const hoy0 = new Date(); hoy0.setHours(0, 0, 0, 0);
  const movsDia = await prisma.movimientoCajaVecina.findMany({ where: { fecha: { gte: hoy0 } }, orderBy: { fecha: "desc" } });
  return { movsDia, ...turnoCajaVecina(movsDia) };
}
