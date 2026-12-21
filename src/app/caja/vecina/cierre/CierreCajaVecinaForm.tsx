"use client";

import { useState } from "react";
import { cerrarCajaVecina } from "../actions";

const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");
const num = (s: string) => Number((s || "").replace(/[^\d]/g, "")) || 0;
const input = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-lg font-bold text-slate-800 outline-none focus:border-[#1479c4]";

/**
 * Cierre simple de Caja Vecina: efectivo disponible y cupo de la máquina. Efectivo +
 * cupo debe dar lo mismo que al abrir (los giros y depósitos solo pasan plata de uno
 * al otro). Si se agregó o sacó efectivo de afuera, se escribe aquí y entra al cuadre.
 */
export default function CierreCajaVecinaForm(p: {
  efectivoInicial: number; cupoInicial: number; agregadoAntes: number; sacadoAntes: number;
}) {
  const [efectivo, setEfectivo] = useState("");
  const [cupo, setCupo] = useState("");
  const [agregado, setAgregado] = useState("");
  const [sacado, setSacado] = useState("");
  const [enviando, setEnviando] = useState(false);

  const esperado = p.efectivoInicial + p.cupoInicial + p.agregadoAntes - p.sacadoAntes + num(agregado) - num(sacado);
  const total = num(efectivo) + num(cupo);
  const listo = efectivo !== "" && cupo !== "";
  const dif = total - esperado;

  return (
    <form action={cerrarCajaVecina} onSubmit={() => setEnviando(true)} className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
        <div className="flex justify-between"><span className="text-slate-600">💵 Abrió con efectivo</span><b className="tabular-nums">{CLP(p.efectivoInicial)}</b></div>
        <div className="flex justify-between"><span className="text-slate-600">🏧 Abrió con cupo</span><b className="tabular-nums">{CLP(p.cupoInicial)}</b></div>
        {p.agregadoAntes > 0 && <div className="flex justify-between"><span className="text-slate-600">➕ Agregado antes</span><b className="tabular-nums">{CLP(p.agregadoAntes)}</b></div>}
        {p.sacadoAntes > 0 && <div className="flex justify-between"><span className="text-slate-600">➖ Sacado antes</span><b className="tabular-nums">{CLP(p.sacadoAntes)}</b></div>}
        <div className="mt-1 flex justify-between border-t border-slate-100 pt-1"><span className="font-bold text-slate-700">Efectivo + cupo debe dar</span><b className="tabular-nums">{CLP(esperado)}</b></div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <label className="block text-sm font-bold text-slate-700">💵 Efectivo disponible ahora
          <input name="efectivoContado" value={efectivo} onChange={(e) => setEfectivo(e.target.value)} inputMode="numeric" placeholder="0" required className={input} />
        </label>
        <label className="mt-3 block text-sm font-bold text-slate-700">🏧 Cupo disponible en la máquina ahora
          <input name="saldoMaquinaFinal" value={cupo} onChange={(e) => setCupo(e.target.value)} inputMode="numeric" placeholder="0" required className={input} />
        </label>
        {listo && (
          <div className={`mt-3 rounded-lg px-3 py-2 text-center text-sm font-bold ${dif === 0 ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
            Total {CLP(total)} · {dif === 0 ? "Cuadra ✓" : dif > 0 ? `Sobran ${CLP(dif)}` : `Faltan ${CLP(-dif)}`}
          </div>
        )}
      </section>

      <details className="rounded-2xl border border-slate-200 bg-white p-3">
        <summary className="cursor-pointer text-sm font-bold text-slate-700">¿Agregaste o sacaste efectivo hoy? (opcional)</summary>
        <label className="mt-2 block text-sm font-bold text-slate-700">➕ Efectivo que agregaste
          <input name="efectivoAgregado" value={agregado} onChange={(e) => setAgregado(e.target.value)} inputMode="numeric" placeholder="0" className={input} />
        </label>
        <label className="mt-2 block text-sm font-bold text-slate-700">➖ Efectivo que sacaste
          <input name="efectivoSacado" value={sacado} onChange={(e) => setSacado(e.target.value)} inputMode="numeric" placeholder="0" className={input} />
        </label>
      </details>

      <label className="block text-sm font-bold text-slate-700">Notas (opcional)
        <input name="notas" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 outline-none focus:border-[#1479c4]" />
      </label>

      <button disabled={enviando} className="w-full rounded-xl bg-slate-900 py-3 text-base font-extrabold text-white active:brightness-110 disabled:opacity-60">
        {enviando ? "Cerrando…" : "🔒 Cerrar Caja Vecina"}
      </button>
    </form>
  );
}
