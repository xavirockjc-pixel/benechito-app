"use client";

import { useState } from "react";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { cerrarCaja } from "../actions";
import ContadorEfectivo from "../ContadorEfectivo";
import BotonEnviar from "@/app/_shared/BotonEnviar";

export default function CierreCajaForm({ esperado, sesionId, debito, cuadre = true }: { esperado: number; sesionId: string; debito: number; cuadre?: boolean }) {
  const [contado, setContado] = useState(0);
  const [maquina, setMaquina] = useState("");
  const maquinaN = Number(maquina.replace(/[^\d]/g, "")) || 0;
  const difMaq = maquinaN - debito;
  const [apartado, setApartado] = useState("");
  const [queda, setQueda] = useState("");
  const apartadoN = Number(apartado.replace(/[^\d]/g, "")) || 0;
  const hay = contado > 0 || apartadoN > 0;
  // El dinero apartado también es plata del día: cuadra sumándolo al contado en caja.
  const dif = contado + apartadoN - esperado;
  // Lo que se deja en el cajón para mañana (si no se escribe, queda todo lo contado).
  const quedaN = queda.trim() === "" ? contado : Math.min(Number(queda.replace(/[^\d]/g, "")) || 0, contado);
  const sacado = contado - quedaN + apartadoN;

  return (
    <form action={cerrarCaja} className="space-y-3">
      <input type="hidden" name="sesionId" value={sesionId} />
      <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
        <span className="font-semibold text-slate-600">Efectivo esperado en caja</span>
        <span className="font-extrabold text-slate-900">{fmtCLP(esperado)}</span>
      </div>
      <p className="text-sm font-bold text-slate-700">1. Cuenta el efectivo real (billetes y monedas):</p>
      <ContadorEfectivo name="efectivoContado" onChange={setContado} />

      {/* Dinero apartado: lo que guardaste aparte (no está en el cajón) */}
      <label className="block rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-bold text-amber-800">
        💰 Dinero apartado (guardado aparte)
        <input name="efectivoApartado" value={apartado} onChange={(e) => setApartado(e.target.value)} inputMode="numeric" placeholder="0"
          className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 font-normal text-slate-800 outline-none focus:border-amber-500" />
        <span className="mt-1 block text-[11px] font-normal text-amber-700">Plata que sacaste y guardaste aparte durante el día (para depósito, reserva, etc.). No está en la caja, pero es del día.</span>
      </label>

      {(contado > 0 || apartadoN > 0) && (
        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
          <span className="font-semibold text-slate-600">En caja {fmtCLP(contado)}{apartadoN > 0 ? ` + apartado ${fmtCLP(apartadoN)}` : ""}</span>
          <span className="font-extrabold text-slate-900">{fmtCLP(contado + apartadoN)}</span>
        </div>
      )}
      {hay && (
        <div className={`rounded-lg px-3 py-2 text-center text-sm font-bold ${dif === 0 ? "bg-green-100 text-green-700" : dif > 0 ? "bg-blue-100 text-blue-700" : "bg-red-100 text-red-700"}`}>
          {dif === 0 ? "Cuadra exacto ✓" : dif > 0 ? `Sobran ${fmtCLP(dif)}` : `Faltan ${fmtCLP(-dif)}`}
        </div>
      )}

      {/* Débito: no está en el cajón, se compara con el total de la máquina de tarjetas */}
      <div className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-sm">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-violet-800">💳 Ventas con tarjeta</span>
          <span className="font-extrabold text-violet-900">{fmtCLP(debito)}</span>
        </div>
        {cuadre && (
          <label className="mt-2 block font-bold text-violet-800">Total que marca la máquina de tarjetas hoy
            <input name="maquinaTarjetas" value={maquina} onChange={(e) => setMaquina(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder="0"
              className="mt-1 w-full rounded-lg border border-violet-300 bg-white px-3 py-2 font-normal text-slate-800 outline-none focus:border-violet-500" />
          </label>
        )}
        {cuadre && maquina !== "" && (
          <p className={`mt-2 rounded-lg px-3 py-1.5 text-center text-xs font-bold ${difMaq === 0 ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-800"}`}>
            {difMaq === 0 ? "Cuadra con las ventas con tarjeta ✓" : difMaq > 0 ? `La máquina marca ${fmtCLP(difMaq)} más: ¿alguna venta con tarjeta se marcó como efectivo?` : `La máquina marca ${fmtCLP(-difMaq)} menos que las ventas con tarjeta.`}
          </p>
        )}
      </div>

      {/* Lo que se deja en la caja para mañana; el resto se saca */}
      <label className="block rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800">
        2. 🔐 ¿Cuánto efectivo dejas en la caja para mañana?
        <input name="efectivoQueda" value={queda} onChange={(e) => setQueda(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder={String(contado)}
          className="mt-1 w-full rounded-lg border border-emerald-300 bg-white px-3 py-2 text-base text-slate-800 outline-none focus:border-emerald-500" />
        <span className="mt-1 block text-[11px] font-normal text-emerald-700">Mañana la caja se abre con este monto. Si lo dejas vacío, queda todo lo contado ({fmtCLP(contado)}).</span>
      </label>
      {hay && (
        <div className="grid grid-cols-2 gap-2 text-center">
          <div className="rounded-xl bg-white p-2 shadow-sm ring-1 ring-slate-200">
            <p className="text-base font-extrabold text-slate-900 tabular-nums">{fmtCLP(sacado)}</p>
            <p className="text-[10px] font-bold uppercase text-slate-400">Se saca</p>
          </div>
          <div className="rounded-xl bg-white p-2 shadow-sm ring-1 ring-slate-200">
            <p className="text-base font-extrabold text-emerald-700 tabular-nums">{fmtCLP(quedaN)}</p>
            <p className="text-[10px] font-bold uppercase text-slate-400">Queda en caja</p>
          </div>
        </div>
      )}

      <label className="block text-sm font-bold text-slate-700">Notas (opcional)
        <input name="notas" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 outline-none focus:border-[#1479c4]" />
      </label>
      <BotonEnviar className="w-full rounded-xl bg-slate-900 py-3 text-base font-extrabold text-white active:brightness-110 disabled:opacity-60" enviando="Cerrando…">
        Cerrar caja
      </BotonEnviar>
    </form>
  );
}
