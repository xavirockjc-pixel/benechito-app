import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { resumenCajaLocal, mensajeCierreLocal } from "@/lib/dominio/caja-local-resumen";
import { mensajeCierreCV } from "@/lib/dominio/caja-vecina";
import { turnoCajaVecinaHoy } from "@/lib/dominio/caja-vecina-hoy";
import EnviarWhatsApp from "@/components/EnviarWhatsApp";

export const dynamic = "force-dynamic";

/**
 * Después de cerrar la caja del local: resumen de lo que se guardó (ventas, efectivo
 * contado, débito, lo que se sacó y lo que quedó) y el mensaje listo para WhatsApp.
 * Se arma con los datos YA guardados, así el mensaje es exactamente el cierre.
 */
export default async function CierreListoPage({ searchParams }: { searchParams?: Promise<{ id?: string }> }) {
  const sp = (await searchParams) ?? {};
  const sesion = sp.id ? await prisma.sesionCaja.findUnique({ where: { id: sp.id } }) : null;

  if (!sesion || sesion.estado !== "cerrada") {
    return (
      <div className="mx-auto max-w-sm text-center">
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">
          {sesion ? "Esta caja todavía está abierta." : "No encontré ese cierre."}{" "}
          <Link href="/caja" className="font-semibold text-[#0f7a44]">Volver a la caja</Link>
        </p>
      </div>
    );
  }

  const [ventas, movimientos, turnoCV] = await Promise.all([
    prisma.venta.findMany({ where: { sesionCajaId: sesion.id }, include: { pagos: true } }),
    prisma.movimientoCaja.findMany({ where: { sesionCajaId: sesion.id } }),
    turnoCajaVecinaHoy(),
  ]);
  const r = resumenCajaLocal(sesion, ventas, movimientos);
  const fecha = sesion.fechaCierre ?? new Date();
  const fechaTxt = new Date(fecha).toLocaleDateString("es-CL", { weekday: "long", day: "2-digit", month: "long" });
  const horaTxt = new Date(fecha).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });

  // Caja Vecina: si su turno ya se cerró, va en el mismo mensaje; si sigue abierta, se avisa.
  const cvCerrada = Boolean(turnoCV.cerrada && turnoCV.cierre && new Date(turnoCV.cierre.fecha).toDateString() === new Date(fecha).toDateString());
  const texto = mensajeCierreLocal(r, fechaTxt) + (cvCerrada ? "\n\n" + mensajeCierreCV(turnoCV.resumen, fechaTxt) : "");
  const dif = r.contado == null ? null : r.contado + r.apartado - r.esperado;

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-xl font-extrabold text-slate-900">✅ Caja cerrada</h1>
      <p className="text-sm text-slate-500 capitalize">{fechaTxt} · {horaTxt}</p>

      <section className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
        <Row label={`Ventas (${r.nVentas})`} valor={fmtCLP(r.totalVentas)} fuerte />
        <Row label="💵 Efectivo esperado" valor={fmtCLP(r.esperado)} />
        {r.contado != null && <Row label="💵 Efectivo contado" valor={fmtCLP(r.contado + r.apartado)} />}
        {dif != null && (
          <p className={`my-1 rounded-lg px-3 py-1.5 text-center font-bold ${dif === 0 ? "bg-green-100 text-green-700" : dif > 0 ? "bg-blue-100 text-blue-700" : "bg-red-100 text-red-700"}`}>
            {dif === 0 ? "Cuadra exacto ✓" : dif > 0 ? `Sobran ${fmtCLP(dif)}` : `Faltan ${fmtCLP(-dif)}`}
          </p>
        )}
        <Row label="💳 Débito (comparar con la máquina)" valor={fmtCLP(r.debito)} />
        <Row label="📲 Transferencia" valor={fmtCLP(r.transferencia)} />
        {r.sacado != null && <Row label="💰 Se sacó" valor={fmtCLP(r.sacado)} />}
        {r.queda != null && <Row label="🔐 Queda en caja para mañana" valor={fmtCLP(r.queda)} fuerte />}
      </section>

      {turnoCV.abiertaAhora && (
        <Link href="/caja/vecina/cierre" className="mt-3 flex items-center justify-between rounded-xl border border-sky-300 bg-sky-50 px-4 py-3 text-sm font-bold text-sky-800">
          <span>🏧 Falta cerrar la Caja Vecina</span><span>Cerrar →</span>
        </Link>
      )}

      <section className="mt-4">
        <EnviarWhatsApp texto={texto} />
      </section>

      <Link href="/caja" className="mt-4 block rounded-xl bg-slate-900 py-3 text-center text-base font-extrabold text-white">Listo, volver a la caja</Link>
    </div>
  );
}

function Row({ label, valor, fuerte }: { label: string; valor: string; fuerte?: boolean }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-slate-600">{label}</span>
      <span className={fuerte ? "text-base font-extrabold text-[#0f7a44]" : "font-semibold text-slate-900"}>{valor}</span>
    </div>
  );
}
