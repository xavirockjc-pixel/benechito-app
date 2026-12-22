import Link from "next/link";
import { prisma } from "@/lib/prisma";
import {
  parseCampos, esMaquina, nombreMaquina, tipoDeMaquina, rangoTexto, TIPOS_MAQUINA, REVISION_BODEGA_ID,
  type CampoForm, type TipoMaquina,
} from "@/lib/dominio/checklists";
import { agregarMaquina, guardarMaquina, quitarMaquina } from "./actions";

export const dynamic = "force-dynamic";

const inputCls = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-800";
const MENSAJES: Record<string, string> = {
  agregada: "✓ Máquina agregada. Ya sale en la revisión de la mañana.",
  guardada: "✓ Cambios guardados.",
  quitada: "✓ Máquina quitada de la revisión.",
};

function SelectTipo({ valor }: { valor?: TipoMaquina }) {
  return (
    <select name="tipo" defaultValue={valor ?? "congelador"} className={inputCls}>
      {(Object.keys(TIPOS_MAQUINA) as TipoMaquina[]).map((t) => <option key={t} value={t}>{TIPOS_MAQUINA[t].label}</option>)}
    </select>
  );
}

/** El bodeguero agrega, renombra o quita máquinas del control de temperatura. */
export default async function MaquinasPage({ searchParams }: { searchParams: Promise<{ ok?: string; editar?: string }> }) {
  const { ok, editar } = await searchParams;
  const form = await prisma.formulario.findUnique({ where: { id: REVISION_BODEGA_ID }, select: { campos: true } });
  if (!form) {
    return <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">La revisión de la mañana no existe todavía.</p>;
  }
  const maquinas = parseCampos(form.campos).filter(esMaquina);
  const sectores = [...new Set(maquinas.map((m) => m.sector).filter(Boolean) as string[])];
  const porSector = new Map<string, CampoForm[]>();
  for (const m of maquinas) {
    const k = m.sector || "Sin sector";
    if (!porSector.has(k)) porSector.set(k, []);
    porSector.get(k)!.push(m);
  }

  return (
    <div className="space-y-4">
      <div>
        <Link href="/bodega/revision" className="text-sm font-semibold text-blue-700">← Revisión de la mañana</Link>
        <h1 className="mt-1 font-display text-xl font-extrabold text-slate-900">🌡️ Máquinas del control de temperatura</h1>
        <p className="text-sm text-slate-500">Lo que agregues aquí sale cada mañana en la revisión.</p>
      </div>

      {ok && MENSAJES[ok] && <p className="rounded-xl bg-green-100 px-4 py-3 text-center text-sm font-bold text-green-700">{MENSAJES[ok]}</p>}

      {/* Agregar */}
      <form action={agregarMaquina} className="rounded-2xl border-2 border-blue-200 bg-blue-50 p-4">
        <p className="font-extrabold text-blue-900">➕ Agregar máquina</p>
        <label className="mt-2 block text-sm font-bold text-slate-700">Nombre o número
          <input name="nombre" required maxLength={60} placeholder="Ej: Cámara 3, Congelador vitrina, Paletera 1" className={inputCls} />
        </label>
        <label className="mt-2 block text-sm font-bold text-slate-700">Sector o lugar
          <input name="sector" list="sectores" maxLength={40} placeholder="Ej: Villa Mora, Jovilo, Local" className={inputCls} />
          <datalist id="sectores">{sectores.map((s) => <option key={s} value={s} />)}</datalist>
        </label>
        <label className="mt-2 block text-sm font-bold text-slate-700">Qué se revisa
          <SelectTipo />
        </label>
        <button className="mt-3 w-full rounded-xl bg-blue-700 py-3 text-base font-extrabold text-white active:brightness-95">Agregar</button>
      </form>

      {/* Lista por sector */}
      {maquinas.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">Todavía no hay máquinas.</p>
      ) : (
        [...porSector.entries()].map(([sector, lista]) => (
          <section key={sector} className="space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-wide text-slate-500">📍 {sector}</p>
            {lista.map((m) => {
              const tipo = tipoDeMaquina(m);
              const nombre = nombreMaquina(m);
              if (editar === m.id) {
                return (
                  <div key={m.id} className="rounded-2xl border border-slate-300 bg-white p-3 shadow-sm">
                    <form action={guardarMaquina}>
                      <input type="hidden" name="id" value={m.id} />
                      <label className="block text-sm font-bold text-slate-700">Nombre o número
                        <input name="nombre" required maxLength={60} defaultValue={nombre} className={inputCls} />
                      </label>
                      <label className="mt-2 block text-sm font-bold text-slate-700">Sector o lugar
                        <input name="sector" list="sectores" maxLength={40} defaultValue={m.sector ?? ""} className={inputCls} />
                      </label>
                      <label className="mt-2 block text-sm font-bold text-slate-700">Qué se revisa
                        <SelectTipo valor={tipo} />
                      </label>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <Link href="/bodega/maquinas" className="rounded-xl border border-slate-300 py-2.5 text-center text-sm font-bold text-slate-600">Cancelar</Link>
                        <button className="rounded-xl bg-blue-700 py-2.5 text-sm font-extrabold text-white">Guardar</button>
                      </div>
                    </form>
                    <form action={quitarMaquina} className="mt-2">
                      <input type="hidden" name="id" value={m.id} />
                      <button className="w-full rounded-xl border border-red-200 bg-red-50 py-2 text-sm font-bold text-red-700">Quitar esta máquina</button>
                    </form>
                  </div>
                );
              }
              return (
                <div key={m.id} className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                  <span className="min-w-0">
                    <span className="block font-bold text-slate-800">{nombre}</span>
                    <span className="block text-xs text-slate-500">
                      {tipo === "sin_temperatura" ? "Solo ver que funcione" : `Lo normal: ${rangoTexto(m)}`}
                    </span>
                  </span>
                  <Link href={`/bodega/maquinas?editar=${m.id}`} className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-600">Cambiar</Link>
                </div>
              );
            })}
          </section>
        ))
      )}
    </div>
  );
}
