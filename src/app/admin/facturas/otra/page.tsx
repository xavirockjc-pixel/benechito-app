import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { MOSTRADOR } from "@/lib/dominio/facturas";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import DatosFactura from "@/app/_shared/facturas/DatosFactura";
import { pedirDeVenta } from "../actions";

export const dynamic = "force-dynamic";
const cuando = (d: Date) => d.toLocaleString("es-CL", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });

/** La factura de una venta que ya se había hecho: se busca por el monto o el cliente. */
export default async function OtraVenta({ searchParams }: { searchParams: Promise<{ q?: string; venta?: string; error?: string }> }) {
  const sp = await searchParams, q = (sp.q ?? "").trim().slice(0, 60), monto = Number(q.replace(/[$.\s]/g, ""));
  const desde = new Date(); desde.setDate(desde.getDate() - 62);
  const select = { id: true, total: true, fecha: true, negocioId: true, negocio: { select: { nombreNegocio: true } } } as const;
  const elegida = sp.venta ? await prisma.venta.findUnique({ where: { id: sp.venta }, select }) : null;
  const ventas = elegida ? [] : await prisma.venta.findMany({
    where: { fecha: { gte: desde }, documentos: { none: { tipo: "factura" } }, ...(q ? (Number.isFinite(monto) && monto > 0 ? { total: monto } : { negocio: { nombreNegocio: { contains: q, mode: "insensitive" as const } }, total: { gt: 0 } }) : { total: { gt: 0 } }) },
    orderBy: { fecha: "desc" }, take: 25, select,
  });
  const deMostrador = elegida?.negocio.nombreNegocio === MOSTRADOR;
  return (
    <div className="space-y-5">
      <Link href="/admin/facturas" className="font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Facturas</Link>
      <h1>Factura de otra venta</h1>
      {elegida ? (
        <form action={pedirDeVenta} className="space-y-4">
          <input type="hidden" name="ventaId" value={elegida.id} />
          <p className="l-carta flex items-baseline justify-between gap-3"><span>{deMostrador ? "Mostrador" : elegida.negocio.nombreNegocio}, {cuando(elegida.fecha)}</span><b className="l-num text-2xl">{fmtCLP(Number(elegida.total))}</b></p>
          {sp.error && <p role="alert" className="font-bold text-red-700">Falta el RUT, o a dónde mandarla.</p>}
          <DatosFactura clienteId={deMostrador ? "" : elegida.negocioId} fijo={!deMostrador} />
          <BotonEnviar className="l-b">Dejarla por hacer</BotonEnviar>
          <Link href="/admin/facturas/otra" className="block py-1 text-center font-bold text-slate-500 underline">Elegir otra venta</Link>
        </form>
      ) : (
        <>
          <form className="flex gap-2"><input name="q" defaultValue={q} aria-label="Buscar la venta" placeholder="Monto o cliente" className="l-in min-w-0 flex-1" /><button className="l-op shrink-0">Buscar</button></form>
          {ventas.length === 0 ? <p className="text-slate-500">No hay ventas así en los últimos dos meses.</p> : (
            <ul className="l-carta divide-y divide-slate-200 !py-1">
              {ventas.map((v) => <li key={v.id}><Link href={`?venta=${v.id}`} className="flex items-baseline justify-between gap-3 py-3"><span className="min-w-0"><b className="block truncate">{v.negocio.nombreNegocio === MOSTRADOR ? "Mostrador" : v.negocio.nombreNegocio}</b><span className="text-sm text-slate-500">{cuando(v.fecha)}</span></span><b className="l-num shrink-0 text-lg">{fmtCLP(Number(v.total))}</b></Link></li>)}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
