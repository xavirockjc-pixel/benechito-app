"use client";

import { useState, useTransition } from "react";
import { nuevaClave } from "./actions";

/** Crea la clave y la deja lista para copiar. Al salir de la pantalla no se vuelve a ver. */
export default function Clave({ hay }: { hay: boolean }) {
  const [clave, setClave] = useState(""), [copiada, setCopiada] = useState(false), [seguro, setSeguro] = useState(false);
  const [creando, crear] = useTransition();
  const lleno = "min-h-[52px] w-full rounded-2xl bg-[#1479c4] px-3 font-extrabold text-white disabled:opacity-60";
  const copiar = async () => { try { await navigator.clipboard.writeText(clave); setCopiada(true); } catch { setCopiada(false); } };
  if (clave) return (
    <div className="space-y-3">
      <button type="button" onClick={copiar} className={lleno}>{copiada ? "✓ Copiada" : "Copiar clave"}</button>
      <input readOnly value={clave} aria-label="La clave" onFocus={(e) => e.target.select()} className="w-full rounded-xl border-2 border-slate-300 bg-slate-50 px-3 py-2.5 font-mono text-sm text-slate-900" />
      <p className="font-bold text-[#8a4a00]">Pégala ahora en tu n8n. Al salir de aquí no se vuelve a mostrar. No la mandes por chat.</p>
    </div>
  );
  if (hay && !seguro) return <button type="button" onClick={() => setSeguro(true)} className="min-h-12 w-full rounded-2xl border-2 border-[#1479c4] bg-white px-3 font-extrabold text-[#0f5f9c]">Crear una clave nueva</button>;
  return (
    <div>
      {hay && <p className="mb-2 font-bold text-[#8a4a00]">La clave de ahora deja de servir y hay que pegar la nueva en n8n.</p>}
      <button type="button" disabled={creando} onClick={() => crear(async () => setClave(await nuevaClave()))} className={lleno}>{creando ? "Creando…" : hay ? "Sí, crear una nueva" : "Crear la clave"}</button>
    </div>
  );
}
