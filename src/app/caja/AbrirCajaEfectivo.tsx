"use client";

import { useState } from "react";
import ContadorEfectivo from "./ContadorEfectivo";

const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");

type Quedo = { monto: number; exacto: boolean; fecha: string | null } | null;

/**
 * Al abrir caja, deja elegir entre poner el MONTO TOTAL (rápido) o CONTAR
 * billete por billete (detallado). Ambos dejan el total en el input `fondo`.
 * Parte escrito con lo que quedó en la caja al último cierre, para confirmarlo.
 */
export default function AbrirCajaEfectivo({ quedo = null }: { quedo?: Quedo }) {
  const [modo, setModo] = useState<"total" | "detalle">("total");
  const [monto, setMonto] = useState(quedo ? String(Math.round(quedo.monto)) : "");
  const [contado, setContado] = useState(0);
  const actual = modo === "total" ? Number(monto || 0) : contado;
  const dif = quedo ? actual - quedo.monto : 0;

  return (
    <div>
      {quedo && (
        <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          🔐 {quedo.exacto ? "Quedó en la caja" : "Se contó en la caja"} al cierre{quedo.fecha ? <> del <span className="capitalize">{quedo.fecha}</span></> : null}: <b>{CLP(quedo.monto)}</b>
        </div>
      )}
      <div className="mb-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setModo("total")}
          className={`rounded-xl border-2 py-2 text-sm font-bold ${modo === "total" ? "border-[#1479c4] bg-green-50 text-[#1479c4]" : "border-slate-200 bg-white text-slate-500"}`}>
          💵 Monto total
        </button>
        <button type="button" onClick={() => setModo("detalle")}
          className={`rounded-xl border-2 py-2 text-sm font-bold ${modo === "detalle" ? "border-[#1479c4] bg-green-50 text-[#1479c4]" : "border-slate-200 bg-white text-slate-500"}`}>
          🧮 Contar detallado
        </button>
      </div>

      {modo === "total" ? (
        <label className="block text-sm font-bold text-slate-700">¿Cuánto efectivo hay en la caja?
          <input value={monto} onChange={(e) => setMonto(e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" placeholder="Ej: 20000"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base font-bold" />
          <input type="hidden" name="fondo" value={monto} />
        </label>
      ) : (
        <ContadorEfectivo name="fondo" onChange={setContado} />
      )}

      {quedo && (modo === "total" ? monto !== "" : contado > 0) && (
        <p className={`mt-2 rounded-lg px-3 py-1.5 text-center text-sm font-bold ${dif === 0 ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-800"}`}>
          {dif === 0 ? "Coincide con lo que quedó ✓" : dif > 0 ? `Hay ${CLP(dif)} más que al cierre` : `Hay ${CLP(-dif)} menos que al cierre`}
        </p>
      )}
    </div>
  );
}
