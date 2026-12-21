import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { parseCampos, CHECKIN_ENTRADA_ID } from "@/lib/dominio/checklists";
import { equipoProduccion, respuestasDeHoy } from "@/lib/dominio/checklists-hoy";
import ChecklistRapido from "@/app/_shared/ChecklistRapido";
import ResultadoChecklist from "@/app/_shared/ResultadoChecklist";

export const dynamic = "force-dynamic";
const fmtHora = (d: Date) => new Date(d).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });

/** Check-in de entrada: cada trabajador toca su nombre y responde 6 preguntas con Sí / No. */
export default async function CheckinPage({ searchParams }: { searchParams: Promise<{ t?: string; r?: string }> }) {
  const { t, r } = await searchParams;
  const volver = "/produccion/checkin";

  if (r) {
    return (
      <div>
        <h1 className="mb-3 font-display text-xl font-extrabold text-slate-900">✋ Check-in de entrada</h1>
        <ResultadoChecklist id={r} seguir={volver} textoSeguir="Siguiente persona" />
      </div>
    );
  }

  const form = await prisma.formulario.findUnique({ where: { id: CHECKIN_ENTRADA_ID } });
  if (!form || !form.activo) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
        El check-in de entrada no está activo. Se activa desde el panel (Checklists / BPM).
      </p>
    );
  }

  const [equipo, hoy] = await Promise.all([equipoProduccion(), respuestasDeHoy(CHECKIN_ENTRADA_ID)]);
  const elegido = t ? equipo.find((p) => p.id === t) : undefined;

  if (elegido) {
    return (
      <div>
        <Link href={volver} className="text-sm font-semibold text-teal-700">← Cambiar de persona</Link>
        <h1 className="mt-1 font-display text-xl font-extrabold text-slate-900">Hola, {elegido.nombre} 👋</h1>
        <p className="mb-3 text-sm text-slate-500">Responde antes de entrar a la sala. Toca Sí o No.</p>
        <ChecklistRapido formularioId={form.id} campos={parseCampos(form.campos)} volver={volver} trabajador={elegido} />
      </div>
    );
  }

  const porPersona = new Map<string, (typeof hoy)[number]>();
  for (const h of hoy) if (h.trabajadorId && !porPersona.has(h.trabajadorId)) porPersona.set(h.trabajadorId, h);
  const listos = equipo.filter((p) => porPersona.has(p.id)).length;

  return (
    <div>
      <h1 className="font-display text-xl font-extrabold text-slate-900">✋ Check-in de entrada</h1>
      <p className="mb-3 text-sm text-slate-500">Al llegar, toca tu nombre. Listos hoy: <b>{listos} de {equipo.length}</b></p>
      {equipo.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
          No hay trabajadores de producción cargados. Se agregan en el panel (Equipo).
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {equipo.map((p) => {
            const h = porPersona.get(p.id);
            const estilo = !h
              ? "border-slate-200 bg-white text-slate-800"
              : h.avisos.length ? "border-red-300 bg-red-50 text-red-800" : "border-green-300 bg-green-50 text-green-800";
            return (
              <Link key={p.id} href={`${volver}?t=${p.id}`} className={`rounded-2xl border-2 px-3 py-4 text-center shadow-sm active:brightness-95 ${estilo}`}>
                <span className="block text-base font-extrabold">{p.nombre}</span>
                <span className="block text-xs font-semibold">
                  {!h ? "Toca para empezar" : h.avisos.length ? `⚠️ ${fmtHora(h.fecha)} · ${h.avisos.length} por arreglar` : `✓ ${fmtHora(h.fecha)}`}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
