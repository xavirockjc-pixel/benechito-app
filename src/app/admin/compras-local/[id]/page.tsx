import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL } from "@/lib/dominio/permisos";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { MEDIOS_COMPRA, type MedioCompra } from "@/lib/dominio/compras-local";
import { tituloDoc } from "@/lib/dominio/compras-local-datos";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { anular, pagada } from "../actions";

export const dynamic = "force-dynamic";

const N = (n: number) => n.toLocaleString("es-CL");
const tarjeta = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";

export default async function DocumentoCompraPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  if (!ROLES_FULL.includes((await usuarioActual())?.rol ?? "")) redirect("/admin");
  const [{ id }, { error }] = await Promise.all([params, searchParams]);
  const d = await prisma.documentoCompra.findUnique({ where: { id }, include: { lineas: true } });
  if (!d) notFound();
  const vigente = d.estado === "vigente";

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Link href="/admin/compras-local" className="text-sm font-bold text-[#0f5f9c]">← Compras del local</Link>
      <h1 className="text-xl font-extrabold text-slate-900">{tituloDoc(d)}{!vigente && " (anulado)"}</h1>
      {error && <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-200">{error}</p>}
      <section className={`${tarjeta} space-y-1 text-sm text-slate-600`}>
        <p className="flex justify-between"><span>Fecha</span><b className="text-slate-900">{d.fecha.toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric" })}</b></p>
        <p className="flex justify-between"><span>Total</span><b className="text-slate-900">{fmtCLP(d.total)}</b></p>
        <p className="flex justify-between"><span>IVA que se recupera</span><b className="text-slate-900">{d.iva ? fmtCLP(d.iva) : "No aplica"}</b></p>
        <p className="flex justify-between"><span>Pago</span><b className="text-slate-900">{MEDIOS_COMPRA[d.medio as MedioCompra] ?? d.medio}</b></p>
        <p className="flex justify-between"><span>Recibió</span><b className="text-slate-900">{d.recibidoPor ?? "Sin registro"}, {d.createdAt.toLocaleDateString("es-CL", { day: "numeric", month: "short" })}</b></p>
      </section>
      <section className={tarjeta}>
        <ul className="divide-y divide-slate-100 text-sm">
          {d.lineas.map((l) => (
            <li key={l.id} className="flex items-start justify-between gap-3 py-2.5">
              <span className="min-w-0"><b className="block text-slate-900">{l.nombre}</b>
                <span className="text-xs text-slate-500">{l.destino === "nada" ? "No va al stock" : `${N(l.unidades)} a ${fmtCLP(Number(l.costoUnidad))}${l.destino === "fabrica" ? ", insumo de la fábrica" : ""}`}</span>
                {l.texto !== l.nombre && <span className="block text-xs text-slate-400">En el papel: {l.texto}</span>}</span>
              <b className="shrink-0 text-slate-900">{fmtCLP(l.total)}</b>
            </li>
          ))}
        </ul>
      </section>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {d.foto && <img src={d.foto} alt={`Foto de ${tituloDoc(d)}`} className="w-full rounded-2xl ring-1 ring-slate-200" />}
      {vigente && !d.pagadoEn && (
        <form action={pagada}><input type="hidden" name="id" value={d.id} /><BotonEnviar className="w-full rounded-xl bg-[#1479c4] py-3 text-sm font-extrabold text-white disabled:opacity-60">Ya la pagué por transferencia</BotonEnviar></form>
      )}
      {vigente && (
        <details className={tarjeta}>
          <summary className="cursor-pointer text-sm font-bold text-rose-700">Anular este documento</summary>
          <p className="mt-2 text-sm text-slate-600">Resta del stock y de los insumos lo que sumó, y borra su gasto. Si se pagó con una caja que ya se cerró, ese cierre no cambia.</p>
          <form action={anular} className="mt-2 space-y-2">
            <input type="hidden" name="id" value={d.id} />
            <label className="flex items-center gap-2 text-sm font-bold text-slate-800"><input type="checkbox" name="seguro" value="si" required className="h-5 w-5" />Sí, quiero anularlo</label>
            <BotonEnviar className="w-full rounded-xl border-2 border-rose-600 bg-white py-2.5 text-sm font-extrabold text-rose-700 disabled:opacity-60">Anular</BotonEnviar>
          </form>
        </details>
      )}
    </div>
  );
}
