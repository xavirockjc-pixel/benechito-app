"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import DatosFactura from "@/app/_shared/facturas/DatosFactura";
import { completarDatos } from "../actions";

/** Los datos del cliente que faltan, o cambiar a dónde se manda. */
export default function Completar({ id, clienteId, destino, falta }: { id: string; clienteId: string; destino: string; falta: string[] }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false), [error, setError] = useState(""), [guardando, guardar] = useTransition();
  return (
    <section aria-label="A dónde va" className="l-carta space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0"><p className="text-sm text-slate-500">Se manda a</p><p className={`break-words font-bold ${destino ? "" : "text-[#8a4a00] dark:text-[#ffc27a]"}`}>{destino || "Falta a dónde"}</p></div>
        <button type="button" onClick={() => setAbierto(!abierto)} className="l-op shrink-0">{abierto ? "Cerrar" : falta.length || !destino ? "Completar" : "Cambiar"}</button>
      </div>
      {!abierto && falta.length > 0 && <p className="font-bold text-[#8a4a00] dark:text-[#ffc27a]">Falta {falta.join(", ")}</p>}
      {abierto && (
        <form action={(fd) => guardar(async () => { const r = await completarDatos(fd); setError(r.ok ? "" : r.texto); if (r.ok) { setAbierto(false); router.refresh(); } })} className="space-y-3">
          <input type="hidden" name="id" value={id} />
          <DatosFactura clienteId={clienteId} fijo />
          {error && <p role="alert" className="font-bold text-red-700">{error}</p>}
          <button disabled={guardando} className="l-b">{guardando ? "Guardando…" : "Guardar"}</button>
        </form>
      )}
    </section>
  );
}
