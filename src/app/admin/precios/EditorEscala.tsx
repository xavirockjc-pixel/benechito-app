"use client";

import { useState } from "react";
import { guardarEscalaProducto } from "./actions";

type Tramo = { desde: string; precio: string };

/**
 * Editor de la ESCALA de precios de un producto (en una lista): el precio base
 * (1 u) y todos los tramos por cantidad, editables a la vez y guardados juntos.
 * Muestra el total estimado por tramo (precio × cantidad) para verificar.
 */
export default function EditorEscala({
  listaId, productoId, nombre, formato, base: baseIni, tramos: tramosIni,
}: {
  listaId: string; productoId: string; nombre: string; formato?: string | null;
  base: string; tramos: { cantidadMinima: number; precio: string }[];
}) {
  const [base, setBase] = useState(baseIni ?? "");
  const [filas, setFilas] = useState<Tramo[]>(
    tramosIni.length ? tramosIni.map((t) => ({ desde: String(t.cantidadMinima), precio: String(t.precio) })) : [],
  );
  const [guardado, setGuardado] = useState(false);

  const num = (s: string) => Number((s || "").replace(/[^\d]/g, "")) || 0;
  const setFila = (i: number, patch: Partial<Tramo>) => { setGuardado(false); setFilas((f) => f.map((x, j) => (j === i ? { ...x, ...patch } : x))); };
  const addFila = () => { setGuardado(false); setFilas((f) => [...f, { desde: "", precio: "" }]); };
  const delFila = (i: number) => { setGuardado(false); setFilas((f) => f.filter((_, j) => j !== i)); };

  const tramosJSON = JSON.stringify(
    filas.map((f) => ({ desde: num(f.desde), precio: num(f.precio) })).filter((t) => t.desde >= 2 && t.precio > 0),
  );

  return (
    <form action={guardarEscalaProducto} onSubmit={() => setGuardado(true)} className="rounded-2xl border border-crema-2 bg-white p-3">
      <input type="hidden" name="listaId" value={listaId} />
      <input type="hidden" name="productoId" value={productoId} />
      <input type="hidden" name="tramos" value={tramosJSON} />

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-display font-bold text-navy">{nombre}</span>
        {formato && <span className="text-xs text-choco-2">· {formato}</span>}
      </div>

      {/* Precio base (1 u) */}
      <label className="mt-2 flex items-center gap-2 text-sm font-semibold text-navy">
        <span className="w-28 shrink-0">Precio base (1 u)</span>
        <span className="text-choco-2">$</span>
        <input name="base" value={base} onChange={(e) => { setGuardado(false); setBase(e.target.value.replace(/[^\d]/g, "")); }}
          inputMode="numeric" placeholder="—"
          className="w-28 rounded-lg border border-crema-2 px-2 py-1.5 text-right text-sm font-semibold text-navy outline-none focus:border-naranja" />
      </label>

      {/* Tramos por cantidad */}
      <div className="mt-2 space-y-1.5">
        {filas.map((f, i) => (
          <div key={i} className="flex items-center gap-2 text-sm">
            <span className="text-choco-2">desde</span>
            <input value={f.desde} onChange={(e) => setFila(i, { desde: e.target.value.replace(/[^\d]/g, "") })}
              inputMode="numeric" placeholder="100"
              className="w-20 rounded-lg border border-crema-2 px-2 py-1.5 text-right font-semibold text-navy outline-none focus:border-naranja" />
            <span className="text-choco-2">u. →  $</span>
            <input value={f.precio} onChange={(e) => setFila(i, { precio: e.target.value.replace(/[^\d]/g, "") })}
              inputMode="numeric" placeholder="290"
              className="w-24 rounded-lg border border-crema-2 px-2 py-1.5 text-right font-semibold text-navy outline-none focus:border-naranja" />
            <span className="min-w-0 flex-1 truncate text-xs text-choco-2">
              {num(f.desde) > 0 && num(f.precio) > 0 ? `= $${(num(f.desde) * num(f.precio)).toLocaleString("es-CL")}` : ""}
            </span>
            <button type="button" onClick={() => delFila(i)} className="text-rojo/70 hover:text-rojo" title="Quitar tramo">✕</button>
          </div>
        ))}
      </div>

      <div className="mt-2 flex items-center justify-between">
        <button type="button" onClick={addFila} className="rounded-lg bg-crema px-3 py-1.5 text-xs font-bold text-choco active:scale-95">+ Tramo por cantidad</button>
        <button className="rounded-lg bg-naranja px-4 py-1.5 text-xs font-bold text-white active:scale-95">{guardado ? "✓ Guardado" : "Guardar escala"}</button>
      </div>
    </form>
  );
}
