import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL } from "@/lib/dominio/permisos";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { leerAjuste } from "@/lib/dominio/pedidosya-datos";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import Pestanas from "../Pestanas";
import { anotarUsoFondo, borrarUsoFondo, guardarMontoFondo } from "./actions";

export const dynamic = "force-dynamic";

const fmtDia = (d: Date) => new Date(d).toLocaleDateString("es-CL", { day: "2-digit", month: "short", year: "numeric" });
const input = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-[#1479c4]";
const boton = "rounded-lg bg-[#1479c4] px-4 py-2.5 text-sm font-extrabold text-white active:brightness-110 disabled:opacity-60";

/** Fondo para vender más: lo que deja cada pedido entregado y en qué se usó. Solo lo ve el dueño. */
export default async function Fondo() {
  if (!ROLES_FULL.includes((await usuarioActual())?.rol ?? "")) redirect("/admin");
  const [ajuste, porOrigen, usos] = await Promise.all([
    leerAjuste(),
    prisma.movimientoFondo.groupBy({ by: ["concepto"], where: { tipo: "aporte" }, _sum: { monto: true }, _count: true, orderBy: { concepto: "asc" } }),
    prisma.movimientoFondo.findMany({ where: { tipo: "uso" }, orderBy: { fecha: "desc" } }),
  ]);
  const juntado = porOrigen.reduce((s, o) => s + (o._sum.monto ?? 0), 0);
  const usado = usos.reduce((s, u) => s + u.monto, 0);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Pestanas activa="fondo" />
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">📣 Fondo para vender más</h1>
        <p className="text-sm text-slate-500">{ajuste.fondoPedido > 0 ? <>Cada pedido entregado aparta {fmtCLP(ajuste.fondoPedido)}</> : "Cada pedido entregado puede apartar un monto fijo"} como referencia, para publicidad o para lo que te haga vender más. No saca plata de la caja y solo lo ves tú.</p>
        {ajuste.fondoPedido === 0 && <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-800">Todavía no aparta nada: escribe abajo cuánto por pedido y toca Guardar.</p>}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Disponible</p>
        <p className={`text-3xl font-extrabold ${juntado - usado < 0 ? "text-rose-600" : "text-[#1479c4]"}`}>{fmtCLP(juntado - usado)}</p>
        <ul className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm text-slate-600">
          {porOrigen.map((o) => (
            <li key={o.concepto} className="flex justify-between"><span>{o.concepto} ({o._count})</span><b className="text-slate-900">{fmtCLP(o._sum.monto ?? 0)}</b></li>
          ))}
          {porOrigen.length === 0 && <li>Todavía no hay pedidos cobrados. Parte con el próximo que se entregue.</li>}
          {usado > 0 && <li className="flex justify-between"><span>Usado</span><b className="text-rose-600">−{fmtCLP(usado)}</b></li>}
        </ul>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-extrabold text-slate-900">Anotar en qué lo usaste</h2>
        <form action={anotarUsoFondo} className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end">
          <label className="flex-1 text-xs font-bold text-slate-600">En qué<input name="concepto" required maxLength={120} placeholder="Publicidad en Instagram" className={input} /></label>
          <label className="text-xs font-bold text-slate-600 sm:w-36">Pesos<input name="monto" required inputMode="numeric" placeholder="5.000" className={input} /></label>
          <BotonEnviar className={boton}>Anotar</BotonEnviar>
        </form>
        {usos.length > 0 && (
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {usos.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0"><span className="block font-semibold text-slate-800">{u.concepto}</span><span className="text-xs text-slate-400">{fmtDia(u.fecha)}</span></span>
                <span className="flex shrink-0 items-center gap-3">
                  <b className="text-slate-900">{fmtCLP(u.monto)}</b>
                  <form action={borrarUsoFondo}><input type="hidden" name="id" value={u.id} /><BotonEnviar className="text-xs font-bold text-rose-500 disabled:opacity-60" enviando="…">Borrar</BotonEnviar></form>
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-slate-500">Es solo la cuenta del fondo. Si pagaste algo, anótalo también en Finanzas.</p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-extrabold text-slate-900">Cuánto aparta cada pedido</h2>
        <form action={guardarMontoFondo} className="mt-2 flex items-end gap-2">
          <label className="flex-1 text-xs font-bold text-slate-600">Pesos por pedido<input name="monto" inputMode="numeric" defaultValue={ajuste.fondoPedido} className={input} /></label>
          <BotonEnviar className={boton}>Guardar</BotonEnviar>
        </form>
        <p className="mt-2 text-xs text-slate-500">Vale para la página y para PedidosYa, desde el próximo pedido. Con 0 no se aparta nada.</p>
      </section>
    </div>
  );
}
