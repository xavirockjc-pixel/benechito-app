"use client";

import { interpretarVenta, type Dictado, type ProdDictado } from "@/lib/dominio/voz-local";
import { useDictado } from "./useDictado";

/** El botón de dictar y lo que va oyendo. Lo que entendió lo muestra la Caja, con las fotos de los productos. */
export default function DictarVenta({ productos, alPartir, alEntender, children }: {
  productos: ProdDictado[]; alPartir: () => void; alEntender: (d: Dictado) => void; children: React.ReactNode;
}) {
  const { disponible, oyendo, oido, error, dictar } = useDictado((texto) => alEntender(interpretarVenta(texto, productos)));
  return (
    <div>
      <div className="flex gap-2">
        {children}
        {disponible && (
          <button type="button" onClick={() => { if (!oyendo) alPartir(); dictar(); }} className={`flex h-12 shrink-0 items-center gap-2 rounded-[13px] px-4 font-extrabold text-white ${oyendo ? "bg-red-700" : "bg-[#1479c4]"}`}>
            <Microfono />{oyendo ? "Listo" : "Dictar"}
          </button>
        )}
      </div>
      <div role="status">
        {oyendo && <p className="mt-3 rounded-2xl bg-[#e2f1fc] px-4 py-3 text-lg font-bold text-[#13293d]">{oido || "Di, por ejemplo: dos paletas de leche y una bebida"}</p>}
        {error && !oyendo && <p className="mt-3 rounded-2xl bg-[#ffe2bd] px-4 py-3 font-bold text-[#5a3000]">{error}</p>}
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
