import { prisma } from "@/lib/prisma";
import { APPS_AVISO, AVISOS } from "@/lib/dominio/avisos-app";

export const dynamic = "force-dynamic";

const cuando = (d: Date) => d.toLocaleString("es-CL", { timeZone: "America/Santiago", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Los avisos de cambios que salen dentro de cada app, y quién ya tocó OK. */
export default async function AvisosEquipoPage() {
  const [vistos, usuarios] = await Promise.all([
    prisma.avisoVisto.findMany({ orderBy: { fecha: "asc" } }),
    prisma.usuario.findMany({ where: { activo: true }, select: { id: true, nombre: true, rol: true }, orderBy: { nombre: "asc" } }),
  ]);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div><h1 className="text-xl font-extrabold text-slate-900">Avisos al equipo</h1><p className="text-sm text-slate-500">Salen solos dentro de cada app hasta que la persona toca OK.</p></div>
      {[...AVISOS].reverse().map((a) => {
        const app = APPS_AVISO[a.app], ya = vistos.filter((v) => v.avisoId === a.id), faltan = usuarios.filter((u) => app.roles.includes(u.rol) && !ya.some((v) => v.usuarioId === u.id));
        return (
          <section key={a.id} className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="font-extrabold text-slate-900">En {app.nombre}</h2>
            <p className="mt-1 text-sm font-bold text-slate-700">{a.titulo}</p>
            <ul className="mt-1 space-y-0.5 text-sm text-slate-600">{a.puntos.map((p) => <li key={p.titulo}><b>{p.titulo}:</b> {p.texto}</li>)}</ul>
            <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-100 text-sm">
              {ya.map((v) => <li key={v.id} className="flex justify-between gap-3 py-2"><span className="font-bold text-slate-900">{usuarios.find((u) => u.id === v.usuarioId)?.nombre ?? v.nombre}</span><span className="text-emerald-700">OK, {cuando(v.fecha)}</span></li>)}
              {faltan.map((u) => <li key={u.id} className="flex justify-between gap-3 py-2"><span className="font-bold text-slate-900">{u.nombre}</span><span className="text-slate-500">Todavía no lo ve</span></li>)}
              {ya.length + faltan.length === 0 && <li className="py-2 text-slate-500">Nadie usa esta app todavía.</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
