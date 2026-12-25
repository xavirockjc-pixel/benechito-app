import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { hayLector } from "@/lib/lector-boletas";
import { enCamino, opcionesCompra, tituloDoc } from "@/lib/dominio/compras-local-datos";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import Documento from "./Documento";
import { pagarConCaja, recibirFabrica } from "./actions";

export const dynamic = "force-dynamic";

const dia = (d: Date) => new Date(d).toLocaleDateString("es-CL", { day: "numeric", month: "short" });
const tarjeta = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";
const inp = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-800 outline-none focus:border-[#1479c4]";

/** Llegó mercadería: con documento de un proveedor, o desde la fábrica. */
export default async function LlegoPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const [op, envios, porPagar, deHoy] = await Promise.all([
    opcionesCompra(), enCamino(),
    prisma.documentoCompra.findMany({ where: { estado: "vigente", pagadoEn: null }, orderBy: { fecha: "asc" }, take: 30, select: { id: true, tipo: true, numero: true, proveedor: true, total: true, fecha: true } }),
    prisma.documentoCompra.findMany({ where: { estado: "vigente", createdAt: { gte: hoy } }, orderBy: { createdAt: "desc" }, select: { id: true, tipo: true, numero: true, proveedor: true, total: true } }),
  ]);

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-extrabold text-slate-900">📦 Llegó mercadería</h1>
        <Link href="/caja/stock" className="text-sm font-bold text-[#0f5f9c]">Ver el stock →</Link>
      </div>
      {ok && <p role="status" className="rounded-xl bg-green-100 px-4 py-3 text-sm font-bold text-green-800">{ok === "pago" ? "Pago anotado. Salió de la caja." : "Recibido. Ya está en el stock del local."}</p>}
      {error && <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-200">{error}</p>}

      <Documento productos={op.productos} insumos={op.insumos} proveedores={op.proveedores} hayLector={hayLector()} />

      <section className={tarjeta}>
        <h2 className="text-base font-extrabold text-slate-900">Desde la fábrica</h2>
        {envios.length === 0 ? (
          <p className="mt-1 text-sm text-slate-500">No viene nada en camino. Aparece aquí cuando bodega anota una salida al local.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100">
            {envios.map((e) => (
              <li key={e.id} className="py-3">
                <p className="text-sm font-extrabold text-slate-900">{e.nombre}</p>
                <p className="text-xs text-slate-500">La fábrica mandó {e.cantidad.toLocaleString("es-CL")} el {dia(e.fecha)}. Cuenta antes de confirmar.</p>
                <form action={recibirFabrica} className="mt-2 space-y-2">
                  <input type="hidden" name="id" value={e.id} />
                  {e.clase === "sabor" && (
                    <label className="block text-xs font-bold text-slate-600">Suma al producto
                      <select name="productoId" required defaultValue={e.productoId} className={inp}>
                        <option value="">Elegir…</option>
                        {op.productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                      </select>
                    </label>
                  )}
                  <div className="flex items-end gap-2">
                    <label className="w-32 text-xs font-bold text-slate-600">Llegaron<input name="cantidad" required inputMode="numeric" defaultValue={e.cantidad} className={`${inp} font-bold`} /></label>
                    <BotonEnviar className="flex-1 rounded-xl bg-[#1479c4] py-3 text-sm font-extrabold text-white active:brightness-110 disabled:opacity-60">Recibir</BotonEnviar>
                  </div>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      {porPagar.length > 0 && (
        <section className={tarjeta}>
          <h2 className="text-base font-extrabold text-slate-900">Por pagar a proveedores</h2>
          <ul className="mt-1 divide-y divide-slate-100">
            {porPagar.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0"><b className="block truncate text-slate-900">{tituloDoc(d)}</b><span className="text-xs text-slate-500">{dia(d.fecha)}, {fmtCLP(d.total)}</span></span>
                <form action={pagarConCaja}><input type="hidden" name="id" value={d.id} /><BotonEnviar className="rounded-lg border-2 border-[#1479c4] px-3 py-2 text-xs font-extrabold text-[#0f5f9c] disabled:opacity-60">Pagar con la caja</BotonEnviar></form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {deHoy.length > 0 && (
        <section className={tarjeta}>
          <h2 className="text-sm font-extrabold text-slate-900">Documentos de hoy</h2>
          <ul className="mt-1 text-sm">{deHoy.map((d) => <li key={d.id} className="flex justify-between gap-3 py-1"><span className="truncate text-slate-700">{tituloDoc(d)}</span><b className="shrink-0 text-slate-900">{fmtCLP(d.total)}</b></li>)}</ul>
        </section>
      )}

      <Link href="/caja/distribucion" className="block rounded-xl border border-slate-300 bg-white py-2.5 text-center text-sm font-bold text-slate-700 active:bg-slate-50">🎤 Sumar sin documento, por voz o a mano</Link>
    </div>
  );
}
