"use client";

import { useState } from "react";
import { cerrarCajaVecina } from "../actions";
import ContadorEfectivo from "../../ContadorEfectivo";

const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");

function Fila({ label, valor, fuerte = false }: { label: string; valor: number; fuerte?: boolean }) {
  return (
    <div className="flex items-center justify-between py-1 text-sm">
      <span className={fuerte ? "font-bold text-slate-700" : "text-slate-500"}>{label}</span>
      <span className={`tabular-nums ${fuerte ? "font-extrabold text-slate-900" : "font-semibold text-slate-700"}`}>{CLP(valor)}</span>
    </div>
  );
}

function Dif({ real, esperado }: { real: number; esperado: number }) {
  const d = real - esperado;
  return (
    <div className={`mt-2 rounded-lg px-3 py-2 text-center text-sm font-bold ${d === 0 ? "bg-green-100 text-green-700" : d > 0 ? "bg-blue-100 text-blue-700" : "bg-red-100 text-red-700"}`}>
      {d === 0 ? "Cuadra exacto ✓" : d > 0 ? `Sobran ${CLP(d)}` : `Faltan ${CLP(-d)}`}
    </div>
  );
}

/**
 * Cierre de la Caja Vecina. Muestra el resumen del turno (giros, depósitos, pagos)
 * y compara lo contado con lo esperado. El mensaje de WhatsApp se arma DESPUÉS de
 * cerrar, con lo que quedó guardado (así nunca sale con montos en cero).
 */
export default function CierreCajaVecinaForm(p: {
  efectivoInicial: number; cupoInicial: number;
  giros: number; depositos: number; pagos: number; comision: number;
  agregado: number; sacado: number;
  efectivoEsperado: number; cupoEsperado: number;
}) {
  const [contado, setContado] = useState(0);
  const [maquinaFinal, setMaquinaFinal] = useState("");
  const [enviando, setEnviando] = useState(false);

  const maqFinal = Number(maquinaFinal.replace(/[^\d]/g, "")) || 0;
  const hayMaquina = maquinaFinal !== "";

  return (
    <form action={cerrarCajaVecina} onSubmit={() => setEnviando(true)} className="space-y-4">
      {/* Resumen del turno */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="mb-1 text-sm font-extrabold text-slate-800">Resumen del turno</p>
        <Fila label="Partió con efectivo" valor={p.efectivoInicial} />
        <Fila label="Partió con cupo en máquina" valor={p.cupoInicial} />
        <div className="my-1 border-t border-slate-100" />
        <Fila label="📤 Total giros" valor={p.giros} />
        <Fila label="📥 Total depósitos" valor={p.depositos} />
        <Fila label="💵 Total pagos de cuentas" valor={p.pagos} />
        {p.comision > 0 && <Fila label="🎁 Comisión" valor={p.comision} />}
        {p.agregado > 0 && <Fila label="➕ Efectivo agregado" valor={p.agregado} />}
        {p.sacado > 0 && <Fila label="➖ Efectivo sacado" valor={p.sacado} />}
      </section>

      {/* Efectivo */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
          <span className="font-semibold text-slate-600">💵 Efectivo que debería haber</span>
          <span className="font-extrabold text-slate-900">{CLP(p.efectivoEsperado)}</span>
        </div>
        <p className="mt-3 text-sm font-bold text-slate-700">Cuenta el efectivo real (billetes y monedas):</p>
        <div className="mt-1"><ContadorEfectivo name="efectivoContado" onChange={setContado} /></div>
        {contado > 0 && <Dif real={contado} esperado={p.efectivoEsperado} />}
      </section>

      {/* Máquina */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
          <span className="font-semibold text-slate-600">🏧 Cupo que debería tener la máquina</span>
          <span className="font-extrabold text-slate-900">{CLP(p.cupoEsperado)}</span>
        </div>
        <label className="mt-3 block text-sm font-bold text-slate-700">🏧 Cupo que muestra la máquina ahora
          <input
            name="saldoMaquinaFinal" value={maquinaFinal} onChange={(e) => setMaquinaFinal(e.target.value)}
            inputMode="numeric" placeholder="0"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 outline-none focus:border-[#0f7a44]"
          />
        </label>
        {hayMaquina && <Dif real={maqFinal} esperado={p.cupoEsperado} />}
      </section>

      <label className="block text-sm font-bold text-slate-700">Notas (opcional)
        <input name="notas" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 outline-none focus:border-[#0f7a44]" />
      </label>

      <p className="text-[12px] text-slate-500">Lo que cuentes queda como punto de partida para la próxima apertura. Al cerrar te muestro el resumen para enviarlo por WhatsApp.</p>

      <button disabled={enviando} className="w-full rounded-xl bg-slate-900 py-3 text-base font-extrabold text-white active:brightness-110 disabled:opacity-60">
        {enviando ? "Cerrando…" : "🔒 Cerrar Caja Vecina"}
      </button>
    </form>
  );
}
