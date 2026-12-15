import { prisma } from "@/lib/prisma";
import { turnoCajaVecina } from "./caja-turno";
import { quedoDeCierre, resumenTurnoCV } from "./caja-vecina";

/**
 * Turno ACTUAL de Caja Vecina: desde la última apertura, sea del día que sea.
 * Antes solo se miraban los movimientos de hoy: un turno que quedó abierto ayer
 * "desaparecía" y la apertura no partía de lo que quedó al cerrar.
 *
 * Devuelve también el último cierre (lo que quedó en efectivo y en la máquina), para
 * que la apertura siguiente parta de ahí, y el resumen del turno.
 */
export async function turnoCajaVecinaHoy() {
  const ultimaApertura = await prisma.movimientoCajaVecina.findFirst({ where: { tipo: "apertura" }, orderBy: { fecha: "desc" } });
  const movsTurno = ultimaApertura
    ? await prisma.movimientoCajaVecina.findMany({ where: { fecha: { gte: ultimaApertura.fecha } }, orderBy: { fecha: "desc" } })
    : [];
  const turno = turnoCajaVecina(movsTurno);
  const ultimoCierre = turno.cierre ?? (await prisma.movimientoCajaVecina.findFirst({ where: { tipo: "cierre" }, orderBy: { fecha: "desc" } }));
  const hoy0 = new Date(); hoy0.setHours(0, 0, 0, 0);
  const abiertaDesdeAntes = Boolean(turno.apertura && !turno.cerrada && new Date(turno.apertura.fecha) < hoy0);
  const aperturaHoy = Boolean(turno.apertura && new Date(turno.apertura.fecha) >= hoy0);
  return {
    movsDia: movsTurno,
    ...turno,
    /** El turno sigue abierto (se pueden registrar movimientos y falta cerrarlo). */
    abiertaAhora: Boolean(turno.apertura && !turno.cerrada),
    abiertaDesdeAntes,
    aperturaHoy,
    resumen: resumenTurnoCV(turno.movs, turno.apertura, turno.cierre),
    /** Lo que quedó en el último cierre: con eso parte la apertura siguiente. */
    quedo: quedoDeCierre(ultimoCierre),
  };
}
