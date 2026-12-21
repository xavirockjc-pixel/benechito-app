import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { categoriaFormIcon, parseCampos, parseRespuestas, avisosDe } from "@/lib/dominio/checklists";
import { resumenChecklistsHoy } from "@/lib/dominio/checklists-hoy";

const fmtHora = (d: Date) => new Date(d).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });

export const dynamic = "force-dynamic";
const fmt = (d: Date) => new Date(d).toLocaleString("es-CL", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function RespuestasPage() {
  const respuestas = await prisma.formularioRespuesta.findMany({
    orderBy: { fecha: "desc" },
    take: 200,
    include: { formulario: { select: { nombre: true, categoria: true, campos: true } } },
  });
  const hoy = await resumenChecklistsHoy();
  const avisosHoy = [...hoy.checkins, ...hoy.revisiones].filter((r) => r.avisos.length);
  const revision = hoy.revisiones[0];

  return (
    <div>
      <Link href="/admin/formularios" className="text-sm font-semibold text-[#1479c4]">← Checklists</Link>
      <h1 className="mt-1 font-display text-2xl font-extrabold text-slate-900">📋 Checklists completados</h1>
      <p className="mb-4 text-sm text-slate-500">Historial con quién lo hizo y cuándo. Abre uno para imprimir o guardar en PDF.</p>

      {/* HOY: check-in de entrada, revisión de la mañana y avisos */}
      <section className="mb-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="font-extrabold text-slate-800">✋ Check-in de entrada hoy</p>
          <p className="text-sm text-slate-600">{hoy.equipo.length - hoy.faltanCheckin.length} de {hoy.equipo.length} listos</p>
          {hoy.faltanCheckin.length > 0 && <p className="mt-1 text-sm font-semibold text-amber-700">Faltan: {hoy.faltanCheckin.map((t) => t.nombre).join(", ")}</p>}
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="font-extrabold text-slate-800">🌡️ Revisión de la mañana (bodega)</p>
          {revision
            ? <p className="text-sm text-slate-600">Hecha a las {fmtHora(revision.fecha)} por {revision.nombre}</p>
            : <p className="text-sm font-semibold text-amber-700">Pendiente</p>}
        </div>
        {avisosHoy.length > 0 && (
          <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-4 sm:col-span-2">
            <p className="font-extrabold text-red-800">⚠️ Fuera de lo normal hoy</p>
            <ul className="mt-1 space-y-1 text-sm text-red-800">
              {avisosHoy.flatMap((r) => r.avisos.map((a) => (
                <li key={`${r.id}-${a.campoId}`}>
                  <Link href={`/admin/formularios/respuestas/${r.id}`} className="underline">{r.nombre} · {fmtHora(r.fecha)}</Link>: {a.label} ({a.valor})
                </li>
              )))}
            </ul>
          </div>
        )}
      </section>

      {respuestas.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">Todavía no hay checklists completados.</p>
      ) : (
        <div className="space-y-2">
          {respuestas.map((r) => (
            <Link key={r.id} href={`/admin/formularios/respuestas/${r.id}`} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <span className="min-w-0">
                <span className="block truncate font-bold text-slate-800">{categoriaFormIcon[r.formulario.categoria] ?? "✅"} {r.formulario.nombre}</span>
                <span className="block text-xs text-slate-500">{r.usuarioNombre ?? "—"} · {fmt(r.fecha)}</span>
                {(() => {
                  const n = avisosDe(parseCampos(r.formulario.campos), parseRespuestas(r.respuestas)).length;
                  return n > 0 ? <span className="block text-xs font-bold text-red-700">⚠️ {n} fuera de lo normal</span> : null;
                })()}
              </span>
              <span className="shrink-0 text-sm font-bold text-[#1479c4]">Ver →</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
