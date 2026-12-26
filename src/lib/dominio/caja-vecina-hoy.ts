import { prisma } from "@/lib/prisma";
import { turnoCajaVecina } from "./caja-turno";
import { detalleSinContar, quedoDeCierre, resumenTurnoCV } from "./caja-vecina";

const inicioDeHoy = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

async function movsDelTurno() {
  const ultimaApertura = await prisma.movimientoCajaVecina.findFirst({ where: { tipo: "apertura" }, orderBy: { fecha: "desc" } });
  return ultimaApertura
    ? prisma.movimientoCajaVecina.findMany({ where: { fecha: { gte: ultimaApertura.fecha } }, orderBy: { fecha: "desc" } })
    : [];
}

/**
 * Si la Caja Vecina quedó abierta de un día anterior, se cierra sola con lo registrado.
 * Nadie la contó, así que el cierre queda marcado "sin contar" y no dice que cuadró.
 * El id sale de la apertura: aunque lo pidan dos a la vez, hay un solo cierre.
 */
export async function cerrarVecinaPendiente(): Promise<boolean> {
  const turno = turnoCajaVecina(await movsDelTurno());
  if (!turno.apertura || turno.cerrada || turno.movs[0].fecha >= inicioDeHoy()) return false;
  // Se cierra al final del último día en que se usó.
  const fecha = new Date(turno.movs[0].fecha); fecha.setHours(23, 59, 59, 999);
  const id = `sola-${turno.apertura.id}`;
  const r = await prisma.movimientoCajaVecina.createMany({
    data: [{ id, fecha, tipo: "cierre", monto: 0, detalle: detalleSinContar(resumenTurnoCV(turno.movs, turno.apertura, null)) }],
    skipDuplicates: true,
  });
  return r.count === 1;
}

/**
 * Turno ACTUAL de Caja Vecina: desde la última apertura. Si era de un día anterior y
 * nadie lo cerró, aquí ya viene cerrado solo: nunca hay que cerrar lo de otro día.
 *
 * Devuelve también el último cierre (lo que quedó en efectivo y en la máquina), para
 * que la apertura siguiente parta de ahí, y el resumen del turno.
 */
export async function turnoCajaVecinaHoy() {
  await cerrarVecinaPendiente();
  const movsTurno = await movsDelTurno();
  const turno = turnoCajaVecina(movsTurno);
  const ultimoCierre = turno.cierre ?? (await prisma.movimientoCajaVecina.findFirst({ where: { tipo: "cierre" }, orderBy: { fecha: "desc" } }));
  const hoy0 = inicioDeHoy();
  return {
    movsDia: movsTurno,
    ...turno,
    /** El turno sigue abierto (se pueden registrar movimientos y falta cerrarlo). */
    abiertaAhora: Boolean(turno.apertura && !turno.cerrada),
    aperturaHoy: Boolean(turno.apertura && turno.apertura.fecha >= hoy0),
    /** Se cerró hoy: abrir de nuevo no es lo que toca. */
    cierreHoy: Boolean(turno.cierre && turno.cierre.fecha >= hoy0),
    resumen: resumenTurnoCV(turno.movs, turno.apertura, turno.cierre),
    /** Lo que quedó en el último cierre: con eso parte la apertura siguiente. */
    quedo: quedoDeCierre(ultimoCierre),
  };
}
