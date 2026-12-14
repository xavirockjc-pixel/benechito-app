import Link from "next/link";
import { gananciasProduccion, resumenPorPersona, semanaDePago, ymd, CLP, fmtU } from "@/lib/dominio/pago-produccion";

const DIAS = ["Sáb", "Dom", "Lun", "Mar", "Mié", "Jue", "Vie"];
const fechaCorta = (d: Date) => d.toLocaleDateString("es-CL", { day: "numeric", month: "short" });

/**
 * Pago semanal por producción: lo que ganó cada persona, día a día, y la suma de
 * la semana (sábado a viernes) para pagar el viernes. Se usa en la app de
 * Producción y en el panel central (mismos números en los dos lados).
 */
export default async function PagoSemanalProduccion({ semana, baseHref, linkTarifas }: { semana?: string; baseHref: string; linkTarifas?: string }) {
  const ref = semana && /^\d{4}-\d{2}-\d{2}$/.test(semana) ? new Date(semana + "T12:00:00") : new Date();
  const { desde, hasta, viernes } = semanaDePago(ref);
  const lineas = await gananciasProduccion(desde, hasta);
  const personas = resumenPorPersona(lineas);
  const totalSemana = personas.reduce((s, p) => s + p.monto, 0);
  const unidadesSemana = personas.reduce((s, p) => s + p.unidades, 0);
  const sinPrecio = [...new Set(lineas.filter((l) => l.sinPrecio).map((l) => l.producto))];

  const dias = Array.from({ length: 7 }, (_, i) => { const d = new Date(desde); d.setDate(desde.getDate() + i); return d; });
  const prev = new Date(desde); prev.setDate(desde.getDate() - 7);
  const next = new Date(desde); next.setDate(desde.getDate() + 7);
  const esActual = ymd(semanaDePago(new Date()).desde) === ymd(desde);
  const sep = baseHref.includes("?") ? "&" : "?";

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
        <Link href={`${baseHref}${sep}s=${ymd(prev)}`} className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-bold text-slate-600">‹</Link>
        <div className="text-center">
          <p className="text-sm font-extrabold text-slate-900">Semana {fechaCorta(desde)} – {fechaCorta(viernes)}</p>
          <p className="text-[11px] font-semibold text-emerald-700">{esActual ? "Se paga este viernes" : "Pago del viernes"} {fechaCorta(viernes)}</p>
        </div>
        <Link href={`${baseHref}${sep}s=${ymd(next)}`} className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-bold text-slate-600">›</Link>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-emerald-600 p-3 text-center text-white shadow">
          <p className="text-xl font-extrabold tabular-nums">{CLP(totalSemana)}</p>
          <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-100">A pagar la semana</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-sm">
          <p className="text-xl font-extrabold tabular-nums text-slate-900">{fmtU(unidadesSemana)}</p>
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Unidades fabricadas</p>
        </div>
      </div>

      {sinPrecio.length > 0 && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          ⚠️ Sin precio de pago (cuentan $0): <b>{sinPrecio.slice(0, 6).join(", ")}{sinPrecio.length > 6 ? "…" : ""}</b>.
          {linkTarifas ? <> Ponles valor en <Link href={linkTarifas} className="font-bold underline">tarifas de trato</Link>.</> : " Avisa a la central para que le ponga valor."}
        </p>
      )}

      {personas.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">Sin producción registrada esta semana.</p>
      ) : (
        <div className="space-y-2">
          {personas.map((p) => (
            <div key={p.persona} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate font-extrabold text-slate-900">👤 {p.persona}</span>
                <span className="shrink-0 text-base font-extrabold text-emerald-700 tabular-nums">{CLP(p.monto)}</span>
              </div>
              <p className="text-[11px] text-slate-400">{fmtU(p.unidades)} u. en la semana</p>
              <div className="mt-2 grid grid-cols-7 gap-1 text-center">
                {dias.map((d, i) => {
                  const e = p.porDia.get(ymd(d));
                  return (
                    <div key={i} className={`rounded-lg px-0.5 py-1 ${e ? "bg-emerald-50" : "bg-slate-50"}`}>
                      <p className="text-[9px] font-bold uppercase text-slate-400">{DIAS[i]} {d.getDate()}</p>
                      <p className={`text-[10px] font-extrabold tabular-nums ${e ? "text-emerald-700" : "text-slate-300"}`}>{e ? CLP(e.monto) : "—"}</p>
                      {e && <p className="text-[9px] text-slate-400">{fmtU(e.unidades)} u.</p>}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="text-[10px] text-slate-400">Si en un registro hay varios nombres, lo ganado se divide en partes iguales. Los montos se calculan con los precios de pago de hoy.</p>
    </section>
  );
}
