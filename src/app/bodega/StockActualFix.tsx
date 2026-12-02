"use client";

import { useState } from "react";
import { fijarStockConteo } from "./actions";

type Item = { id: string; nombre: string; cantidad: number; grupo: "Productos" | "Sabores"; fotoUrl?: string | null };

/** Icono (dibujito) según el producto, estilo Producción. */
export function iconoProducto(nombre: string): string {
  const n = nombre.toLowerCase();
  if (n.includes("tú y yo") || n.includes("tu y yo") || n.includes("tuyyo")) return "🍦";
  if (n.includes("paleta") && n.includes("agua")) return "🧊";
  if (n.includes("paleta")) return "🍡";
  if (n.includes("postre")) return "🍨";
  if (n.includes("copa") || n.includes("garza") || n.includes("vaso")) return "🥤";
  if (n.includes("balde") || n.includes("litro")) return "🪣";
  if (n.includes("trufa")) return "🍫";
  if (n.includes("cuchufl")) return "🥐";
  return "📦";
}

/** Dibujo (foto real si hay, si no el emoji) del producto, grande. */
export function DibujoProducto({ fotoUrl, nombre }: { fotoUrl?: string | null; nombre: string }) {
  if (fotoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={fotoUrl} alt={nombre} className="h-14 w-14 rounded-xl object-cover shadow-sm" />;
  }
  return <span className="grid h-14 w-14 place-items-center rounded-xl bg-slate-100 text-3xl">{iconoProducto(nombre)}</span>;
}

/**
 * Stock actual en TARJETAS (estilo Producción): el dibujo del helado + los
 * botones −/+ y el número grande. El bodeguero ve lo que hay y lo ajusta ahí
 * mismo. Guarda solo lo que cambió (deja el ajuste registrado).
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

  const grupos = ["Productos", "Sabores"] as const;
  const variosGrupos = grupos.filter((x) => items.some((it) => it.grupo === x)).length > 1;

  return (
    <form action={fijarStockConteo}>
      <input type="hidden" name="zona" value="bodega" />
      <input type="hidden" name="items" value={JSON.stringify(cambios)} />
      <p className="mb-2 text-[11px] text-slate-400">✏️ Toca <b>−/+</b> o el número para dejar lo que hay de verdad. Queda como <b>corrección</b> (no es merma).</p>

      {grupos.map((g) => {
        const rows = items.filter((it) => it.grupo === g);
        if (rows.length === 0) return null;
        return (
          <div key={g} className="mt-1">
            {variosGrupos && <p className="mb-1 mt-2 text-xs font-bold uppercase tracking-wide text-slate-400">{g}</p>}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {rows.map((it) => {
                const cambiado = val[it.id] !== undefined && Number(val[it.id] || 0) !== it.cantidad;
                return (
                  <div key={it.id} className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center shadow-sm ${cambiado ? "border-[#b45309] bg-amber-50" : "border-slate-200 bg-white"}`}>
                    <DibujoProducto fotoUrl={it.fotoUrl} nombre={it.nombre} />
                    <p className="line-clamp-2 min-h-[2.1rem] text-xs font-bold leading-tight text-slate-800">{it.nombre}</p>
                    <div className="flex w-full items-center justify-between gap-1">
                      <button type="button" onClick={() => paso(it, -1)} aria-label="Menos"
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-xl font-bold text-slate-600 active:scale-95">−</button>
                      <input
                        type="number" min="0" step="1" inputMode="numeric"
                        value={nStr(it)}
                        onChange={(e) => set(it.id, e.target.value)}
                        className={`w-full min-w-0 rounded-lg border px-1 py-1.5 text-center text-lg font-extrabold outline-none ${cambiado ? "border-[#b45309] text-[#b45309]" : "border-slate-200 text-slate-900"}`}
                      />
                      <button type="button" onClick={() => paso(it, 1)} aria-label="Más"
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#b45309]/10 text-xl font-bold text-[#b45309] active:scale-95">+</button>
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
