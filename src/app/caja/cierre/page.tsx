import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { medioPagoLabel } from "@/lib/dominio/ventas";
import { signoCV } from "@/lib/dominio/caja-vecina";
import { pagoDelTurno, turnoCajaVecina } from "@/lib/dominio/caja-turno";
import { movimientoCaja, sesionAbierta } from "../actions";
import CierreCajaForm from "./CierreCajaForm";
import EnviarWhatsApp from "@/components/EnviarWhatsApp";

export const dynamic = "force-dynamic";

export default async function CierreCajaPage() {
  const sesion = await sesionAbierta();
  if (!sesion) {
    return (
      <div className="mx-auto max-w-sm text-center">
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">
          No hay una caja abierta. <Link href="/caja" className="font-semibold text-[#0f7a44]">Volver</Link>
        </p>
      </div>
    );
  }

  const hoy0 = new Date(); hoy0.setHours(0, 0, 0, 0);
  const [ventas, movimientos, movsCVDia] = await Promise.all([
    prisma.venta.findMany({ where: { sesionCajaId: sesion.id }, include: { pagos: true } }),
    prisma.movimientoCaja.findMany({ where: { sesionCajaId: sesion.id }, orderBy: { fecha: "desc" } }),
    prisma.movimientoCajaVecina.findMany({ where: { fecha: { gte: hoy0 } }, orderBy: { fecha: "desc" } }),
  ]);

  // Caja Vecina: solo su turno actual (desde la última apertura), para el cierre combinado.
  const turnoCV = turnoCajaVecina(movsCVDia);
  const movsCV = turnoCV.movs;
  const cvAbierta = Boolean(turnoCV.apertura);
  const cvEfectivo = movsCV.reduce((s, m) => s + signoCV(m.tipo) * Number(m.monto), 0);
  const cvGiros = movsCV.filter((m) => m.tipo === "giro").reduce((s, m) => s + Number(m.monto), 0);
  const cvDepositar = movsCV.filter((m) => m.tipo === "deposito" || m.tipo === "pago").reduce((s, m) => s + Number(m.monto), 0);
  const cvComision = movsCV.filter((m) => m.tipo === "comision").reduce((s, m) => s + Number(m.monto), 0);

  // Dinero por medio
  const porMedio: Record<string, number> = {};
  for (const v of ventas) for (const p of v.pagos) {
    if (!pagoDelTurno(p, sesion)) continue; // fiados pagados otro día no son de este cajón
    porMedio[p.medio] = (porMedio[p.medio] ?? 0) + Number(p.monto);
  }
  const efectivoVentas = porMedio["efectivo"] ?? 0;
  const transferVentas = porMedio["transferencia"] ?? 0;
  const debitoVentas = porMedio["debito"] ?? 0;
  const otrosVentas = Object.entries(porMedio).reduce((s, [m, n]) => (m === "efectivo" || m === "transferencia" || m === "debito" ? s : s + n), 0);
  const fondo = Number(sesion.fondoInicial);
  const ingresos = movimientos.filter((m) => m.tipo === "ingreso").reduce((s, m) => s + Number(m.monto), 0);
  const egresos = movimientos.filter((m) => m.tipo === "egreso").reduce((s, m) => s + Number(m.monto), 0);
  const esperado = fondo + efectivoVentas + ingresos - egresos;
  const otrosMedios = Object.entries(porMedio).filter(([m]) => m !== "efectivo");
  const totalVentas = ventas.reduce((s, v) => s + Number(v.total), 0);

  const hoyTxt = new Date().toLocaleDateString("es-CL", { weekday: "long", day: "2-digit", month: "long" });
  const resumenCierre =
    `🧾 Cierre de caja — ${hoyTxt}\n\n` +
    `Ventas del día: ${fmtCLP(totalVentas)} (${ventas.length})\n` +
    `Fondo inicial: ${fmtCLP(fondo)}\n` +
    `Ventas efectivo: ${fmtCLP(efectivoVentas)}\n` +
    otrosMedios.map(([m, v]) => `Ventas ${medioPagoLabel[m] ?? m}: ${fmtCLP(v)}`).join("\n") + (otrosMedios.length ? "\n" : "") +
    (ingresos > 0 ? `Ingresos: ${fmtCLP(ingresos)}\n` : "") +
    (egresos > 0 ? `Egresos: ${fmtCLP(egresos)}\n` : "") +
    `\n💵 Efectivo esperado en caja: ${fmtCLP(esperado)}` +
    (cvAbierta
      ? `\n\n🏧 *Caja Vecina*\n` +
        `Efectivo disponible: ${fmtCLP(cvEfectivo)}\n` +
        `Giros (salió): ${fmtCLP(cvGiros)}\n` +
        `Para depositar (entró): ${fmtCLP(cvDepositar)}\n` +
        `Comisión: ${fmtCLP(cvComision)}`
      : "");

  return (
    <div className="mx-auto max-w-md">
      <Link href="/caja" className="text-sm font-semibold text-[#0f7a44]">← Volver a vender</Link>
      <h1 className="mt-1 text-xl font-extrabold text-slate-900">Cerrar caja</h1>

      {/* Totales del día: lo que se fue sumando solo durante la jornada. */}
      <section className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-end justify-between">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Vendido hoy · {ventas.length} {ventas.length === 1 ? "venta" : "ventas"}</p>
          <p className="text-2xl font-extrabold text-[#0f7a44]">{fmtCLP(totalVentas)}</p>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <MedioStat emoji="💵" label="Efectivo" valor={fmtCLP(efectivoVentas)} color="text-emerald-700" bg="bg-emerald-50" />
          <MedioStat emoji="📲" label="Transferencia" valor={fmtCLP(transferVentas)} color="text-sky-700" bg="bg-sky-50" />
          <MedioStat emoji="💳" label="Débito" valor={fmtCLP(debitoVentas)} color="text-violet-700" bg="bg-violet-50" />
        </div>
        {otrosVentas > 0 && <p className="mt-2 text-center text-xs text-slate-500">+ otros medios: <b className="text-slate-700">{fmtCLP(otrosVentas)}</b></p>}
      </section>

      <Link href="/caja/cierre-stock" className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#0f7a44]/30 bg-[#0f7a44]/5 px-4 py-3 text-sm font-bold text-[#0f7a44]">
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
          <span className="text-base font-extrabold text-[#0f7a44]">{fmtCLP(esperado)}</span>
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
          <Row label="Efectivo disponible" valor={fmtCLP(cvEfectivo)} />
          <Row label="Giros (salió)" valor={fmtCLP(cvGiros)} />
          <Row label="Para depositar (entró)" valor={fmtCLP(cvDepositar)} />
          <Row label="Comisión" valor={fmtCLP(cvComision)} />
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
        <CierreCajaForm esperado={esperado} sesionId={sesion.id} />
      </section>

      {/* Enviar cierre por WhatsApp (queda registrado al cerrar) */}
      <section className="mt-4">
        <EnviarWhatsApp texto={resumenCierre} />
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
