import { prisma } from "@/lib/prisma";
import { resumenCajaLocal, mensajeCierreLocal } from "./caja-local-resumen";
import { turnoCajaVecinaHoy } from "./caja-vecina-hoy";
import { mensajeCierreCV } from "./caja-vecina";
import { CUADRE_ACTIVO, cuadrarCaja, maquinaDeNotas, mensajeCuadre, type CajaVecinaParaCuadre } from "./cuadre-caja";

type SesionCerrada = Parameters<typeof resumenCajaLocal>[0] & { id: string; notas?: string | null };

/**
 * Arma todo lo del cierre de una caja del local YA cerrada: el resumen, la Caja Vecina
 * del mismo día (aparte, sin mezclar montos), el cuadre automático y el mensaje de
 * WhatsApp completo. Lo usan la pantalla "Caja cerrada" y el POS.
 */
export async function cierreCompleto(sesion: SesionCerrada) {
  const [ventas, movimientos, turnoCV] = await Promise.all([
    prisma.venta.findMany({ where: { sesionCajaId: sesion.id }, include: { pagos: true } }),
    prisma.movimientoCaja.findMany({ where: { sesionCajaId: sesion.id } }),
    turnoCajaVecinaHoy(),
  ]);
  const r = resumenCajaLocal(sesion, ventas, movimientos);
  const fecha = new Date(sesion.fechaCierre ?? new Date());
  const fechaTxt = fecha.toLocaleDateString("es-CL", { weekday: "long", day: "2-digit", month: "long" });

  // Caja Vecina del mismo día que el cierre del local (abierta hoy o cerrada hoy).
  const mismoDia = (f?: Date | string | null) => Boolean(f && new Date(f).toDateString() === fecha.toDateString());
  const cvDelDia = Boolean(turnoCV.apertura && (mismoDia(turnoCV.apertura.fecha) || mismoDia(turnoCV.cierre?.fecha) || (turnoCV.abiertaAhora && mismoDia(new Date()))));
  const cvCerrada = Boolean(turnoCV.cerrada && mismoDia(turnoCV.cierre?.fecha));
  const cv: CajaVecinaParaCuadre = cvDelDia
    ? {
        giros: turnoCV.resumen.giros,
        efectivoEsperado: turnoCV.resumen.efectivoEsperado,
        efectivoContado: cvCerrada ? turnoCV.resumen.efectivoContado : null,
      }
    : null;

  const cuadre = CUADRE_ACTIVO
    ? cuadrarCaja({ r, ventas, maquina: maquinaDeNotas(sesion.notas), cv })
    : null;

  const texto =
    mensajeCierreLocal(r, fechaTxt) +
    (cvCerrada ? "\n\n" + mensajeCierreCV(turnoCV.resumen, fechaTxt) : "") +
    (cuadre ? "\n\n" + mensajeCuadre(cuadre, r.debito) : "");

  return { r, ventas, turnoCV, cvCerrada, cuadre, texto, fecha, fechaTxt };
}
