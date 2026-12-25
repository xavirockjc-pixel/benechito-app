"use client";

import { useFormStatus } from "react-dom";

const MEDIOS = [["efectivo", "Efectivo"], ["debito", "Tarjeta"], ["transferencia", "Transferencia"]] as const;

/** Un botón por medio de pago: cobra al tiro. Se apagan mientras se guarda (doble toque). */
export default function BotonesCobro() {
  const { pending } = useFormStatus();
  return (
    <div className="mt-2 grid grid-cols-3 gap-2">
      {MEDIOS.map(([m, texto]) => (
        <button key={m} type="submit" name="medio" value={m} disabled={pending}
          className="l-b px-1 !text-[14px]">
          {pending ? "Guardando…" : texto}
        </button>
      ))}
    </div>
  );
}
