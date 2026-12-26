"use client";

import { useState } from "react";
import BotonEnviar from "./BotonEnviar";
import type { SectorResumen } from "@/lib/dominio/resumen-sectores";
import { fechaEnPalabras, mensajeDia } from "@/lib/dominio/reparto-zona";
import { avisarDia } from "./avisar-dia";

const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");
const cuantos = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-CL")} ${n === 1 ? uno : varios}`;

/** De qué sector es cada pedido, cuánto suma, y si se retira o va con reparto. */
export default function ResumenSectores({ sectores, volver }: { sectores: SectorResumen[]; volver: string }) {
  if (sectores.length === 0) return null;
  return (
    <section aria-label="Pedidos por sector" className="rounded-3xl bg-white p-4 text-slate-900 shadow-sm ring-1 ring-slate-200">
      <ul className="divide-y divide-slate-200">
        {sectores.map((s) => (
          <li key={s.clave} className="py-3 first:pt-0 last:pb-0">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 leading-snug">
                <b className="block">{s.reparto ? `Reparto ${s.nombre}` : s.nombre}</b>
                <span className="text-sm text-slate-500">
                  {cuantos(s.pedidos, "pedido", "pedidos")}, {cuantos(s.unidades, "unidad", "unidades")}
                  {s.reparto && (s.dias ? `. ${s.dias[0].toUpperCase()}${s.dias.slice(1)}` : ". Sin día fijo")}
                </span>
              </div>
              <b className="shrink-0 text-lg tabular-nums">{CLP(s.pesos)}</b>
            </div>
            {s.reparto && s.clientes.some((c) => c.tel) && <Avisar s={s} volver={volver} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Se elige el día, se ve a quiénes y qué les llega, y recién ahí se manda. */
function Avisar({ s, volver }: { s: SectorResumen; volver: string }) {
  const con = s.clientes.filter((c) => c.tel);
  const [fecha, setFecha] = useState("");
  // Los pedidos viejos parten sin marcar: no se le escribe a alguien de hace semanas sin querer.
  const [ids, setIds] = useState(() => con.filter((c) => c.reciente).map((c) => c.id));
  const van = con.filter((c) => ids.includes(c.id) && c.avisado !== fecha);
  return (
    <details className="mt-1">
      <summary className="flex min-h-11 cursor-pointer items-center font-bold text-[#0f5f9c] underline">Avisarles qué día van</summary>
      <form action={avisarDia} className="mt-1">
        <input type="hidden" name="clave" value={s.clave} /><input type="hidden" name="volver" value={volver} />
        <input type="hidden" name="fecha" value={fecha} />
        <div className="grid gap-2" role="group" aria-label="Qué día">
          {s.fechas.map((f) => <button key={f} type="button" aria-pressed={fecha === f} onClick={() => setFecha(f)} className={`min-h-11 rounded-xl px-3.5 text-left font-bold ${fecha === f ? "bg-[#1479c4] text-white" : "bg-slate-100"}`}>{fechaEnPalabras(f)}</button>)}
          <label className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-slate-100 px-3.5 font-bold">{s.fechas.length ? "Otro día" : "Día"}
            <input type="date" value={s.fechas.includes(fecha) ? "" : fecha} min={new Date().toLocaleDateString("en-CA")} onChange={(e) => setFecha(e.target.value)} className="bg-transparent py-2 font-bold" />
          </label>
        </div>
        <ul className="mt-3">
          {con.map((c) => (
            <li key={c.id}><label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" name="ids" value={c.id} checked={ids.includes(c.id)} onChange={() => setIds((x) => x.includes(c.id) ? x.filter((i) => i !== c.id) : [...x, c.id])} className="h-6 w-6 shrink-0 accent-[#1479c4]" />
              <span className="min-w-0 flex-1 truncate font-bold">{c.nombre}</span>
              {c.avisado && <span className="shrink-0 text-sm text-slate-500">avisado: {fechaEnPalabras(c.avisado).replace(/ de .*/, "")}</span>}
            </label></li>
          ))}
        </ul>
        {fecha && van.length > 0 && <p className="mt-2 rounded-2xl rounded-tl-sm bg-[#e3f7dc] px-3.5 py-2.5 text-[15px] leading-snug text-[#12351b]">{mensajeDia({ nombre: van[0].pila, sector: van[0].comuna, fecha })}</p>}
        <BotonEnviar disabled={!fecha || van.length === 0} enviando="Mandando…" className="mt-3 min-h-[52px] w-full rounded-2xl bg-[#1479c4] font-extrabold text-white disabled:bg-[#cfd8df]">{van.length > 0 ? van.length === 1 ? `Avisarle a ${van[0].nombre}` : `Avisarles a los ${van.length}` : "Avisarles"}</BotonEnviar>
      </form>
    </details>
  );
}
