"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { contar } from "../acciones";
import { Alerta, Foto, n0 } from "../Piezas";

export type Contable = { clase: "p" | "s"; id: string; nombre: string; hay: number; medida: string; foto?: string; fotoUrl?: string | null };

export default function ContarBodega({ secciones }: { secciones: { titulo: string; items: Contable[] }[] }) {
  const router = useRouter();
  const [cont, setCont] = useState<Record<string, string>>({});
  const [nota, setNota] = useState("");
  const [error, setError] = useState("");
  const [guardando, empezar] = useTransition();
  const clave = (i: Contable) => `${i.clase}:${i.id}`, todos = secciones.flatMap((s) => s.items);
  const contados = todos.filter((i) => cont[clave(i)]), distintos = contados.filter((i) => Number(cont[clave(i)]) !== i.hay);
  const guardar = () => empezar(async () => {
    setError("");
    const { r, distintos: d } = await contar(contados.map((i) => ({ clase: i.clase, id: i.id, hay: Number(cont[clave(i)]) })), nota);
    if (r.ok) { router.push(`/bodega/stock?ok=${d}`); window.scrollTo({ top: 0 }); } else setError(r.error);
  });

  return (
    <div className="mt-4 space-y-3">
      {secciones.map((s, k) => {
        const van = s.items.filter((i) => cont[clave(i)]).length;
        return (
          <details key={s.titulo} open={k === 0} className="l-mas l-carta">
            <summary><span className="font-display text-xl">{s.titulo}{van > 0 && <span className="ml-2 text-base text-[#0f5e9c] dark:text-[#8ccbf5]">{van} de {s.items.length}</span>}</span></summary>
            <ul className="mt-1 divide-y divide-slate-200">
              {s.items.map((i) => {
                const v = cont[clave(i)] ?? "", dif = v ? Number(v) - i.hay : 0;
                return (
                  <li key={clave(i)} className="flex items-center gap-3 py-3">
                    {i.foto && <Foto nombre={i.foto} url={i.fotoUrl} />}
                    <span className="min-w-0 flex-1 leading-tight"><b>{i.nombre}</b><br /><span className={`text-sm ${dif ? "font-bold text-[#8a4a00] dark:text-[#ffc27a]" : "text-slate-500"}`}>{dif > 0 ? `Sobran ${n0(dif)}` : dif < 0 ? `Faltan ${n0(-dif)}` : v ? "Calza" : `Anotado ${n0(i.hay)} ${i.medida}`}</span></span>
                    <input type="text" inputMode="numeric" aria-label={`Cuánto hay de ${i.nombre}`} value={v} onChange={(e) => setCont((c) => ({ ...c, [clave(i)]: e.target.value.replace(/\D/g, "").slice(0, 6) }))} className="l-in l-num !w-[88px] !px-1 text-center !text-xl" />
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
      {distintos.length > 0 && <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={200} placeholder="¿Por qué no calza? (si sabes)" aria-label="Por qué no calza" className="l-in" />}
      {error && <Alerta>{error}</Alerta>}
      <button type="button" disabled={guardando || contados.length === 0} onClick={guardar} className="l-b">{guardando ? "Guardando…" : contados.length === 0 ? "Escribe lo que contaste" : distintos.length ? `Guardar, ${distintos.length} no ${distintos.length === 1 ? "calza" : "calzan"}` : "Guardar, todo calza"}</button>
    </div>
  );
}
