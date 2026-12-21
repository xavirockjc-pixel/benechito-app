// Estado del día de los checklists rápidos (check-in de entrada y revisión de bodega).
import { prisma } from "@/lib/prisma";
import { parseCampos, parseRespuestas, avisosDe, CHECKIN_ENTRADA_ID, REVISION_BODEGA_ID, type AvisoChecklist } from "./checklists";

export type RespuestaHoy = {
  id: string;
  fecha: Date;
  nombre: string;
  trabajadorId: string | null;
  avisos: AvisoChecklist[];
  notas: string | null;
};

/** Medianoche de hoy (el servidor corre en hora de Chile). */
export function medianocheHoy(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Respuestas de hoy de una plantilla, con sus avisos ya calculados (más nuevas primero). */
export async function respuestasDeHoy(formularioId: string): Promise<RespuestaHoy[]> {
  const form = await prisma.formulario.findUnique({ where: { id: formularioId }, select: { campos: true } });
  if (!form) return [];
  const campos = parseCampos(form.campos);
  const rs = await prisma.formularioRespuesta.findMany({
    where: { formularioId, fecha: { gte: medianocheHoy() } },
    orderBy: { fecha: "desc" },
  });
  return rs.map((r) => {
    const resp = parseRespuestas(r.respuestas);
    return {
      id: r.id,
      fecha: r.fecha,
      nombre: r.usuarioNombre ?? "—",
      trabajadorId: resp.__trabajadorId ?? null,
      avisos: avisosDe(campos, resp),
      notas: r.notas,
    };
  });
}

/** Trabajadores de producción (los mismos que registran producción en el tablet). */
export async function equipoProduccion() {
  return prisma.trabajador.findMany({
    where: { activo: true, cargo: { in: ["operario", "otro"] } },
    select: { id: true, nombre: true },
    orderBy: { nombre: "asc" },
  });
}

/** Resumen del día para avisos en las apps y el panel. */
export async function resumenChecklistsHoy() {
  const [equipo, checkins, revisiones] = await Promise.all([
    equipoProduccion(),
    respuestasDeHoy(CHECKIN_ENTRADA_ID),
    respuestasDeHoy(REVISION_BODEGA_ID),
  ]);
  const hechos = new Set(checkins.map((c) => c.trabajadorId).filter(Boolean));
  const faltanCheckin = equipo.filter((t) => !hechos.has(t.id));
  return { equipo, checkins, revisiones, faltanCheckin };
}
