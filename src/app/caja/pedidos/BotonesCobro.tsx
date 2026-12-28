"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

const MEDIOS = [["efectivo", "Efectivo"], ["debito", "Débito"], ["transferencia", "Transferencia"]] as const;

/**
 * Al tocar cómo paga, el pedido queda cobrado y entregado. Los botones parten apagados un instante,
 * para que un doble toque en el botón anterior no cobre, y se apagan mientras guarda.
 */
export default function BotonesCobro() {
  const { pending, data } = useFormStatus();
  const [listo, setListo] = useState(false);
  useEffect(() => { const t = setTimeout(() => setListo(true), 600); return () => clearTimeout(t); }, []);
  return (
    <div className="mt-2 grid grid-cols-3 gap-2">
      {MEDIOS.map(([m, texto]) => (
        <button key={m} type="submit" name="medio" value={m} disabled={!listo || pending} className="l-op !min-h-[56px] !px-0 !text-[14px]">{pending && data?.get("medio") === m ? "Guardando…" : texto}</button>
      ))}
    </div>
  );
}
