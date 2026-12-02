"use client";

import { useState } from "react";
import { fijarStockConteo } from "./actions";
import { DibujoProducto, BotonFotoProducto, seccionMayor, SECCION_INFO, colorFondo } from "./_stockUI";

type Item = { id: string; nombre: string; cantidad: number; grupo: "Productos" | "Sabores"; fotoUrl?: string | null; linea?: string | null; esProducto?: boolean };

export { iconoProducto, DibujoProducto } from "./_stockUI";

/**
 * Stock actual en TARJETAS (estilo Producción) agrupadas por sección (Helados /
 * Confitería y dulces), con color de fondo propio, el dibujo/foto del helado y
 * los botones −/+. Se puede ponerle/cambiar la foto a cada producto ahí mismo.
 * Guarda solo lo que cambió (deja el ajuste registrado).
 */
export default function StockActualFix({ items }: { items: Item[] }) {
  const [val, setVal] = useState<Record<string, string>>({});

  const nStr = (it: Item) => val[it.id] ?? String(it.cantidad);
  const nNum = (it: Item) => Number(nStr(it) || 0);
  const set = (id: string, s: string) => setVal((p) => ({ ...p, [id]: s.replace(/[^0-9]/g, "") }));
  const paso = (it: Item, d: number) => set(it.id, String(Math.max(0, nNum(it) + d)));

  const cambios = items
    .filter((it) => val[it.id] !== undefined && Number(val[it.id] || 0) !== it.cantidad)
    .map((it) => ({ id: it.id, cantidad: Number(val[it.id] || 0) }));

  // Agrupa por sección mayor: helados primero, dulces después.
  const secciones = ["helado", "dulce"] as const;

  return (
    <form action={fijarStockConteo}>
      <input type="hidden" name="zona" value="bodega" />
      <input type="hidden" name="items" value={JSON.stringify(cambios)} />
      <p className="mb-2 text-[11px] text-slate-400">✏️ Toca <b>−/+</b> o el número para dejar lo que hay de verdad (queda como <b>corrección</b>). Toca <b>📷 foto</b> para ponerle su dibujo.</p>

      {secciones.map((sec) => {
        const rows = items.filter((it) => seccionMayor(it.linea, it.nombre) === sec);
        if (rows.length === 0) return null;
        const info = SECCION_INFO[sec];
        return (
          <div key={sec} className="mt-3">
            <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-500">{info.emoji} {info.label}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {rows.map((it) => {
                const cambiado = val[it.id] !== undefined && Number(val[it.id] || 0) !== it.cantidad;
                const col = colorFondo(it.id);
                const prodId = it.esProducto ? it.id.split(":")[1] : null;
                return (
                  <div key={it.id} className="flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center shadow-sm"
                    style={{ background: cambiado ? "#fffbeb" : col.bg, borderColor: cambiado ? "#b45309" : col.br }}>
                    <DibujoProducto fotoUrl={it.fotoUrl} nombre={it.nombre} />
                    {prodId && <BotonFotoProducto productoId={prodId} nombre={it.nombre} />}
                    <p className="line-clamp-2 min-h-[2.1rem] text-xs font-bold leading-tight text-slate-800">{it.nombre}</p>
                    <div className="flex w-full items-center justify-between gap-1">
                      <button type="button" onClick={() => paso(it, -1)} aria-label="Menos"
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/70 text-xl font-bold text-slate-600 active:scale-95">−</button>
                      <input
                        type="number" min="0" step="1" inputMode="numeric"
                        value={nStr(it)}
                        onChange={(e) => set(it.id, e.target.value)}
                        className={`w-full min-w-0 rounded-lg border bg-white/80 px-1 py-1.5 text-center text-lg font-extrabold outline-none ${cambiado ? "border-[#b45309] text-[#b45309]" : "border-slate-200 text-slate-900"}`}
                      />
                      <button type="button" onClick={() => paso(it, 1)} aria-label="Más"
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/70 text-xl font-bold text-[#b45309] active:scale-95">+</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {cambios.length > 0 && (
        <button className="mt-3 w-full rounded-xl bg-[#b45309] py-3 text-base font-extrabold text-white shadow active:brightness-95">
          Guardar cambios ({cambios.length})
        </button>
      )}
    </form>
  );
}
