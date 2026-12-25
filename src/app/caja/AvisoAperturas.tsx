import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionAbierta } from "./actions";
import { turnoCajaVecinaHoy } from "@/lib/dominio/caja-vecina-hoy";

// Recuerda abrir la Caja Local y la Caja Vecina al empezar el día.
export default async function AvisoAperturas() {
  const hoy0 = new Date(); hoy0.setHours(0, 0, 0, 0);
  const [sesionLocal, turnoCV, usaCV] = await Promise.all([
    sesionAbierta(),
    turnoCajaVecinaHoy(),
    // ¿Usan Caja Vecina? Solo recordamos abrirla si hay historial (si nunca la usan, no molesta).
    prisma.movimientoCajaVecina.findFirst({ where: { fecha: { lt: hoy0 } }, select: { id: true } }),
  ]);

  const faltaLocal = !sesionLocal;
  // Falta abrirla si no hay un turno abierto (aunque sea de otro día) ni se abrió hoy.
  const faltaCV = !turnoCV.abiertaAhora && !turnoCV.aperturaHoy && !!usaCV;
  if (!faltaLocal && !faltaCV) return null;

  return (
    <div className="mb-4 space-y-2">
      {faltaLocal && (
        <Link href="/caja" className="flex items-center justify-between gap-3 rounded-2xl bg-[#ffe2bd] px-4 py-3 text-[15px] font-bold text-[#5a3000]">
          La caja está cerrada<span className="shrink-0 font-extrabold underline">Abrir</span>
        </Link>
      )}
      {faltaCV && (
        <Link href="/caja/vecina" className="flex items-center justify-between gap-3 rounded-2xl bg-[#d9edfb] px-4 py-3 text-[15px] font-bold text-[#0d3f69]">
          Caja Vecina sin abrir<span className="shrink-0 font-extrabold underline">Abrir</span>
        </Link>
      )}
    </div>
  );
}
