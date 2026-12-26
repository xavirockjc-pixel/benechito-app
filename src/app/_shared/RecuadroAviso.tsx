"use client";

import { useState, useTransition } from "react";
import { marcarAvisoVisto } from "./avisos";

export default function RecuadroAviso({ id, titulo, puntos, acento = "#1479c4" }: { id: string; titulo: string; puntos: { titulo: string; texto: string }[]; acento?: string }) {
  const [listo, setListo] = useState(false), [fallo, setFallo] = useState(false);
  const [, guardar] = useTransition();
  if (listo) return null;
  const ok = () => {
    setListo(true); setFallo(false); // se va al tiro; si no se pudo guardar, vuelve
    guardar(async () => {
      const bien = await marcarAvisoVisto(id).catch(() => false);
      if (!bien) { setListo(false); setFallo(true); }
    });
  };
  return (
    <section aria-label="Aviso de cambios" className="mb-4 rounded-2xl bg-[#fff3c4] p-4 text-[#3d2f00]">
      <p className="text-lg font-extrabold leading-tight">{titulo}</p>
      <ul className="mt-2 space-y-1.5 text-[15px] leading-snug">
        {puntos.map((p) => <li key={p.titulo}><b>{p.titulo}:</b> {p.texto}</li>)}
      </ul>
      {fallo && <p role="alert" className="mt-2 text-[15px] font-bold">No se guardó. Toca OK de nuevo.</p>}
      <button type="button" onClick={ok} className="mt-3 h-12 w-full rounded-xl text-lg font-extrabold text-white" style={{ background: acento }}>OK</button>
    </section>
  );
}
