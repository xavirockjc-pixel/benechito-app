"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { mandarFactura } from "../actions";

/** Qué pasó con el envío, y mandarla de nuevo. La segunda vez pide confirmar. */
export default function Mandar({ id, destino, mandada, estado, detalle }: { id: string; destino: string; mandada: boolean; estado: string | null; detalle: string | null }) {
  const router = useRouter();
  const [seguro, setSeguro] = useState(false), [error, setError] = useState(""), [mandando, mandar] = useTransition();
  const ya = () => mandar(async () => {
    try { const r = await mandarFactura(id); setError(r.ok ? "" : r.texto); } catch { setError("No se pudo mandar. Revisa la conexión."); }
    setSeguro(false); router.refresh();
  });
  const bien = estado === "enviado";
  return (
    <div className="space-y-3">
      {detalle && estado !== "enviando" && <p role="status" className={`rounded-2xl px-4 py-3 font-bold ${bien ? "bg-[#dff4e6] text-[#125c30]" : "bg-[#ffe2bd] text-[#5a3000]"}`}>{bien ? "✓ " : ""}{detalle}</p>}
      {error && error !== detalle && <p role="alert" className="font-bold text-red-700">{error}</p>}
      {seguro ? (
        <div className="space-y-2"><button type="button" disabled={mandando} onClick={ya} className="l-b">{mandando ? "Enviando…" : `Sí, enviarla a ${destino}`}</button><button type="button" disabled={mandando} onClick={() => setSeguro(false)} className="block w-full py-1 text-center font-bold text-slate-500 underline">Volver</button></div>
      ) : (
        <button type="button" disabled={mandando || !destino} onClick={() => ((mandada && estado !== "parcial") || estado === "duda" ? setSeguro(true) : ya())} className={mandada && estado !== "parcial" ? "l-g" : "l-b"}>{mandando ? "Enviando…" : estado === "parcial" ? "Enviar por donde faltó" : mandada ? "Enviar de nuevo" : "Enviar al cliente"}</button>
      )}
    </div>
  );
}
