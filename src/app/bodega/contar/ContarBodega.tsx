"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { enTexto } from "@/lib/dominio/bodega-familias";
import { contar } from "../acciones";
import { Alerta, Foto, n0 } from "../Piezas";

/** `hay` va en la medida del producto o, si trae `porBolsa`, en helados que se cuentan por bolsas y sueltos. */
export type Contable = { clase: "p" | "s"; id: string; nombre: string; hay: number; medida: string; porBolsa?: number; foto?: string; fotoUrl?: string | null };
type Seccion = { titulo: string; items: Contable[]; otros?: Contable[] };
type Escrito = { a?: string; b?: string }; // a: bolsas o unidades; b: sueltos

export default function ContarBodega({ secciones, todo = false }: { secciones: Seccion[]; todo?: boolean }) {
  const router = useRouter();
  const [cont, setCont] = useState<Record<string, Escrito>>({});
  const [agregados, setAgregados] = useState<Record<string, Contable[]>>({});
  const [nota, setNota] = useState("");
  const [error, setError] = useState("");
  const [guardando, empezar] = useTransition();
  const clave = (i: Contable) => `${i.clase}:${i.id}`;
  /** Lo contado en la misma medida de `hay`, o null si está en blanco. */
  const valor = (i: Contable) => { const e = cont[clave(i)]; return !e?.a && !e?.b ? null : (Number(e.a) || 0) * (i.porBolsa ?? 1) + (Number(e.b) || 0); };
  const listas = secciones.map((s) => ({ ...s, items: [...s.items, ...(agregados[s.titulo] ?? [])] }));
  const todos = listas.flatMap((s) => s.items), contados = todos.filter((i) => valor(i) != null), distintos = contados.filter((i) => valor(i) !== i.hay);
  const faltan = todo ? todos.filter((i) => i.hay !== 0 && valor(i) == null) : [];
  const poner = (i: Contable, k: keyof Escrito, v: string) => setCont((c) => ({ ...c, [clave(i)]: { ...c[clave(i)], [k]: v.replace(/\D/g, "").slice(0, 6) } }));
  const igual = (l: Contable[]) => setCont((c) => ({ ...c, ...Object.fromEntries(l.map((i) => [clave(i), i.porBolsa ? { a: String(Math.floor(i.hay / i.porBolsa)), b: String(i.hay % i.porBolsa) } : { a: String(Math.max(0, i.hay)) }])) }));
  const guardar = () => empezar(async () => {
    setError("");
    const { r, distintos: d } = await contar(contados.map((i) => ({ clase: i.clase, id: i.id, hay: valor(i)! })), nota, todo);
    if (r.ok) { router.push(todo ? "/bodega/control?ok=1" : `/bodega/stock?ok=${d}`); window.scrollTo({ top: 0 }); } else setError(r.error);
  });
  const campo = (i: Contable, k: keyof Escrito, pie?: string) => (
    <label className="text-center text-xs text-slate-500">
      <input type="text" inputMode="numeric" aria-label={`${pie === "sueltos" ? "Sueltos de" : "Cuánto hay de"} ${i.nombre}`} value={cont[clave(i)]?.[k] ?? ""} onChange={(e) => poner(i, k, e.target.value)} className={`l-in l-num !px-1 text-center !text-xl ${i.porBolsa ? "!w-[68px]" : "!w-[88px]"}`} />
      {pie && <><br />{pie}</>}
    </label>
  );

  return (
    <div className="mt-4 space-y-3">
      {listas.map((s, k) => {
        const van = s.items.filter((i) => valor(i) != null).length, quedan = (s.otros ?? []).filter((o) => !s.items.some((i) => clave(i) === clave(o)));
        return (
          <details key={s.titulo} open={todo || k === 0} className="l-mas l-carta">
            <summary><span className="font-display text-xl">{s.titulo}{van > 0 && <span className="ml-2 text-base text-[#0f5e9c] dark:text-[#8ccbf5]">{van} de {s.items.length}</span>}</span></summary>
            <ul className="mt-1 divide-y divide-slate-200">
              {s.items.map((i) => {
                const v = valor(i), dif = v == null ? 0 : v - i.hay, en = (n: number) => (i.porBolsa ? enTexto(n) : `${n0(n)} ${i.medida}`);
                return (
                  <li key={clave(i)} className="flex items-center gap-3 py-3">
                    {i.foto && <Foto nombre={i.foto} url={i.fotoUrl} />}
                    <span className="min-w-0 flex-1 leading-tight"><b>{i.nombre}</b><br /><span className={`text-sm ${dif ? "font-bold text-[#8a4a00] dark:text-[#ffc27a]" : "text-slate-500"}`}>{dif > 0 ? `Sobran ${i.porBolsa ? enTexto(dif) : n0(dif)}` : dif < 0 ? `Faltan ${i.porBolsa ? enTexto(-dif) : n0(-dif)}` : v != null ? "Calza" : `Anotado ${en(i.hay)}`}</span></span>
                    <span className="flex shrink-0 gap-2">{campo(i, "a", i.porBolsa ? "bolsas" : undefined)}{i.porBolsa && campo(i, "b", "sueltos")}</span>
                  </li>
                );
              })}
            </ul>
            {quedan.length > 0 && <select aria-label={`Agregar algo a ${s.titulo}`} value="" onChange={(e) => { const o = quedan.find((x) => clave(x) === e.target.value); if (o) setAgregados((a) => ({ ...a, [s.titulo]: [...(a[s.titulo] ?? []), o] })); }} className="l-in mt-2">
              <option value="">¿Hay algo que no sale aquí?</option>{quedan.map((o) => <option key={clave(o)} value={clave(o)}>{o.nombre}</option>)}
            </select>}
          </details>
        );
      })}
      {distintos.length > 0 && <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={200} placeholder="¿Por qué no calza? (si sabes)" aria-label="Por qué no calza" className="l-in" />}
      {faltan.length > 0 && contados.length > 0 && (
        <div className="space-y-3"><Alerta>Faltan {faltan.length} por contar: {faltan.slice(0, 4).map((i) => i.nombre).join(", ")}{faltan.length > 4 ? " y más" : ""}.</Alerta><button type="button" onClick={() => igual(faltan)} className="l-g">Los que faltan están bien</button></div>
      )}
      {error && <Alerta>{error}</Alerta>}
      <button type="button" disabled={guardando || contados.length === 0 || faltan.length > 0} onClick={guardar} className="l-b">
        {guardando ? "Guardando…" : contados.length === 0 ? "Escribe lo que contaste" : faltan.length ? `Faltan ${faltan.length} por contar` : `${todo ? "Guardar el inventario" : "Guardar"}, ${distintos.length ? `${distintos.length} no ${distintos.length === 1 ? "calza" : "calzan"}` : "todo calza"}`}
      </button>
    </div>
  );
}
