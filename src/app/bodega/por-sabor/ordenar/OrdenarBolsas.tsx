"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { APARTAR, BOLSA, enBolsas, enTexto, proponerApartado, type FamiliaId } from "@/lib/dominio/bodega-familias";
import type { SaborBodega } from "@/lib/dominio/bodega-datos";
import { cerrar, ordenar } from "../../acciones";
import { Alerta, Contador, n0 } from "../../Piezas";

/**
 * La app propone: una o dos bolsas de cada sabor aparte y el resto surtidas. Se cambia lo que no calce,
 * y se puede guardar solo una parte: lo demás sigue por ordenar.
 */
export default function OrdenarBolsas({ familia, porOrdenar, haySurtidas, hechos, otros }: { familia: FamiliaId; porOrdenar: number; haySurtidas: number; hechos: SaborBodega[]; otros: SaborBodega[] }) {
  const router = useRouter();
  const { bolsas, resto } = enBolsas(porOrdenar);
  const proponer = (n: number) => proponerApartado(bolsas, hechos.map((s) => ({ id: s.id, cantidad: s.cantidad + s.reserva })), n);
  const [dejar, setDejar] = useState(APARTAR);
  const [cant, setCant] = useState<Record<string, number>>(() => proponer(APARTAR));
  const [mas, setMas] = useState<SaborBodega[]>([]);
  const [sinSellar, setSinSellar] = useState(false);
  const [surtidasAMano, setSurtidas] = useState<number | null>(null); // null = todo lo que queda
  const [error, setError] = useState("");
  const [sobran, setSobran] = useState(0);
  const [cerrando, setCerrando] = useState(false);
  const [guardando, empezar] = useTransition();
  const aparte = Object.values(cant).reduce((s, n) => s + n, 0), surtidas = surtidasAMano ?? Math.max(0, bolsas - aparte), total = aparte + surtidas, quedan = porOrdenar - total * BOLSA;
  const tocado = (f: () => void) => { setSobran(0); setError(""); f(); };
  const elegir = (n: number) => tocado(() => { setDejar(n); setCant((c) => ({ ...Object.fromEntries(mas.map((m) => [m.id, c[m.id] ?? 0])), ...proponer(n) })); });
  const fin = (r: { ok: boolean; error?: string }, ok: string) => { if (r.ok) { router.push(`/bodega/por-sabor?f=${familia}&ok=${ok}`); window.scrollTo({ top: 0 }); } else setError(r.error ?? ""); };
  const guardar = (igual: boolean) => empezar(async () => {
    setError(""); setSobran(0);
    const r = await ordenar(familia, Object.entries(cant).filter(([, n]) => n > 0).map(([id, n]) => ({ id, bolsas: n })), surtidas, sinSellar, igual);
    if (!r.ok && r.sobran) setSobran(r.sobran); else fin(r, "1");
  });
  const cerrarTodo = () => empezar(async () => fin(await cerrar(familia), "todo"));
  const fila = (s: SaborBodega) => (
    <li key={s.id} className="flex flex-wrap items-center gap-2 py-3">
      <span className="min-w-[110px] flex-1 leading-tight"><b>{s.nombre}</b><br /><span className="text-sm text-slate-500">{s.cantidad + s.reserva >= BOLSA ? `Ya hay ${enTexto(s.cantidad + s.reserva)}` : "No hay aparte"}</span></span>
      <span className="ml-auto"><Contador nombre={s.nombre} valor={cant[s.id] ?? 0} cambiar={(n) => tocado(() => setCant((c) => ({ ...c, [s.id]: n })))} max={999} /></span>
    </li>
  );

  return (
    <div className="space-y-5">
      <div className="l-carta"><p className="font-bold text-slate-500">Por ordenar</p><p className="l-num text-3xl leading-tight text-[#1479c4]">{enTexto(porOrdenar)}</p></div>

      {bolsas > 0 && (
        <>
          <section>
            <h2 className="text-xl">1. Deja aparte de cada sabor</h2>
            {hechos.length > 0 && <div className="mt-2 grid grid-cols-3 gap-2">{[0, 1, 2].map((n) => <button key={n} type="button" aria-pressed={dejar === n} onClick={() => elegir(n)} className="l-op px-1">{n === 0 ? "Nada" : n === 1 ? "1 bolsa" : "2 bolsas"}</button>)}</div>}
            <ul className="l-carta mt-2 divide-y divide-slate-200 py-1">
              {[...hechos, ...mas].map(fila)}
              {otros.length > mas.length && (
                <li className="py-3"><select aria-label="Agregar otro sabor" value="" onChange={(e) => { const s = otros.find((x) => x.id === e.target.value); if (s) tocado(() => { setMas((m) => [...m, s]); setCant((c) => ({ ...c, [s.id]: 1 })); }); }} className="l-in">
                  <option value="">Agregar otro sabor</option>{otros.filter((s) => !mas.includes(s)).map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                </select></li>
              )}
            </ul>
            {aparte > 0 && <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={!sinSellar} onClick={() => setSinSellar(false)} className="l-op px-1">Quedan selladas</button>
              <button type="button" aria-pressed={sinSellar} onClick={() => setSinSellar(true)} className="l-op px-1">Reserva sin sellar</button>
            </div>}
          </section>
          <section>
            <h2 className="text-xl">2. El resto, surtidas</h2>
            <div className="l-carta mt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="leading-tight"><b>Bolsas surtidas</b><br /><span className="text-sm text-slate-500">Quedarán {n0(haySurtidas + surtidas)}</span></span>
              <Contador nombre="surtidas" valor={surtidas} cambiar={(n) => tocado(() => setSurtidas(n))} max={9999} />
            </div>
          </section>
          {quedan !== 0 && <p className="text-center font-bold text-slate-500">{quedan > 0 ? `Sigue por ordenar: ${enTexto(quedan)}` : `Son ${n0(-quedan)} helados más de los anotados`}</p>}
        </>
      )}

      {error && <Alerta>{error}</Alerta>}
      {sobran > 0 && <div className="space-y-3"><Alerta>Ordenaste {enTexto(sobran)} más de lo anotado. Si de verdad había más, guárdalo igual y queda registrado.</Alerta><button type="button" disabled={guardando} onClick={() => guardar(true)} className="l-g">Guardar igual</button></div>}
      {bolsas > 0 && <button type="button" onClick={() => guardar(false)} disabled={guardando || total === 0 || sobran > 0} className="l-b">{guardando ? "Guardando…" : [aparte ? `${n0(aparte)} aparte` : "", surtidas ? `${n0(surtidas)} surtidas` : ""].filter(Boolean).join(" y ") || "Escribe cuántas bolsas"}</button>}

      {bolsas === 0 && <p>Estos {resto} sueltos se juntan solos con el próximo turno. No hay que hacer nada.</p>}
      {cerrando ? (
        <div className="l-carta space-y-3"><p className="font-bold">¿Ya no queda nada por ordenar? {enTexto(porOrdenar)} quedarán anotados como que no aparecieron.</p>
          <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setCerrando(false)} className="l-op">Volver</button><button type="button" disabled={guardando} onClick={cerrarTodo} className="l-op">No queda nada</button></div></div>
      ) : <button type="button" onClick={() => setCerrando(true)} className="block w-full py-2 text-center font-bold text-slate-500 underline">Ya no queda nada de esto</button>}
    </div>
  );
}
