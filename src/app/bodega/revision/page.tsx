import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { parseCampos, REVISION_BODEGA_ID } from "@/lib/dominio/checklists";
import { respuestasDeHoy } from "@/lib/dominio/checklists-hoy";
import ChecklistRapido from "@/app/_shared/ChecklistRapido";
import ResultadoChecklist from "@/app/_shared/ResultadoChecklist";

export const dynamic = "force-dynamic";
const fmtHora = (d: Date) => new Date(d).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });

/** Revisión de la mañana del bodeguero: temperaturas de cámaras, estado del helado y máquinas. */
export default async function RevisionBodegaPage({ searchParams }: { searchParams: Promise<{ r?: string; otra?: string }> }) {
  const { r, otra } = await searchParams;
  const volver = "/bodega/revision";

  if (r) {
    return (
      <div>
        <h1 className="mb-3 font-display text-xl font-extrabold text-slate-900">🌡️ Revisión de la mañana</h1>
        <ResultadoChecklist id={r} seguir="/bodega" textoSeguir="Volver a bodega" />
      </div>
    );
  }

  const form = await prisma.formulario.findUnique({ where: { id: REVISION_BODEGA_ID } });
  if (!form || !form.activo) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
        La revisión de la mañana no está activa. Se activa desde el panel (Checklists / BPM).
      </p>
    );
  }

  const hoy = await respuestasDeHoy(REVISION_BODEGA_ID);
  const ultima = hoy[0];

  if (ultima && !otra) {
    return (
      <div className="space-y-3">
        <h1 className="font-display text-xl font-extrabold text-slate-900">🌡️ Revisión de la mañana</h1>
        <div className={`rounded-2xl border-2 p-4 ${ultima.avisos.length ? "border-red-300 bg-red-50" : "border-green-300 bg-green-50"}`}>
          <p className="font-extrabold text-slate-800">Hecha hoy a las {fmtHora(ultima.fecha)} por {ultima.nombre}</p>
          <p className={`text-sm font-semibold ${ultima.avisos.length ? "text-red-700" : "text-green-700"}`}>
            {ultima.avisos.length ? `⚠️ ${ultima.avisos.length} por arreglar` : "✓ Todo en orden"}
          </p>
          {ultima.avisos.length > 0 && (
            <ul className="mt-2 space-y-1 text-sm text-red-800">
              {ultima.avisos.map((a) => <li key={a.campoId}>• {a.label} ({a.valor}) → {a.queHacer}</li>)}
            </ul>
          )}
        </div>
        <Link href="/bodega/maquinas" className="block rounded-2xl border border-blue-200 bg-blue-50 py-3 text-center text-sm font-bold text-blue-700">
          ➕ Agregar o cambiar máquinas
        </Link>
        <Link href={`${volver}?otra=1`} className="block rounded-2xl border border-slate-300 bg-white py-3 text-center text-sm font-bold text-slate-700">
          Hacer otra revisión (por ejemplo, después de arreglar algo)
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="font-display text-xl font-extrabold text-slate-900">🌡️ Revisión de la mañana</h1>
      <p className="mb-3 text-sm text-slate-500">Mira el termómetro de cada cámara, anota el número y responde Sí o No.</p>
      <ChecklistRapido formularioId={form.id} campos={parseCampos(form.campos)} volver={volver} acento="#1d4ed8" enlaceMaquinas="/bodega/maquinas" />
    </div>
  );
}
