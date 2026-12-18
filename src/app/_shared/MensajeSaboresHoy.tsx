"use client";
// Mensaje con los sabores que hay hoy, para mandarlo por WhatsApp cuando un cliente pide por ahí.
import { useState } from "react";

export default function MensajeSaboresHoy({ texto, archivo, acento }: { texto: string; archivo: string; acento: string }) {
  const [abierto, setAbierto] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(texto); setCopiado(true); setTimeout(() => setCopiado(false), 1800); } catch { /* sin portapapeles */ }
  };
  const descargar = () => {
    const url = URL.createObjectURL(new Blob([texto], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = archivo; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-extrabold text-slate-900">📲 Mensaje de sabores de hoy</p>
          <p className="text-sm text-slate-500">Para el cliente que pide por WhatsApp. Sale de lo que marcaste.</p>
        </div>
        <button type="button" onClick={() => setAbierto((v) => !v)} className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 active:scale-95">
          {abierto ? "Ocultar" : "👀 Ver mensaje"}
        </button>
      </div>
      {abierto && <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">{texto}</pre>}
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer"
          className="rounded-full bg-[#25d366] px-4 py-2 text-sm font-extrabold text-white active:scale-95">💬 Enviar por WhatsApp</a>
        <button type="button" onClick={copiar} className="rounded-full px-4 py-2 text-sm font-bold text-white active:scale-95" style={{ background: acento }}>
          {copiado ? "✓ Copiado" : "📋 Copiar"}
        </button>
        <button type="button" onClick={descargar} className="rounded-full bg-slate-800 px-4 py-2 text-sm font-bold text-white active:scale-95">📄 Descargar archivo</button>
      </div>
    </div>
  );
}
