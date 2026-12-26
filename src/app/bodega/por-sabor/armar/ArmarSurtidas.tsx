"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BOLSA, repartir, type FamiliaId } from "@/lib/dominio/bodega-familias";
import type { SaborBodega } from "@/lib/dominio/bodega-datos";
import { armar } from "../../acciones";
import { Alerta, Contador, n0 } from "../../Piezas";

/**
 * Se dice cuántas bolsas y se tocan los sabores: se reparten parejo solos.
 * Si alguno llevó más o menos, se escribe, y los otros ya no se mueven.
 */
export default function ArmarSurtidas({ familia, hayBolsas, sabores }: { familia: FamiliaId; hayBolsas: number; sabores: SaborBodega[] }) {
  const router = useRouter();
  const [bolsas, setBolsas] = useState(0);
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [aMano, setAMano] = useState<Record<string, number> | null>(null); // null = parejo
  const [error, setError] = useState("");
  const [guardando, empezar] = useTransition();
  const lleva = bolsas * BOLSA;
  const usados = aMano ?? repartir(lleva, sabores.filter((s) => elegidos.includes(s.id)));
  const total = elegidos.reduce((s, id) => s + (usados[id] ?? 0), 0), dif = lleva - total;
  const tocar = (id: string) => { setError(""); setAMano(null); setElegidos((e) => (e.includes(id) ? e.filter((x) => x !== id) : [...e, id])); };
  const escribir = (id: string, n: number) => setAMano({ ...Object.fromEntries(elegidos.map((x) => [x, usados[x] ?? 0])), [id]: n });
  const guardar = () => empezar(async () => {
    setError("");
    const r = await armar(familia, bolsas, elegidos.map((id) => ({ id, unidades: usados[id] ?? 0 })).filter((u) => u.unidades > 0));
    if (r.ok) { router.push(`/bodega/por-sabor?f=${familia}&ok=${bolsas}`); window.scrollTo({ top: 0 }); } else setError(r.error);
  });

  return (
    <div className="space-y-5">
      <div className="l-carta flex flex-wrap items-center justify-between gap-3">
        <span className="leading-tight"><b className="text-lg">¿Cuántas bolsas?</b><br /><span className="text-sm text-slate-500">{lleva ? `Son ${n0(lleva)} helados` : `De ${BOLSA} helados cada una`}</span></span>
        <Contador nombre="bolsas" valor={bolsas} cambiar={(n) => { setBolsas(n); setAMano(null); }} max={9999} />
      </div>

      <section>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-xl">¿Con qué sabores?</h2>
          {aMano && <button type="button" onClick={() => setAMano(null)} className="py-1 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Repartir parejo</button>}
        </div>
        <ul className="l-carta mt-2 divide-y divide-slate-200 py-1">
          {sabores.map((s) => {
            const si = elegidos.includes(s.id), n = usados[s.id] ?? 0;
            return (
              <li key={s.id} className="py-3">
                <button type="button" aria-pressed={si} onClick={() => tocar(s.id)} className="flex w-full items-center gap-3 text-left">
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border-2 font-extrabold text-white ${si ? "border-[#1479c4] bg-[#1479c4]" : "border-slate-300"}`}>{si ? "✓" : ""}</span>
                  <span className="min-w-0 flex-1 font-bold leading-tight">{s.nombre}</span>
                  <span className={`text-right text-[15px] font-bold ${n > s.cantidad ? "text-red-700 dark:text-red-300" : "text-slate-500"}`}>{si && n > 0 && n <= s.cantidad ? `Quedarán ${n0(s.cantidad - n)}` : `Hay ${n0(s.cantidad)}`}</span>
                </button>
                {si && bolsas > 0 && <div className="mt-2 flex justify-end"><Contador nombre={s.nombre} valor={n} cambiar={(x) => escribir(s.id, x)} paso={10} /></div>}
              </li>
            );
          })}
        </ul>
      </section>

      {bolsas > 0 && elegidos.length > 0 && (
        dif === 0 ? (
          <div className="l-carta flex items-center justify-between gap-3"><span className="font-bold">Bolsas surtidas</span><span className="l-num text-2xl"><span className="text-slate-500">{n0(hayBolsas)}</span> → {n0(hayBolsas + bolsas)}</span></div>
        ) : <Alerta>Llevas {n0(total)} de {n0(lleva)} helados. {dif > 0 ? `Faltan ${n0(dif)}.` : `Sobran ${n0(-dif)}.`}</Alerta>
      )}
      {error && <Alerta>{error}</Alerta>}
      <button type="button" onClick={guardar} disabled={guardando || bolsas === 0 || dif !== 0 || sabores.some((s) => elegidos.includes(s.id) && (usados[s.id] ?? 0) > s.cantidad)} className="l-b">
        {guardando ? "Guardando…" : bolsas ? `Armar ${n0(bolsas)} ${bolsas === 1 ? "bolsa surtida" : "bolsas surtidas"}` : "Escribe cuántas bolsas"}
      </button>
    </div>
  );
}
