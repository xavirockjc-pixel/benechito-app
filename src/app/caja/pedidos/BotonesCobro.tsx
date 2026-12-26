"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { fmtCLP } from "@/lib/dominio/pedidos";
import BotonConfirmar from "../BotonConfirmar";

const MEDIOS = [["efectivo", "Efectivo"], ["debito", "Débito"], ["transferencia", "Transferencia"]] as const;

/** Se elige cómo paga y después se confirma: un toque de más no cobra. */
export default function BotonesCobro({ total }: { total: number }) {
  const [medio, setMedio] = useState("");
  const { pending } = useFormStatus();
  return (
    <div className="mt-2 space-y-2">
      <div className="grid grid-cols-3 gap-2">
        {MEDIOS.map(([m, texto]) => (
          <button key={m} type="button" aria-pressed={medio === m} disabled={pending} onClick={() => setMedio(m)} className="l-op !min-h-[56px] !px-0 !text-[14px]">{texto}</button>
        ))}
      </div>
      {medio && (
        <>
          <input type="hidden" name="medio" value={medio} />
          <BotonConfirmar key={medio}>Confirmar {fmtCLP(total)} en {MEDIOS.find(([m]) => m === medio)![1].toLowerCase()}</BotonConfirmar>
          <button type="button" disabled={pending} onClick={() => setMedio("")} className="block w-full py-2 text-center font-bold text-slate-500 underline">Volver</button>
        </>
      )}
    </div>
  );
}
