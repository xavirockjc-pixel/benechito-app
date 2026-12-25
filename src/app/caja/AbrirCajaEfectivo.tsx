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
        <p className="mb-3">Al último cierre {quedo.exacto ? "quedaron" : "se contaron"} <b>{CLP(quedo.monto)}</b></p>
      )}
      <div className="mb-3 grid grid-cols-2 gap-2">
        <button type="button" aria-pressed={modo === "total"} onClick={() => setModo("total")} className="l-op">
          Total
        </button>
        <button type="button" aria-pressed={modo === "detalle"} onClick={() => setModo("detalle")} className="l-op">
          Billete por billete
        </button>
      </div>

      {modo === "total" ? (
        <label className="block font-bold">Efectivo en la caja
          <input value={monto} onChange={(e) => setMonto(e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" placeholder="Ej: 20000"
            className="l-in l-num mt-1 text-2xl" />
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
