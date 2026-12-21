import Link from "next/link";
import { CHECKIN_ENTRADA_ID, REVISION_BODEGA_ID } from "@/lib/dominio/checklists";
import { equipoProduccion, respuestasDeHoy } from "@/lib/dominio/checklists-hoy";

/**
 * Recuadro en el inicio de Producción o Bodega: quién falta del check-in de entrada,
 * o si la revisión de la mañana ya se hizo. Un toque lleva a responderlo.
 */
export default async function AvisoChecklistHoy({ area }: { area: "produccion" | "bodega" }) {
  try {
    if (area === "produccion") {
      const [equipo, hoy] = await Promise.all([equipoProduccion(), respuestasDeHoy(CHECKIN_ENTRADA_ID)]);
      if (equipo.length === 0) return null;
      const hechos = new Set(hoy.map((h) => h.trabajadorId));
      const faltan = equipo.filter((t) => !hechos.has(t.id));
      const conAvisos = hoy.filter((h) => h.avisos.length).length;
      const completo = faltan.length === 0;
      return (
        <Link href="/produccion/checkin" className={`block rounded-2xl border-2 p-4 shadow-sm active:opacity-90 ${completo && !conAvisos ? "border-green-300 bg-green-50" : "border-amber-400 bg-amber-50"}`}>
          <p className={`text-sm font-extrabold ${completo && !conAvisos ? "text-green-800" : "text-amber-800"}`}>
            ✋ Check-in de entrada: {equipo.length - faltan.length} de {equipo.length} listos
          </p>
          {!completo && <p className="text-xs text-amber-700">Faltan: {faltan.map((t) => t.nombre).join(", ")}. Toca para hacerlo.</p>}
          {conAvisos > 0 && <p className="text-xs font-bold text-red-700">⚠️ {conAvisos} con algo por arreglar</p>}
        </Link>
      );
    }
    const hoy = await respuestasDeHoy(REVISION_BODEGA_ID);
    const ultima = hoy[0];
    const hora = ultima ? new Date(ultima.fecha).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" }) : "";
    const bien = ultima && ultima.avisos.length === 0;
    return (
      <Link href="/bodega/revision" className={`block rounded-2xl border-2 p-4 shadow-sm active:opacity-90 ${bien ? "border-green-300 bg-green-50" : ultima ? "border-red-300 bg-red-50" : "border-amber-400 bg-amber-50"}`}>
        <p className={`text-sm font-extrabold ${bien ? "text-green-800" : ultima ? "text-red-800" : "text-amber-800"}`}>
          🌡️ Revisión de la mañana: {!ultima ? "pendiente" : bien ? `✓ hecha a las ${hora}` : `⚠️ ${ultima.avisos.length} por arreglar`}
        </p>
        <p className="text-xs text-slate-600">{!ultima ? "Temperaturas de cámaras, helados y máquinas. Toca para hacerla." : `Por ${ultima.nombre}. Toca para ver.`}</p>
      </Link>
    );
  } catch {
    // Si la tabla o la plantilla no están (antes de la migración), no se muestra nada.
    return null;
  }
}
