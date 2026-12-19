import Link from "next/link";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { ventasLocal, rangoDesdeTexto, atajosRango, MEDIO_SIMPLE } from "@/lib/dominio/ventas-local-dia";
import CorregirVenta from "@/app/_shared/CorregirVenta";

/**
 * Ventas del LOCAL en el panel: calendario (un día o un rango), resumen por medio
 * de pago, lo más vendido (productos y tipos) y cada venta con su hora y detalle.
 * Solo lectura, salvo "Corregir" (con la clave del dueño), igual que en la caja.
 */
export default async function VentasLocalPanel({ base, desde, hasta }: { base: string; desde?: string; hasta?: string }) {
  const rango = rangoDesdeTexto(desde, hasta);
  const r = await ventasLocal({ desde: rango.desde, hasta: rango.hasta });
  const unDia = rango.dDesde === rango.dHasta;
  const atajos = atajosRango();
  const diaTxt = (iso: string, largo = false) =>
    new Date(iso + "T12:00:00").toLocaleDateString("es-CL", largo ? { weekday: "long", day: "numeric", month: "long" } : { weekday: "short", day: "numeric", month: "short" });
  const titulo = unDia ? diaTxt(rango.dDesde, true) : `${diaTxt(rango.dDesde)} al ${diaTxt(rango.dHasta)}`;
  const maxDia = Math.max(1, ...r.dias.map((d) => d.total));
  const maxProd = Math.max(1, ...r.productos.slice(0, 10).map((p) => p.cantidad));
  const maxTipo = Math.max(1, ...r.tipos.map((t) => t.total));
  const ticket = r.n ? r.total / r.n : 0;
  const LIMITE = 300;

  return (
    <section className="space-y-4">
      {/* Calendario: atajos + desde/hasta */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-2">
          {atajos.map((a) => {
            const on = a.desde === rango.dDesde && a.hasta === rango.dHasta;
            return (
              <Link key={a.label} href={`${base}?desde=${a.desde}&hasta=${a.hasta}`}
                className={`rounded-full px-4 py-2 text-sm font-bold ${on ? "bg-[#1479c4] text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
                {a.label}
              </Link>
            );
          })}
        </div>
        <form method="get" action={base} className="mt-3 flex flex-wrap items-end gap-2">
          <label className="text-xs font-bold text-slate-500">Desde
            <input type="date" name="desde" defaultValue={rango.dDesde} className="mt-1 block rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" />
          </label>
          <label className="text-xs font-bold text-slate-500">Hasta
            <input type="date" name="hasta" defaultValue={rango.dHasta} className="mt-1 block rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" />
          </label>
          <button className="rounded-lg bg-[#f28a1e] px-4 py-2 text-sm font-extrabold text-white hover:bg-[#e0730c]">Ver</button>
        </form>
      </div>

      {/* Resumen */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-400 first-letter:uppercase">{titulo}</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
          <p className="text-3xl font-extrabold text-[#123a5c]">{fmtCLP(r.total)}</p>
          <p className="text-sm text-slate-500">{r.n} {r.n === 1 ? "venta" : "ventas"} · promedio {fmtCLP(ticket)}</p>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-white">
          <div className="rounded-xl bg-[#2f9e44] p-2"><p className="text-xs font-bold opacity-90">💵 Efectivo</p><p className="font-extrabold">{fmtCLP(r.porMedio.efectivo)}</p></div>
          <div className="rounded-xl bg-[#1479c4] p-2"><p className="text-xs font-bold opacity-90">💳 Tarjeta</p><p className="font-extrabold">{fmtCLP(r.porMedio.tarjeta)}</p></div>
          <div className="rounded-xl bg-[#f28a1e] p-2"><p className="text-xs font-bold opacity-90">📲 Transferencia</p><p className="font-extrabold">{fmtCLP(r.porMedio.transferencia)}</p></div>
        </div>
        {r.porMedio.otros > 0 && <p className="mt-2 text-center text-xs text-slate-500">Otros medios (fiado y otros): <b>{fmtCLP(r.porMedio.otros)}</b></p>}

        {!unDia && r.dias.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-bold text-slate-500">Por día</p>
            <ul className="mt-1 space-y-1">
              {r.dias.map((d) => (
                <li key={d.dia}>
                  <Link href={`${base}?desde=${d.dia}&hasta=${d.dia}`} className="flex items-center gap-2 text-sm hover:opacity-80">
                    <span className="w-24 shrink-0 capitalize text-slate-600">{diaTxt(d.dia)}</span>
                    <span className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <span className="block h-full rounded-full bg-[#1479c4]" style={{ width: `${(d.total / maxDia) * 100}%` }} />
                    </span>
                    <span className="w-24 shrink-0 text-right font-bold text-slate-800">{fmtCLP(d.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Lo más vendido */}
      {r.productos.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-extrabold text-slate-900">🏆 Lo más vendido</h3>
            <ul className="mt-2 space-y-1.5">
              {r.productos.slice(0, 10).map((p, i) => (
                <li key={i} className="text-sm">
                  <div className="flex justify-between gap-2"><span className="truncate text-slate-700">{i + 1}. {p.nombre}</span><span className="shrink-0 font-bold text-slate-900">{p.cantidad} u · {fmtCLP(p.total)}</span></div>
                  <div className="mt-0.5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#f28a1e]" style={{ width: `${(p.cantidad / maxProd) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-extrabold text-slate-900">🍦 Por tipo de producto</h3>
            <ul className="mt-2 space-y-1.5">
              {r.tipos.slice(0, 10).map((t) => (
                <li key={t.tipo} className="text-sm">
                  <div className="flex justify-between gap-2"><span className="truncate text-slate-700">{t.tipo}</span><span className="shrink-0 font-bold text-slate-900">{t.cantidad} u · {fmtCLP(t.total)}</span></div>
                  <div className="mt-0.5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#1479c4]" style={{ width: `${(t.total / maxTipo) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Cada venta */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-extrabold text-slate-900">🧾 Cada venta <span className="text-xs font-normal text-slate-400">({r.n})</span></h3>
        {r.ventas.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No hay ventas del local en estas fechas.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {r.ventas.slice(0, LIMITE).map((v) => {
              const m = MEDIO_SIMPLE[v.medio] ?? MEDIO_SIMPLE.otro;
              const resumen = v.items.map((it) => `${it.cantidad} ${it.nombre}`).join(", ") || "Sin detalle";
              const fecha = unDia ? v.hora : `${new Date(v.fecha).toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit" })} ${v.hora}`;
              return (
                <li key={v.id} className="rounded-xl border border-slate-100">
                  <details>
                    <summary className="flex cursor-pointer list-none items-center gap-2 p-2.5">
                      <span className="w-12 shrink-0 text-sm font-bold text-[#123a5c] sm:w-24">{fecha}</span>
                      <span className="shrink-0">{m.emoji}</span>
                      <span className="min-w-0 flex-1 truncate text-sm text-slate-600">{resumen}</span>
                      <span className="shrink-0 font-bold text-slate-900">{fmtCLP(v.total)}</span>
                    </summary>
                    <div className="border-t border-slate-100 px-2.5 py-2 text-sm">
                      <ul className="space-y-1">
                        {v.items.map((it, i) => (
                          <li key={i} className="flex justify-between gap-2">
                            <span className="text-slate-700">{it.cantidad} × {it.nombre} <span className="text-xs text-slate-400">· {it.tipo}</span></span>
                            <span className="shrink-0 text-slate-500">{fmtCLP(it.cantidad * it.precioUnit)}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-1.5 text-xs text-slate-400">{m.emoji} {m.label}{v.cliente ? ` · ${v.cliente}` : " · Mostrador"}</p>
                      <CorregirVenta ventaId={v.id} medioActual={v.medioRaw} />
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
        {r.ventas.length > LIMITE && <p className="mt-2 text-xs text-slate-400">Se muestran las {LIMITE} más recientes. Elige menos días para ver el resto.</p>}

        {r.movimientos.length > 0 && (
          <details className="mt-3 border-t border-slate-100 pt-2">
            <summary className="cursor-pointer text-xs font-bold text-slate-600">💵 Plata que entró o salió del cajón ({r.movimientos.length})</summary>
            <ul className="mt-1 divide-y divide-slate-100 text-sm">
              {r.movimientos.map((mv) => (
                <li key={mv.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span className="min-w-0 truncate text-slate-700">{mv.tipo === "ingreso" ? "➕" : "➖"} {mv.concepto} <span className="text-xs text-slate-400">· {mv.hora}</span></span>
                  <span className={`shrink-0 font-bold ${mv.tipo === "ingreso" ? "text-emerald-600" : "text-rose-600"}`}>{mv.tipo === "ingreso" ? "+" : "−"}{fmtCLP(mv.monto)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}
