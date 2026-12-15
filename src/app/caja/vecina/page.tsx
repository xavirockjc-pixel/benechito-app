import Link from "next/link";
import { turnoCajaVecinaHoy } from "@/lib/dominio/caja-vecina-hoy";
import { signoCV, cvLabel, cvIcono, mensajeCierreCV, difTexto } from "@/lib/dominio/caja-vecina";
import { eliminarMovCajaVecina } from "./actions";
import MovCajaVecinaForm from "./MovCajaVecinaForm";
import AbrirCajaVecinaForm from "./AbrirCajaVecinaForm";
import EnviarWhatsApp from "@/components/EnviarWhatsApp";

export const dynamic = "force-dynamic";

const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");
const num = (v: unknown) => Number(v ?? 0);
const hora = (d: Date | string) => new Date(d).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
const diaTxt = (d: Date | string) => new Date(d).toLocaleDateString("es-CL", { weekday: "long", day: "2-digit", month: "long" });

export default async function CajaVecinaPage() {
  // Turno actual: desde la última apertura (aunque sea de otro día). Al cerrar se
  // muestra el resumen del cierre para enviarlo, y la apertura siguiente parte de
  // lo que quedó en efectivo y en la máquina.
  const turno = await turnoCajaVecinaHoy();
  const { movs, apertura, cierre, abiertaAhora, abiertaDesdeAntes, resumen: r, quedo } = turno;

  const lista = (
    <ul className="space-y-2">
      {movs.map((m) => {
        const s = signoCV(m.tipo);
        // Se puede borrar solo con la caja abierta, nunca el cierre, y la apertura
        // solo si todavía no hay movimientos (para corregir una apertura mal escrita).
        const borrable = abiertaAhora && m.tipo !== "cierre" && (m.tipo !== "apertura" || movs.length === 1);
        return (
          <li key={m.id} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            {m.foto ? <img src={m.foto} alt="comprobante" className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-cover" /> : <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-slate-50 text-lg">{cvIcono[m.tipo]}</span>}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-slate-900">{cvLabel[m.tipo]}</p>
              <p className="truncate text-[11px] text-slate-400">{hora(m.fecha)}{m.detalle ? ` · ${m.detalle}` : ""}{m.nombreUsuario ? ` · ${m.nombreUsuario}` : ""}</p>
            </div>
            {s !== 0 && <span className={`shrink-0 text-sm font-extrabold tabular-nums ${s > 0 ? "text-emerald-600" : "text-rose-600"}`}>{s > 0 ? "+" : "−"}{CLP(num(m.monto))}</span>}
            {borrable && <form action={eliminarMovCajaVecina}><input type="hidden" name="id" value={m.id} /><button className="text-xs text-slate-400 hover:text-red-500">✕</button></form>}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="mx-auto max-w-2xl">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">🏧 Caja Vecina</h1>
        <p className="text-sm text-slate-500">Movimientos del servicio Caja Vecina. <b>Separado de las ventas</b>, solo para registro y control del efectivo.</p>
      </div>

      {abiertaAhora && apertura ? (
        <>
          {/* KPIs del turno abierto */}
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Kpi label="Efectivo disponible" valor={CLP(r.efectivoEsperado)} color="#0f7a44" />
            <Kpi label="Cupo disponible" valor={CLP(r.cupoEsperado)} color="#7c3aed" />
            <Kpi label="Giros (sale)" valor={CLP(r.giros)} color="#e23b2c" />
            <Kpi label="Depósitos + pagos" valor={CLP(r.depositos + r.pagos)} color="#1479c4" />
            <Kpi label="Comisión" valor={CLP(r.comision)} color="#f28a1e" />
          </div>

          {abiertaDesdeAntes && (
            <div className="mt-4 flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm font-bold text-amber-800">⚠️ Esta Caja Vecina quedó abierta desde el <span className="capitalize">{diaTxt(apertura.fecha)}</span>. Ciérrala y ábrela de nuevo para partir hoy.</p>
              <Link href="/caja/vecina/cierre" className="shrink-0 rounded-lg bg-amber-600 px-4 py-2.5 text-center text-sm font-extrabold text-white">🔒 Cerrar esa caja</Link>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm">
            <span className="font-extrabold text-emerald-700">🔓 Caja abierta</span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-600">Partió con efectivo <b className="text-slate-800">{CLP(r.efectivoInicial)}</b></span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-600">cupo <b className="text-slate-800">{CLP(r.cupoInicial)}</b></span>
            {apertura.nombreUsuario && <span className="text-slate-400">· abrió {apertura.nombreUsuario}</span>}
            <div className="ml-auto">
              <Link href="/caja/vecina/cierre" className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-extrabold text-white active:brightness-110">🔒 Cerrar caja</Link>
            </div>
          </div>

          <div className="mt-4"><MovCajaVecinaForm /></div>
        </>
      ) : (
        <>
          {/* Caja cerrada: resumen del último cierre, listo para enviar */}
          {turno.cerrada && cierre && (
            <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
              <h2 className="font-extrabold text-slate-900">🔒 Caja cerrada · <span className="capitalize">{diaTxt(cierre.fecha)}</span> {hora(cierre.fecha)}</h2>
              <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                <Mini label="Giros" valor={CLP(r.giros)} />
                <Mini label="Depósitos" valor={CLP(r.depositos)} />
                <Mini label="Pagos" valor={CLP(r.pagos)} />
              </div>
              <div className="mt-3 space-y-1">
                <Fila label="💵 Cerró con efectivo" valor={r.efectivoContado != null ? CLP(r.efectivoContado) : "—"} nota={r.efectivoContado != null ? difTexto(r.efectivoContado, r.efectivoEsperado) : undefined} />
                <Fila label="🏧 Cerró con cupo en máquina" valor={r.cupoFinal != null ? CLP(r.cupoFinal) : "—"} nota={r.cupoFinal != null ? difTexto(r.cupoFinal, r.cupoEsperado) : undefined} />
              </div>
              <div className="mt-3"><EnviarWhatsApp texto={mensajeCierreCV(r, diaTxt(cierre.fecha))} /></div>
            </section>
          )}

          <div className="mt-4">
            <AbrirCajaVecinaForm
              quedo={quedo ? { efectivo: quedo.efectivo, cupo: quedo.cupo, fecha: diaTxt(quedo.fecha) } : null}
            />
          </div>
        </>
      )}

      {/* Movimientos del turno. Si está cerrado, quedan guardados (plegados) y no se pueden borrar. */}
      {apertura && (abiertaAhora ? (
        <div className="mt-5">
          <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-slate-500">Movimientos del turno ({r.nMovs})</h2>
          {lista}
        </div>
      ) : (
        <details className="mt-5 rounded-xl border border-slate-200 bg-white p-3">
          <summary className="cursor-pointer text-sm font-bold text-slate-600">Ver movimientos del turno cerrado ({r.nMovs})</summary>
          <div className="mt-2">{lista}</div>
        </details>
      ))}
    </div>
  );
}

function Kpi({ label, valor, color }: { label: string; valor: string; color: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-sm" style={{ borderTopColor: color, borderTopWidth: 3 }}>
      <p className="truncate text-base font-extrabold text-slate-900 tabular-nums" title={valor}>{valor}</p>
      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p>
    </div>
  );
}

function Mini({ label, valor }: { label: string; valor: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-2">
      <p className="text-sm font-extrabold text-slate-900 tabular-nums">{valor}</p>
      <p className="text-[10px] font-bold uppercase text-slate-400">{label}</p>
    </div>
  );
}

function Fila({ label, valor, nota }: { label: string; valor: string; nota?: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-600">{label}</span>
      <span className="text-right font-bold text-slate-900">{valor}{nota && <span className={`ml-2 text-xs ${nota.startsWith("✓") ? "text-green-700" : "text-red-600"}`}>{nota}</span>}</span>
    </div>
  );
}
