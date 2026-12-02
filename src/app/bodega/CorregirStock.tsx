"use client";

import { useMemo, useState } from "react";
import { fijarStockConteo } from "./actions";
import { DibujoProducto, BotonFotoProducto, seccionMayor, SECCION_INFO, colorFondo } from "./_stockUI";

type Item = { id: string; nombre: string; actual: number; grupo: "Productos" | "Sabores"; fotoUrl?: string | null; linea?: string | null; esProducto?: boolean };

/**
 * Conteo / corrección de stock: se escribe cuántos HAY de verdad y el sistema deja
 * ese número (no suma ni resta ventas). Sirve mientras no hay un orden fijo de
 * entradas/salidas: se corrobora y se edita directo. Solo guarda lo que cambió y
 * SIEMPRE deja el ajuste registrado para poder comparar después. `zona` = dónde
 * se cuenta (bodega o sala/local).
 */
export default function CorregirStock({ items, zona = "bodega" }: { items: Item[]; zona?: "bodega" | "sala" }) {
  const [valores, setValores] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const [nota, setNota] = useState("");

  const val = (it: Item) => (valores[it.id] ?? String(it.actual));
  const set = (id: string, v: string) => setValores((s) => ({ ...s, [id]: v.replace(/[^0-9]/g, "") }));
  const nNum = (it: Item) => Number(val(it) || 0);
  const paso = (it: Item, d: number) => set(it.id, String(Math.max(0, nNum(it) + d)));

  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const filtrados = useMemo(
    () => (q.trim() ? items.filter((it) => norm(it.nombre).includes(norm(q.trim()))) : items),
    [items, q],
  );

  // Solo enviamos lo que el usuario cambió respecto al valor actual.
  const cambios = items
    .filter((it) => valores[it.id] !== undefined && Number(valores[it.id] || 0) !== it.actual)
    .map((it) => ({ id: it.id, cantidad: Number(valores[it.id] || 0) }));

  const secciones = ["helado", "dulce"] as const;

  return (
    <details className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 shadow-sm">
      <summary className="cursor-pointer text-sm font-extrabold text-blue-800">
        ✏️ Rectificar / corregir el stock
      </summary>
      <p className="mt-1 text-xs text-slate-500">
        Escribe cuántos hay <b>de verdad</b> y el sistema lo deja en ese número. Úsalo cuando <b>faltó anotar algo</b>, cuando <b>otra persona sacó</b> sin registrar, o para cuadrar. Deja una nota del porqué.
      </p>

      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar producto o sabor…"
        className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500"
      />

      <form action={fijarStockConteo} className="mt-3">
        <input type="hidden" name="zona" value={zona} />
        <input type="hidden" name="items" value={JSON.stringify(cambios)} />

        {/* Nota del porqué: dónde quedó, qué faltó ingresar, quién sacó sin anotar… */}
        <label className="block text-xs font-bold text-slate-600">📝 Nota (por qué se rectifica)
          <input
            name="nota"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Ej: faltó ingresar 50 del lunes · quedó en el local · sacó Pedro sin anotar"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
          />
        </label>

        {secciones.map((sec) => {
          const rows = filtrados.filter((it) => seccionMayor(it.linea, it.nombre) === sec);
          if (rows.length === 0) return null;
          const info = SECCION_INFO[sec];
          return (
            <div key={sec} className="mt-3">
              <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-500">{info.emoji} {info.label}</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {rows.map((it) => {
                  const cambiado = valores[it.id] !== undefined && Number(valores[it.id] || 0) !== it.actual;
                  const col = colorFondo(it.id);
                  const prodId = it.esProducto ? it.id.split(":")[1] : null;
                  return (
                    <div key={it.id} className="flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center shadow-sm"
                      style={{ background: cambiado ? "#eff6ff" : col.bg, borderColor: cambiado ? "#3b82f6" : col.br }}>
                      <DibujoProducto fotoUrl={it.fotoUrl} nombre={it.nombre} />
                      {prodId && <BotonFotoProducto productoId={prodId} nombre={it.nombre} />}
                      <p className="line-clamp-2 min-h-[2.1rem] text-xs font-bold leading-tight text-slate-800">
                        {it.nombre}<span className="block text-[10px] font-normal text-slate-400">hay {it.actual}</span>
                      </p>
                      <div className="flex w-full items-center justify-between gap-1">
                        <button type="button" onClick={() => paso(it, -1)} aria-label="Menos"
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/70 text-xl font-bold text-slate-600 active:scale-95">−</button>
                        <input
                          type="number" min="0" step="1" inputMode="numeric"
                          value={val(it)}
                          onChange={(e) => set(it.id, e.target.value)}
                          className={`w-full min-w-0 rounded-lg border bg-white/80 px-1 py-1.5 text-center text-lg font-extrabold outline-none ${cambiado ? "border-blue-500 text-blue-700" : "border-slate-200 text-slate-900"}`}
                        />
                        <button type="button" onClick={() => paso(it, 1)} aria-label="Más"
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/70 text-xl font-bold text-blue-600 active:scale-95">+</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        <button
          disabled={cambios.length === 0}
          className="mt-4 w-full rounded-xl bg-blue-600 py-3 text-base font-extrabold text-white shadow active:brightness-95 disabled:opacity-40"
        >
          {cambios.length > 0 ? `Guardar rectificación (${cambios.length} cambio${cambios.length > 1 ? "s" : ""})` : "Sin cambios"}
        </button>
      </form>
    </details>
  );
}
