import Link from "next/link";
import { turnoCajaVecinaHoy } from "@/lib/dominio/caja-vecina-hoy";
import { mensajeCierreCV, difTexto } from "@/lib/dominio/caja-vecina";
import AbrirCajaVecinaForm from "./AbrirCajaVecinaForm";
import { ajustarEfectivoCV, anularAjusteCV } from "./actions";
import EnviarWhatsApp from "@/components/EnviarWhatsApp";

export const dynamic = "force-dynamic";

const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");
const hora = (d: Date | string) => new Date(d).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
const diaTxt = (d: Date | string) => new Date(d).toLocaleDateString("es-CL", { weekday: "long", day: "2-digit", month: "long" });

/**
 * Caja Vecina simple: solo se ABRE y se CIERRA con dos montos, el efectivo disponible y
 * el cupo de la máquina. Ya no se anotan giros ni depósitos (la máquina los tiene).
 * Al cerrar, efectivo + cupo debe dar lo mismo que al abrir. Si se agrega o saca
 * efectivo de afuera, se anota aparte mientras la caja está abierta.
 */
export default async function CajaVecinaPage({ searchParams }: { searchParams?: Promise<{ cerrada?: string }> }) {
  const sp = (await searchParams) ?? {};
  const { movs, apertura, cierre, abiertaAhora, abiertaDesdeAntes, resumen: r, quedo } = await turnoCajaVecinaHoy();
  const recienCerrada = sp.cerrada === "1" && !abiertaAhora;
  const ajustes = movs.filter((m) => m.tipo === "ajuste" || m.tipo === "retiro");
  const quedoForm = quedo ? { efectivo: quedo.efectivo, cupo: quedo.cupo, fecha: diaTxt(quedo.fecha) } : null;

  return (
    <div className="mx-auto max-w-md">
      <h1 className="font-display text-2xl font-extrabold text-slate-900">🏧 Caja Vecina</h1>
      <p className="text-sm text-slate-500">Solo se abre y se cierra: efectivo disponible y cupo de la máquina. <b>Aparte de las ventas.</b></p>

      {abiertaAhora && apertura ? (
        <section className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm">
          <h2 className="text-lg font-extrabold text-emerald-800">🔓 Abierta</h2>
          <p className="text-sm text-slate-600">Desde el <span className="capitalize">{diaTxt(apertura.fecha)}</span> a las {hora(apertura.fecha)}{apertura.nombreUsuario ? ` · abrió ${apertura.nombreUsuario}` : ""}</p>
          <div className="mt-3 space-y-1 rounded-xl bg-white p-3 text-sm">
            <Fila label="💵 Abrió con efectivo" valor={CLP(r.efectivoInicial)} />
            <Fila label="🏧 Abrió con cupo" valor={CLP(r.cupoInicial)} />
            <Fila label="Total (efectivo + cupo)" valor={CLP(r.totalInicial)} fuerte />
            {r.agregado > 0 && <Fila label="➕ Efectivo agregado" valor={CLP(r.agregado)} />}
            {r.sacado > 0 && <Fila label="➖ Efectivo sacado" valor={CLP(r.sacado)} />}
            {(r.agregado > 0 || r.sacado > 0) && <Fila label="Al cerrar debe dar" valor={CLP(r.totalEsperado)} fuerte />}
          </div>

          {/* Agregar o sacar efectivo: aparte, sin giros ni depósitos */}
          <form action={ajustarEfectivoCV} className="mt-3 rounded-xl bg-white p-3 text-sm">
            <input type="hidden" name="volver" value="/caja/vecina" />
            <p className="mb-2 font-extrabold text-slate-800">💵 ¿Agregaste o sacaste efectivo?</p>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 font-bold text-slate-700"><input type="radio" name="accion" value="agregar" defaultChecked /> ➕ Agregué</label>
              <label className="flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 font-bold text-slate-700"><input type="radio" name="accion" value="sacar" /> ➖ Saqué</label>
            </div>
            <input name="monto" inputMode="numeric" placeholder="Monto" required className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-base font-bold text-slate-800 outline-none focus:border-[#1479c4]" />
            <input name="detalle" placeholder="Motivo (opcional)" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 outline-none focus:border-[#1479c4]" />
            <button className="mt-2 w-full rounded-lg bg-[#1479c4] py-2 font-extrabold text-white active:brightness-95">Guardar</button>
          </form>
          {ajustes.length > 0 && (
            <ul className="mt-2 space-y-1 text-sm">
              {ajustes.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5">
                  <span className="text-slate-600">{m.tipo === "ajuste" ? "➕ Agregado" : "➖ Sacado"} {CLP(Number(m.monto))} · {hora(m.fecha)}{m.detalle ? ` · ${m.detalle}` : ""}</span>
                  <form action={anularAjusteCV}>
                    <input type="hidden" name="volver" value="/caja/vecina" />
                    <input type="hidden" name="id" value={m.id} />
                    <button className="text-xs text-slate-400 hover:text-red-500" aria-label="Borrar">✕</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          {abiertaDesdeAntes && (
            <p className="mt-3 rounded-lg bg-amber-100 p-2 text-[13px] font-semibold text-amber-800">⚠️ Quedó abierta desde un día anterior. Ciérrala con lo que hay ahora.</p>
          )}
          <Link href="/caja/vecina/cierre" className="mt-3 block w-full rounded-xl bg-slate-900 py-3 text-center text-base font-extrabold text-white active:brightness-110">
            🔒 Cerrar Caja Vecina
          </Link>
        </section>
      ) : (
        <>
          {cierre && apertura && (
            <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
              {recienCerrada && <p className="mb-2 rounded-lg bg-green-100 px-3 py-2 text-center font-bold text-green-700">✅ Caja Vecina cerrada. No hay que cerrarla otra vez.</p>}
              <h2 className="text-lg font-extrabold text-slate-900">🔒 Cerrada</h2>
              <p className="text-slate-500"><span className="capitalize">{diaTxt(cierre.fecha)}</span> a las {hora(cierre.fecha)}</p>
              <div className="mt-3 space-y-1">
                <Fila label="Abrió con (efectivo + cupo)" valor={`${CLP(r.efectivoInicial)} + ${CLP(r.cupoInicial)}`} />
                {r.agregado > 0 && <Fila label="➕ Efectivo agregado" valor={CLP(r.agregado)} />}
                {r.sacado > 0 && <Fila label="➖ Efectivo sacado" valor={CLP(r.sacado)} />}
                {r.efectivoContado != null && r.cupoFinal != null && (
                  <Fila label="Cerró con (efectivo + cupo)" valor={`${CLP(r.efectivoContado)} + ${CLP(r.cupoFinal)}`} />
                )}
                {r.totalFinal != null && (
                  <p className={`mt-2 rounded-lg px-3 py-2 text-center font-bold ${r.totalFinal === r.totalEsperado ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                    {difTexto(r.totalFinal, r.totalEsperado)}{r.totalFinal !== r.totalEsperado ? ` (debía dar ${CLP(r.totalEsperado)})` : ""}
                  </p>
                )}
              </div>
              <div className="mt-3"><EnviarWhatsApp texto={mensajeCierreCV(r, diaTxt(cierre.fecha))} /></div>
            </section>
          )}

          {cierre ? (
            // Ya cerrada: abrir de nuevo queda escondido para que no se confunda con cerrar otra vez.
            <details className="mt-4 rounded-2xl border border-slate-200 bg-white p-3">
              <summary className="cursor-pointer text-sm font-bold text-[#1479c4]">🔓 Abrir de nuevo (otro día, o si agregaste efectivo después de cerrar)</summary>
              <div className="mt-3"><AbrirCajaVecinaForm quedo={quedoForm} /></div>
            </details>
          ) : (
            <div className="mt-4"><AbrirCajaVecinaForm quedo={quedoForm} /></div>
          )}
        </>
      )}
    </div>
  );
}

function Fila({ label, valor, fuerte = false }: { label: string; valor: string; fuerte?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className={fuerte ? "font-bold text-slate-700" : "text-slate-600"}>{label}</span>
      <span className={`text-right tabular-nums ${fuerte ? "font-extrabold text-slate-900" : "font-bold text-slate-800"}`}>{valor}</span>
    </div>
  );
}
