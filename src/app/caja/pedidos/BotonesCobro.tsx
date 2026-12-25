"use client";

import { useFormStatus } from "react-dom";

const MEDIOS = [["efectivo", "💵", "Efectivo"], ["debito", "💳", "Tarjeta"], ["transferencia", "📲", "Transferencia"]] as const;

/** Un botón por medio de pago: cobra al tiro. Se apagan mientras se guarda (doble toque). */
export default function BotonesCobro() {
  const { pending } = useFormStatus();
  return (
    <div className="mt-2 grid grid-cols-3 gap-2">
      {MEDIOS.map(([m, icono, texto]) => (
        <button key={m} type="submit" name="medio" value={m} disabled={pending}
          className="flex flex-col items-center gap-0.5 rounded-xl border-2 border-[#1479c4] bg-white py-2.5 text-xs font-extrabold text-[#1479c4] active:scale-95 disabled:opacity-50">
          <span className="text-xl">{icono}</span>{pending ? "Guardando…" : texto}
        </button>
      ))}
    </div>
  );
}
