"use client";

import { useState } from "react";
import { abrirCajaVecina } from "./actions";

const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");
const num = (s: string) => Number((s || "").replace(/[^\d]/g, "")) || 0;

type Quedo = { efectivo: number | null; cupo: number | null; fecha: string } | null;

function Diferencia({ actual, quedo }: { actual: number; quedo: number | null }) {
  if (quedo == null) return null;
  const d = actual - quedo;
  if (d === 0) return <p className="mt-1 text-[11px] font-bold text-emerald-700">Coincide con lo que quedó al cierre ✓</p>;
  return <p className="mt-1 text-[11px] font-bold text-amber-700">Hay {CLP(Math.abs(d))} {d > 0 ? "más" : "menos"} que al cierre ({CLP(quedo)})</p>;
}

/**
 * Abrir la Caja Vecina: solo dos montos, el efectivo disponible y el cupo que muestra
 * la máquina. Viene escrito lo que quedó al último cierre, para confirmarlo o corregirlo
 * (por ejemplo, si se agregó efectivo).
 */
export default function AbrirCajaVecinaForm({ quedo = null }: { quedo?: Quedo }) {
  const [efectivo, setEfectivo] = useState(quedo?.efectivo != null ? String(quedo.efectivo) : "");
  const [maquina, setMaquina] = useState(quedo?.cupo != null ? String(quedo.cupo) : "");
  const [enviando, setEnviando] = useState(false);

  return (
    <form action={abrirCajaVecina} onSubmit={() => setEnviando(true)} className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-sm">
      <h2 className="text-base font-extrabold text-slate-900">🔓 Abrir Caja Vecina</h2>
      <p className="mb-3 text-[12px] text-slate-500">Escribe el efectivo que hay y el cupo que muestra la máquina.</p>
      {quedo && (quedo.efectivo != null || quedo.cupo != null) && (
        <div className="mb-3 rounded-xl border border-emerald-300 bg-white p-3 text-[12px] text-slate-600">
          <p className="font-extrabold text-slate-800">🔐 Quedó al cierre del {quedo.fecha}</p>
          <p>Efectivo {quedo.efectivo != null ? CLP(quedo.efectivo) : "—"} · Cupo {quedo.cupo != null ? CLP(quedo.cupo) : "—"}</p>
          <p className="mt-0.5 text-slate-500">Ya está escrito abajo. Si agregaste o sacaste efectivo, corrígelo.</p>
        </div>
      )}

      <label className="block text-sm font-bold text-slate-700">💵 Efectivo disponible
        <input name="efectivo" value={efectivo} onChange={(e) => setEfectivo(e.target.value)}
          inputMode="numeric" placeholder="0" required
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-lg font-bold text-slate-800 outline-none focus:border-[#1479c4]" />
        <Diferencia actual={num(efectivo)} quedo={quedo?.efectivo ?? null} />
      </label>

      <label className="mt-3 block text-sm font-bold text-slate-700">🏧 Cupo disponible en la máquina
        <input name="saldoMaquina" value={maquina} onChange={(e) => setMaquina(e.target.value)}
          inputMode="numeric" placeholder="0" required
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-lg font-bold text-slate-800 outline-none focus:border-[#1479c4]" />
        <Diferencia actual={num(maquina)} quedo={quedo?.cupo ?? null} />
      </label>

      <p className="mt-3 rounded-xl bg-white p-2 text-center text-sm font-bold text-slate-700">
        Total (efectivo + cupo): <span className="tabular-nums">{CLP(num(efectivo) + num(maquina))}</span>
      </p>

      <button disabled={enviando} className="mt-3 w-full rounded-xl bg-[#1479c4] py-3 text-base font-extrabold text-white active:brightness-95 disabled:opacity-60">
        {enviando ? "Abriendo…" : "Abrir caja"}
      </button>
    </form>
  );
}
