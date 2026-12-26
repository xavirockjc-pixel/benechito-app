"use client";

import { useState } from "react";
import DatosFactura from "@/app/_shared/facturas/DatosFactura";

/** El cliente pidió factura en la página: al cobrar se confirma con su RUT y a dónde mandarla. */
export default function FacturaPedido({ clienteId }: { clienteId: string }) {
  const [si, setSi] = useState(true);
  return (
    <div className="mb-3 space-y-3">
      <input type="hidden" name="tipoDocumento" value={si ? "factura" : "boleta"} />
      <label className="l-op flex cursor-pointer items-center justify-between gap-3 !font-extrabold">Pidió factura
        <input type="checkbox" checked={si} onChange={(e) => setSi(e.target.checked)} className="h-6 w-6 shrink-0 accent-[#1479c4]" />
      </label>
      {si && <DatosFactura clienteId={clienteId} fijo />}
    </div>
  );
}
