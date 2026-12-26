"use client";

import { useActionState, useState } from "react";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { guardarDescuento } from "./actions";

export default function DescuentoForm() {
  const [error, enviar] = useActionState(guardarDescuento, "");
  const [motivo, setMotivo] = useState(""), [monto, setMonto] = useState("");
  return (
    <form action={enviar} className="mt-3 space-y-3">
      <div className="grid grid-cols-[1fr_8rem] gap-2">
        <label className="font-bold">Motivo<input name="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={60} autoComplete="off" placeholder="Cliente frecuente" className="l-in mt-1" /></label>
        <label className="font-bold">Monto<input name="monto" inputMode="numeric" value={monto ? Number(monto).toLocaleString("es-CL") : ""} onChange={(e) => setMonto(e.target.value.replace(/\D/g, "").slice(0, 8))} autoComplete="off" placeholder="500" className="l-in mt-1" /></label>
      </div>
      {error && <p role="alert" className="font-bold text-red-700">{error}</p>}
      <BotonEnviar disabled={!motivo.trim() || !monto} className="l-g">Guardar descuento</BotonEnviar>
    </form>
  );
}
