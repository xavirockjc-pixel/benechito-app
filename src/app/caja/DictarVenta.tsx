"use client";

import { useState } from "react";
import Link from "next/link";
import { interpretarVenta, type Dictado, type ProdDictado } from "@/lib/dominio/voz-local";
import { useDictado } from "./useDictado";

/**
 * Dictar la venta: lo que se entiende entra solo, lo que calza con varios se pregunta
 * con botones, y lo que no está se dice. Todo se puede deshacer de un toque.
 */
export default function DictarVenta({ productos, agregar, alSalir, children }: {
  productos: ProdDictado[]; agregar: (id: string, n: number) => void; alSalir: () => void; children: React.ReactNode;
}) {
  const [r, setR] = useState<Dictado | null>(null);
  const { disponible, oyendo, oido, error, dictar } = useDictado((texto) => {
    const nuevo = interpretarVenta(texto, productos);
    nuevo.lineas.forEach((l) => agregar(l.id, l.n));
    setR(nuevo);
  });
  const elegir = (i: number, p: ProdDictado) => {
    if (!r) return;
    const { n } = r.dudas[i];
    agregar(p.id, n);
    setR({ ...r, dudas: r.dudas.filter((_, j) => j !== i), lineas: [...r.lineas, { ...p, n }] });
  };
  const deshacer = () => { r?.lineas.forEach((l) => agregar(l.id, -l.n)); setR(null); };

  return (
    <div>
      <div className="flex gap-2">
        {children}
        {disponible && (
          <button type="button" onClick={() => { setR(null); dictar(); }} className={`flex h-12 shrink-0 items-center gap-2 rounded-[13px] px-4 font-extrabold text-white ${oyendo ? "bg-red-700" : "bg-[#1479c4]"}`}>
            <Microfono />{oyendo ? "Listo" : "Dictar"}
          </button>
        )}
      </div>
      <div role="status">
        {oyendo && <p className="mt-3 rounded-2xl bg-[#e2f1fc] px-4 py-3 text-lg font-bold text-[#13293d]">{oido || "Di, por ejemplo: dos paletas de leche y una bebida"}</p>}
        {error && !oyendo && <p className="mt-3 rounded-2xl bg-[#ffe2bd] px-4 py-3 font-bold text-[#5a3000]">{error}</p>}
        {r && !oyendo && (
          <div className="l-carta mt-3 space-y-3">
            {r.lineas.length > 0 && (
              <div className="flex items-start justify-between gap-3">
                <ul className="space-y-0.5">
                  {r.lineas.map((l, i) => <li key={i} className="font-bold"><span className="l-num mr-1.5 text-lg text-[#0f5e9c] dark:text-[#8ccbf5]">{l.n > 0 ? "+" : "−"}{Math.abs(l.n)}</span>{l.nombre}</li>)}
                </ul>
                <button type="button" onClick={deshacer} className="shrink-0 py-1 font-bold text-slate-500 underline">Deshacer</button>
              </div>
            )}
            {r.dudas.map((d, i) => (
              <div key={`${d.texto}${i}`}>
                <p className="font-bold">{Math.abs(d.n)} {d.texto}: ¿cuál?</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {d.opciones.map((p) => <button key={p.id} type="button" onClick={() => elegir(i, p)} className="l-op">{p.nombre}</button>)}
                </div>
              </div>
            ))}
            {r.faltan.map((t, i) => (
              <p key={`${t}${i}`} className="flex items-center justify-between gap-3">
                <span>No está <b>{t}</b></span>
                <Link href={`/caja/nuevo-producto?nombre=${encodeURIComponent(t)}`} onClick={alSalir} className="shrink-0 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Agregarlo</Link>
              </p>
            ))}
            {r.lineas.length + r.dudas.length + r.faltan.length === 0 && <p>No entendí. Prueba de nuevo.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

export function Microfono() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" stroke="none" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
    </svg>
  );
}
