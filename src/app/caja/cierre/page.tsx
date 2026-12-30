import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { turnoCajaVecinaHoy } from "@/lib/dominio/caja-vecina-hoy";
import { resumenCajaLocal } from "@/lib/dominio/caja-local-resumen";
import { movimientoCaja, sesionAbierta } from "../actions";
import CierreCajaForm from "./CierreCajaForm";
import { CUADRE_ACTIVO } from "@/lib/dominio/cuadre-caja";
import { apuntesPendientes, apuntesQueFaltan } from "@/lib/dominio/cuadrar-dia-datos";

export const dynamic = "force-dynamic";

export default async function CierreCajaPage({ searchParams }: { searchParams?: Promise<{ error?: string }> }) {
  const sp = (await searchParams) ?? {};
  const sesion = await sesionAbierta();
  if (!sesion) {
    return (
      <div className="mx-auto max-w-sm text-center">
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">
          No hay una caja abierta. <Link href="/caja" className="font-semibold text-[#1479c4]">Volver</Link>
        </p>
      </div>
    );
  }

  const [ventas, movimientos, turnoCV, apuntados] = await Promise.all([
    prisma.venta.findMany({ where: { sesionCajaId: sesion.id }, include: { pagos: true } }),
    prisma.movimientoCaja.findMany({ where: { sesionCajaId: sesion.id }, orderBy: { fecha: "desc" } }),
    turnoCajaVecinaHoy(),
    apuntesPendientes().then((p) => apuntesQueFaltan(sesion.id, p.de.get(sesion.id) ?? [])).then((xs) => xs.length).catch(() => 0),
  ]);
  const porConfirmar = await prisma.cambioPago.count({ where: { ventaId: { in: ventas.map((v) => v.id) } } }).catch(() => 0);

  // Caja Vecina: su turno actual (desde la última apertura), para mostrarla junto al cierre.
  const cvAbierta = Boolean(turnoCV.apertura);
  const cv = turnoCV.resumen;

  const r = resumenCajaLocal(sesion, ventas, movimientos);
  const { efectivoVentas, debito: debitoVentas, transferencia: transferVentas, fondo, ingresos, egresos, esperado, totalVentas } = r;
  const otrosVentas = r.otros.reduce((s, [, v]) => s + v, 0);

  return (
    <div className="mx-auto max-w-md">
      <Link href="/caja" className="text-sm font-semibold text-[#1479c4]">← Volver a vender</Link>
      <h1 className="mt-1 text-xl font-extrabold text-slate-900">Cerrar caja</h1>

      {/* Totales del día: lo que se fue sumando solo durante la jornada. */}
      <section className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-end justify-between">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Vendido hoy · {ventas.length} {ventas.length === 1 ? "venta" : "ventas"}</p>
          <p className="text-2xl font-extrabold text-[#1479c4]">{fmtCLP(totalVentas)}</p>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <MedioStat emoji="💵" label="Efectivo" valor={fmtCLP(efectivoVentas)} color="text-emerald-700" bg="bg-emerald-50" />
          <MedioStat emoji="📲" label="Transferencia" valor={fmtCLP(transferVentas)} color="text-sky-700" bg="bg-sky-50" />
          <MedioStat emoji="💳" label="Débito" valor={fmtCLP(debitoVentas)} color="text-violet-700" bg="bg-violet-50" />
        </div>
        {otrosVentas > 0 && <p className="mt-2 text-center text-xs text-slate-500">+ otros medios: <b className="text-slate-700">{fmtCLP(otrosVentas)}</b></p>}
      </section>

      {(apuntados > 0 || porConfirmar > 0) && (
        <Link href={apuntados > 0 ? "/caja/cuadrar?v=pasar" : "/caja/cuadrar"} className="l-av mt-3 flex items-center justify-between gap-2 font-bold">
          <span>{[apuntados > 0 ? `Falta agregar a las ventas ${apuntados === 1 ? "1 cosa apuntada" : `${apuntados} cosas apuntadas`}` : "", porConfirmar > 0 ? `${porConfirmar === 1 ? "1 pago espera" : `${porConfirmar} pagos esperan`} la clave del dueño` : ""].filter(Boolean).join(". ")}</span><span>→</span>
        </Link>
      )}
      <Link href="/caja/cuadrar" className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#1479c4]/30 bg-[#1479c4]/5 px-4 py-3 text-sm font-bold text-[#1479c4]">
        <span>¿No calza? Cuadra el día antes de cerrar</span><span>→</span>
      </Link>

      <Link href="/caja/stock?contar=hoy" className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#1479c4]/30 bg-[#1479c4]/5 px-4 py-3 text-sm font-bold text-[#1479c4]">
        <span>🧾 Cerrar también la mercadería (contar stock)</span>
        <span>→</span>
      </Link>

      {/* Cómo se arma el efectivo esperado (solo lo que afecta el cajón). */}
      <section className="mt-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-sm">
        <h2 className="mb-2 font-bold text-slate-900">💵 Efectivo que debería haber</h2>
        <Row label="Fondo inicial" valor={fmtCLP(fondo)} />
        <Row label="+ Ventas en efectivo" valor={fmtCLP(efectivoVentas)} />
        {ingresos > 0 && <Row label="+ Entradas de dinero" valor={fmtCLP(ingresos)} />}
        {egresos > 0 && <Row label="− Salidas / retiros" valor={`- ${fmtCLP(egresos)}`} />}
        <div className="mt-1 flex items-center justify-between border-t border-slate-100 pt-2">
          <span className="font-bold text-slate-700">= Efectivo esperado</span>
          <span className="text-base font-extrabold text-[#1479c4]">{fmtCLP(esperado)}</span>
        </div>
        <p className="mt-2 text-[11px] text-slate-400">Transferencia y débito no van en el cajón: ya quedaron sumados arriba.</p>
      </section>

      {/* Caja Vecina del día (va en el mismo mensaje de cierre) */}
      {cvAbierta && (
        <section className="mt-3 rounded-xl border border-sky-200 bg-sky-50/60 p-4 text-sm">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold text-sky-800">🏧 Caja Vecina</h2>
            {turnoCV.cerrada ? (
              <span className="text-xs font-bold text-slate-500">🔒 Ya cerrada</span>
            ) : (
              <Link href="/caja/vecina/cierre" className="text-xs font-bold text-sky-700">Cerrar caja vecina →</Link>
            )}
          </div>
          <Row label="Abrió con efectivo" valor={fmtCLP(cv.efectivoInicial)} />
          <Row label="Abrió con cupo" valor={fmtCLP(cv.cupoInicial)} />
          <Row label="Efectivo + cupo debe dar" valor={fmtCLP(cv.totalEsperado)} />
          {cv.totalFinal != null && <Row label="Cerró con (efectivo + cupo)" valor={fmtCLP(cv.totalFinal)} />}
        </section>
      )}

      {/* Retiro rápido de efectivo */}
      <details className="mt-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm text-sm">
        <summary className="cursor-pointer font-semibold text-slate-700">💸 Registrar un retiro de la caja</summary>
        <form action={movimientoCaja} className="mt-2 grid grid-cols-[1fr_auto_auto] items-end gap-2">
          <input type="hidden" name="tipo" value="egreso" />
          <label className="text-xs font-bold text-slate-600">Concepto
            <input name="concepto" required placeholder="Ej: pago flete" className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm" />
          </label>
          <label className="text-xs font-bold text-slate-600">Monto
            <input type="number" name="monto" min="1" step="1" inputMode="numeric" className="mt-1 w-24 rounded-lg border border-slate-300 px-2 py-2 text-sm" />
          </label>
          <button className="rounded-lg bg-slate-700 px-3 py-2 text-sm font-bold text-white">Registrar</button>
        </form>
      </details>

      {/* Arqueo */}
      <section className="mt-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 font-bold text-slate-900">Arqueo</h2>
        {sp.error === "sin_contar" && (
          <p className="mb-2 rounded-lg bg-red-100 px-3 py-2 text-center text-sm font-bold text-red-700">No se cerró: falta contar el efectivo. Si sacaste la plata antes, escríbela en &quot;Dinero apartado&quot;.</p>
        )}
        {sp.error === "contado" && (
          <p className="mb-2 rounded-lg bg-red-100 px-3 py-2 text-center text-sm font-bold text-red-700">Falta contar el efectivo para cerrar.</p>
        )}
        <CierreCajaForm esperado={esperado} sesionId={sesion.id} debito={debitoVentas} cuadre={CUADRE_ACTIVO} />
        <p className="mt-2 text-center text-[11px] text-slate-400">Al cerrar verás el resumen listo para enviar por WhatsApp.</p>
      </section>
    </div>
  );
}

function Row({ label, valor }: { label: string; valor: string }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-slate-600">{label}</span>
      <span className="font-semibold text-slate-900">{valor}</span>
    </div>
  );
}

function MedioStat({ emoji, label, valor, color, bg }: { emoji: string; label: string; valor: string; color: string; bg: string }) {
  return (
    <div className={`rounded-xl ${bg} px-2 py-2 text-center`}>
      <p className="text-[11px] font-bold text-slate-500">{emoji} {label}</p>
      <p className={`mt-0.5 text-sm font-extrabold ${color}`}>{valor}</p>
    </div>
  );
}
