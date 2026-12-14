import { CLP, fmtU, NOMBRE_LUGAR, NOMBRE_TURNO, type PagoTurno } from "@/lib/dominio/pago-produccion";

/**
 * Un turno: lo fabricado (producto × unidades × precio de pago) y el pago total,
 * con la parte de cada persona si fueron varios. Se usa en la app de Producción.
 */
export default function TarjetaTurnoPago({ t }: { t: PagoTurno }) {
  const titulo = `${t.turno ? (NOMBRE_TURNO[t.turno] ?? `Turno ${t.turno}`) : "Sin turno"}${t.maquina ? ` · ${NOMBRE_LUGAR[t.maquina] ?? t.maquina}` : ""}`;
  const varios = t.porPersona.length > 1;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="min-w-0 truncate text-sm font-extrabold text-slate-900">{titulo}</h3>
        <span className="shrink-0 text-right">
          <span className="block text-base font-extrabold tabular-nums text-emerald-700">{CLP(t.monto)}</span>
          <span className="block text-[10px] font-bold text-slate-400">{fmtU(t.unidades)} u. fabricadas</span>
        </span>
      </div>
      <p className="mt-0.5 text-[11px] text-slate-500">
        👤 {t.porPersona.map((p) => p.persona).join(", ")}
      </p>
      <ul className="mt-2 divide-y divide-slate-100 text-sm">
        {t.filas.map((f) => (
          <li key={f.producto} className="flex items-center justify-between gap-2 py-1">
            <span className="min-w-0 truncate text-slate-700">
              {f.producto} <span className="text-slate-400">· {fmtU(f.unidades)} × {f.precio > 0 ? CLP(f.precio) : "$?"}</span>
            </span>
            <span className={`shrink-0 font-bold tabular-nums ${f.precio > 0 ? "text-slate-900" : "text-amber-600"}`}>
              {f.precio > 0 ? CLP(f.monto) : "sin precio"}
            </span>
          </li>
        ))}
      </ul>
      {varios && (
        <p className="mt-2 rounded-lg bg-emerald-50 px-2 py-1.5 text-[11px] font-semibold text-emerald-800">
          Cada uno: {t.porPersona.map((p) => `${p.persona} ${CLP(p.monto)}`).join(" · ")}
        </p>
      )}
    </section>
  );
}
