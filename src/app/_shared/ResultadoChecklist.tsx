import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { parseCampos, parseRespuestas, avisosDe } from "@/lib/dominio/checklists";

/** Pantalla después de guardar: "todo en orden" o qué hacer con cada cosa fuera de lo normal. */
export default async function ResultadoChecklist({ id, seguir, textoSeguir }: { id: string; seguir: string; textoSeguir: string }) {
  const r = await prisma.formularioRespuesta.findUnique({ where: { id }, include: { formulario: { select: { campos: true } } } });
  if (!r) return null;
  const avisos = avisosDe(parseCampos(r.formulario.campos), parseRespuestas(r.respuestas));

  return (
    <div className="space-y-3">
      {avisos.length === 0 ? (
        <div className="rounded-2xl border-2 border-green-300 bg-green-50 p-5 text-center">
          <p className="text-4xl">✅</p>
          <p className="mt-1 text-lg font-extrabold text-green-800">Todo en orden{r.usuarioNombre ? `, ${r.usuarioNombre}` : ""}</p>
          <p className="text-sm text-green-700">Quedó guardado con la hora. ¡Buen turno!</p>
        </div>
      ) : (
        <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-4">
          <p className="text-lg font-extrabold text-red-800">⚠️ {avisos.length === 1 ? "Hay 1 cosa por arreglar" : `Hay ${avisos.length} cosas por arreglar`}</p>
          <p className="mb-2 text-xs text-red-700">Quedó guardado y el aviso le llega al panel.</p>
          <ul className="space-y-2">
            {avisos.map((a) => (
              <li key={a.campoId} className="rounded-xl bg-white p-3 text-sm">
                <p className="font-bold text-slate-800">{a.label} <span className="text-red-700">({a.valor})</span></p>
                <p className="mt-0.5 font-semibold text-red-700">→ {a.queHacer}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Link href={seguir} className="block rounded-2xl bg-slate-800 py-3.5 text-center text-base font-extrabold text-white">{textoSeguir}</Link>
    </div>
  );
}
