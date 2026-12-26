import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { hayLector } from "@/lib/lector-boletas";
import { enCamino, opcionesCompra, tituloDoc } from "@/lib/dominio/compras-local-datos";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import Cantidad from "./Cantidad";
import Documento from "./Documento";
import { pagarConCaja, recibirFabrica } from "./actions";

export const dynamic = "force-dynamic";

const dia = (d: Date) => new Date(d).toLocaleDateString("es-CL", { day: "numeric", month: "short" });
const tarjeta = "l-carta";
const inp = "l-in mt-1";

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
      <h1>Llegó mercadería</h1>
      {ok && <p role="status" className="rounded-2xl bg-[#dff4e6] px-4 py-3 font-bold text-[#125c30]">{ok === "pago" ? "Pago anotado. Salió de la caja." : "Recibido. Ya está en el stock del local."}</p>}
      {error && <p role="alert" className="rounded-2xl bg-[#ffe2bd] px-4 py-3 font-bold text-[#5a3000]">{error}</p>}

      <Documento productos={op.productos} insumos={op.insumos} proveedores={op.proveedores} hayLector={hayLector()} />

      <section className={tarjeta}>
        <h2 className="text-xl">Desde la fábrica</h2>
        {envios.length === 0 ? (
          <p className="mt-1 text-slate-500">No viene nada en camino.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100">
            {envios.map((e) => (
              <li key={e.id} className="py-3">
                <p className="font-bold leading-tight"><span className="l-tag mr-2 whitespace-nowrap">Viene en camino</span>{e.cantidad.toLocaleString("es-CL")} {e.nombre}</p>
                <form action={recibirFabrica} className="mt-2 space-y-2">
                  <input type="hidden" name="id" value={e.id} />
                  {e.clase === "sabor" && (
                    <label className="block font-bold">Suma al producto
                      <select name="productoId" required defaultValue={e.productoId} className={inp}>
                        <option value="">Elegir…</option>
                        {op.productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                      </select>
                    </label>
                  )}
                  <Cantidad inicial={e.cantidad} />
                  <BotonEnviar className="l-b">Recibir</BotonEnviar>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      {porPagar.length > 0 && (
        <section className={tarjeta}>
          <h2 className="text-xl">Por pagar</h2>
          <ul className="mt-1 divide-y divide-slate-100">
            {porPagar.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0"><b className="block truncate">{tituloDoc(d)}</b><span className="text-slate-500">{dia(d.fecha)}, {fmtCLP(d.total)}</span></span>
                <form action={pagarConCaja}><input type="hidden" name="id" value={d.id} /><BotonEnviar className="l-g whitespace-nowrap">Pagar con la caja</BotonEnviar></form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {deHoy.length > 0 && (
        <section className={tarjeta}>
          <h2 className="text-xl">Hoy se anotó</h2>
          <ul className="mt-1">{deHoy.map((d) => <li key={d.id} className="flex justify-between gap-3 py-1"><span className="truncate text-slate-700">{tituloDoc(d)}</span><b className="shrink-0 text-slate-900">{fmtCLP(d.total)}</b></li>)}</ul>
        </section>
      )}

      <Link href="/caja/distribucion" className="block py-2 text-center font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Sumar sin boleta, por voz o a mano</Link>
    </div>
  );
}
