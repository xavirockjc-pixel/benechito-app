"use client";

import { useState } from "react";

/** Cuántos llegaron de verdad: parte con lo que mandó la fábrica y se corrige con un toque. */
export default function Cantidad({ inicial }: { inicial: number }) {
  const [v, setV] = useState(String(inicial));
  const n = Number(v) || 0, paso = inicial >= 100 ? 10 : 1;
  return (
    <div>
      <div className="mt-3 flex items-center gap-2">
        <button type="button" aria-label={`${paso} menos`} onClick={() => setV(String(Math.max(0, n - paso)))} className="l-g !w-16 text-2xl leading-none">−</button>
        <input name="cantidad" required inputMode="numeric" aria-label="Llegaron" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, ""))} className="l-num min-w-0 flex-1 bg-transparent text-center text-[34px] text-[#1479c4] outline-none dark:text-[#8ccbf5]" />
        <button type="button" aria-label={`${paso} más`} onClick={() => setV(String(n + paso))} className="l-g !w-16 text-2xl leading-none">+</button>
      </div>
      {n !== inicial && <p className="mt-2 text-center font-bold text-[#8a4a00] dark:text-[#ffc27a]">{n < inicial ? `Faltan ${inicial - n}` : `Sobran ${n - inicial}`}</p>}
    </div>
  );
}
