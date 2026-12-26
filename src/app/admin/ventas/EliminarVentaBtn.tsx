"use client";

import { eliminarVenta } from "./actions";

/** Botón para eliminar/deshacer una venta, desde la lista o su ficha, con confirmación. */
export default function EliminarVentaBtn({ ventaId, enFicha = false }: { ventaId: string; enFicha?: boolean }) {
  return (
    <form
      action={eliminarVenta}
      onSubmit={(e) => {
        if (!confirm("¿Eliminar esta venta y reponer su stock? No se puede deshacer.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="ventaId" value={ventaId} />
      {!enFicha && <input type="hidden" name="volver" value="lista" />}
      <button className={`${enFicha ? "text-sm" : "text-xs"} font-semibold text-red-500 hover:text-red-700`}>{enFicha ? "Eliminar venta" : "Eliminar"}</button>
    </form>
  );
}
