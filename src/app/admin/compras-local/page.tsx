import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL } from "@/lib/dominio/permisos";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { hayLector } from "@/lib/lector-boletas";
import { stockDelLocal, tituloDoc } from "@/lib/dominio/compras-local-datos";

export const dynamic = "force-dynamic";

const N = (n: number) => n.toLocaleString("es-CL");
const dia = (d: Date) => new Date(d).toLocaleDateString("es-CL", { day: "numeric", month: "short" });
const tarjeta = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";

/** Compras y stock del local, para el dueño: qué se compró, a quién, cuánto costó y qué queda. */
export default async function ComprasLocal({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  if (!ROLES_FULL.includes((await usuarioActual())?.rol ?? "")) redirect("/admin");
  const sp = await searchParams;
  const ahora = new Date();
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mes ?? "") ? sp.mes! : `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, "0")}`;
  const [a, m] = mes.split("-").map(Number);
  const desde = new Date(a, m - 1, 1), hasta = new Date(a, m, 1);
  const otro = (d: number) => { const x = new Date(a, m - 1 + d, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`; };

  const [docs, envios, stock] = await Promise.all([
    prisma.documentoCompra.findMany({ where: { fecha: { gte: desde, lt: hasta } }, orderBy: { fecha: "desc" }, omit: { foto: true }, include: { lineas: { select: { destino: true, total: true } } } }),
    prisma.salidaBodega.findMany({ where: { paraLocal: true, OR: [{ recibidoEn: null }, { fecha: { gte: desde, lt: hasta } }] }, orderBy: { fecha: "desc" }, take: 60 }),
    stockDelLocal(),
  ]);
  const vigentes = docs.filter((d) => d.estado === "vigente");
  const suma = (f: (d: (typeof docs)[number]) => number) => vigentes.reduce((s, d) => s + f(d), 0);
  const total = suma((d) => d.total);
  const fabrica = suma((d) => d.lineas.filter((l) => l.destino === "fabrica").reduce((s, l) => s + l.total, 0));
  const debe = suma((d) => (d.pagadoEn ? 0 : d.total));
  const porProveedor = new Map<string, number>();
  for (const d of vigentes) porProveedor.set(d.proveedor, (porProveedor.get(d.proveedor) ?? 0) + d.total);
  const contados = stock.filter((f) => f.contado && f.cantidad !== 0);
  const valor = contados.reduce((s, f) => s + (f.costo ?? 0) * Math.max(0, f.cantidad), 0);
  const sinCosto = contados.filter((f) => f.costo == null).length;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">🏪 Compras y stock del local</h1>
        <p className="text-sm text-slate-500">Lo que el local le compró a otros proveedores y lo que le queda. Los costos llevan IVA.</p>
      </div>
      {!hayLector() && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200"><b>La foto todavía no se lee sola.</b> Se guarda, y los productos se escriben. Para activarla falta agregar GEMINI_API_KEY en EasyPanel.</p>}
      <div className="flex items-center justify-between">
        <Link href={`?mes=${otro(-1)}`} className="px-2 py-2 text-sm font-bold text-[#0f5f9c]">← Anterior</Link>
        <b className="inline-block text-slate-900 first-letter:uppercase">{desde.toLocaleDateString("es-CL", { month: "long", year: "numeric" })}</b>
        <Link href={`?mes=${otro(1)}`} className="px-2 py-2 text-sm font-bold text-[#0f5f9c]">Siguiente →</Link>
      </div>

      <section className={tarjeta}>
        <p className="text-xs font-bold text-slate-500">Compras del mes</p>
        <p className="text-3xl font-extrabold text-[#1479c4]">{fmtCLP(total)}</p>
        <ul className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm text-slate-600">
          <li className="flex justify-between"><span>Para vender en el local</span><b className="text-slate-900">{fmtCLP(total - fabrica)}</b></li>
          <li className="flex justify-between"><span>Insumos de la fábrica</span><b className="text-slate-900">{fmtCLP(fabrica)}</b></li>
          <li className="flex justify-between"><span>IVA de facturas</span><b className="text-slate-900">{fmtCLP(suma((d) => d.iva))}</b></li>
          {debe > 0 && <li className="flex justify-between"><span>Por pagar</span><b className="text-rose-600">{fmtCLP(debe)}</b></li>}
        </ul>
        {porProveedor.size > 1 && (
          <ul className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm text-slate-600">
            {[...porProveedor].sort((x, y) => y[1] - x[1]).map(([p, t]) => <li key={p} className="flex justify-between gap-3"><span className="truncate">{p}</span><b className="text-slate-900">{fmtCLP(t)}</b></li>)}
          </ul>
        )}
      </section>

      <section className={tarjeta}>
        <h2 className="text-sm font-extrabold text-slate-900">Documentos</h2>
        {docs.length === 0 ? <p className="mt-1 text-sm text-slate-500">Este mes no hay compras con documento.</p> : (
          <ul className="mt-1 divide-y divide-slate-100 text-sm">
            {docs.map((d) => (
              <li key={d.id}>
                <Link href={`/admin/compras-local/${d.id}`} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0"><b className={`block truncate ${d.estado === "anulado" ? "text-slate-400 line-through" : "text-slate-900"}`}>{tituloDoc(d)}</b><span className="text-xs text-slate-500">{dia(d.fecha)}{d.recibidoPor ? `, recibió ${d.recibidoPor}` : ""}{d.estado === "anulado" ? ", anulado" : d.pagadoEn ? "" : ", por pagar"}</span></span>
                  <b className="shrink-0 text-slate-900">{fmtCLP(d.total)}</b>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {envios.length > 0 && (
        <section className={tarjeta}>
          <h2 className="text-sm font-extrabold text-slate-900">Desde la fábrica</h2>
          <ul className="mt-1 divide-y divide-slate-100 text-sm">
            {envios.map((e) => {
              const dif = e.cantidadRecibida == null ? 0 : e.cantidadRecibida - e.cantidad;
              return (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0"><b className="block text-slate-900">{e.nombre}</b><span className="text-xs text-slate-500">{dia(e.fecha)}, mandó {N(e.cantidad)}</span></span>
                  <span className={`shrink-0 text-right text-xs font-bold ${e.recibidoEn == null ? "text-slate-500" : dif ? "text-amber-800" : "text-green-700"}`}>
                    {e.recibidoEn == null ? "En camino" : <>Llegaron {N(e.cantidadRecibida ?? 0)}{dif ? <span className="block">{dif < 0 ? `Faltaron ${N(-dif)}` : `Sobraron ${N(dif)}`}</span> : null}</>}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className={tarjeta}>
        <h2 className="text-sm font-extrabold text-slate-900">Lo que queda en el local</h2>
        {contados.length === 0 ? <p className="mt-1 text-sm text-slate-500">Falta el primer conteo. Se hace en la app del local, en Stock.</p> : (
          <>
            <ul className="mt-1 divide-y divide-slate-100 text-sm">
              {contados.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0"><span className="block text-slate-800">{f.nombre}</span><span className="text-xs text-slate-500">{f.costo == null ? "Falta el costo" : `Cuesta ${fmtCLP(f.costo)} cada uno`}</span></span>
                  <b className={`shrink-0 ${f.cantidad < 0 ? "text-rose-600" : "text-slate-900"}`}>{N(f.cantidad)}</b>
                </li>
              ))}
            </ul>
            <p className="mt-2 flex justify-between border-t border-slate-100 pt-2 text-sm"><span className="text-slate-600">Valor al costo</span><b>{fmtCLP(valor)}</b></p>
            {sinCosto > 0 && <p className="mt-1 text-xs text-slate-500">{sinCosto === 1 ? "Un producto no tiene costo y no está sumado." : `${sinCosto} productos no tienen costo y no están sumados.`}</p>}
          </>
        )}
      </section>
    </div>
  );
}
