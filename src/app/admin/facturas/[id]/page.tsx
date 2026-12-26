import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { medioPagoLabel } from "@/lib/dominio/ventas";
import { aDonde, faltaParaHacerla } from "@/lib/dominio/facturas";
import { netoDe, noCalza } from "@/lib/dominio/facturas-calculo";
import { rutValido } from "@/lib/dominio/rut";
import { correoActivo } from "@/lib/correo";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import CopiarBtn from "@/components/CopiarBtn";
import Subir from "./Subir";
import Completar from "./Completar";
import Mandar from "./Mandar";
import { pasarABoleta, quitarFactura, reintentarAviso } from "../actions";

export const dynamic = "force-dynamic";
const fecha = (d: Date) => d.toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric" });
const dec = (n: number) => n.toLocaleString("es-CL", { maximumFractionDigits: 2 });

/** Una factura: los datos para hacerla a mano y, cuando está hecha, subirla y mandarla. */
export default async function UnaFactura({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await prisma.documentoVenta.findUnique({
    where: { id },
    include: { archivo: { select: { id: true, nombre: true } }, negocio: true, venta: { include: { items: true, pagos: { select: { medio: true, monto: true } } } } },
  });
  if (!d || d.tipo !== "factura") notFound();
  const n = d.negocio, total = Number(d.venta.total), neto = netoDe(total), hecha = !["pendiente", "rechazado"].includes(d.estado);
  const nombre = n.razonSocial || n.nombreNegocio, falta = faltaParaHacerla(n), destino = aDonde(d);
  // El detalle va en neto. Con dos decimales, la suma llega al mismo total de la venta.
  const items = d.venta.items.map((i) => ({ nombre: i.nombre, cantidad: i.cantidad, unit: Number(i.precioUnit) / 1.19, total: Math.round((Number(i.precioUnit) * i.cantidad) / 1.19) }));
  const ajuste = total - d.venta.items.reduce((s, i) => s + Number(i.precioUnit) * i.cantidad, 0);
  if (items.length > 0 && Math.abs(ajuste) >= 1) items.push({ nombre: ajuste < 0 ? "Descuento" : "Recargo", cantidad: 1, unit: ajuste / 1.19, total: Math.round(ajuste / 1.19) });
  const cliente: [string, string][] = [["RUT", rutValido(n.rut) ?? n.rut ?? ""], ["Razón social", n.razonSocial ?? ""], ["Giro", n.giro ?? ""], ["Dirección", n.direccionFacturacion || n.direccion || ""], ["Comuna", n.comuna ?? ""]];
  const todo = [
    ...cliente.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`), "",
    ...items.map((i) => `${i.cantidad} ${i.nombre}, neto ${dec(i.unit)} c/u, ${fmtCLP(i.total)}`), "",
    `Neto ${fmtCLP(neto)}`, `IVA ${fmtCLP(total - neto)}`, `Total ${fmtCLP(total)}`,
  ].join("\n");
  const mal = hecha ? noCalza({ total: Number(d.montoTotal), neto: Number(d.montoNeto ?? 0), iva: Number(d.iva ?? 0), ruts: null }, { total, rut: n.rut }) : [];
  if (hecha && d.rutCalza === false) mal.push("El RUT del cliente no aparece en la factura.");

  return (
    <div className="space-y-5">
      <Link href="/admin/facturas" className="font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Facturas</Link>
      <div>
        <h1>{nombre}</h1>
        <p className="mt-1 text-slate-500">Venta del {fecha(d.venta.fecha)}{d.pedidaPor ? `, la anotó ${d.pedidaPor}` : ""}{d.venta.pagos.length > 0 ? `, pagó con ${[...new Set(d.venta.pagos.map((p) => (medioPagoLabel[p.medio] ?? p.medio).toLowerCase()))].join(" y ")}` : ", sin pagar"}</p>
      </div>
      {!hecha && (d.avisoEstado === "fallo" || d.avisoEstado === "sin_numero") && (
        <form action={reintentarAviso} className="flex items-center justify-between gap-3 rounded-2xl bg-[#ffe2bd] px-4 py-3 font-bold text-[#5a3000]">
          <input type="hidden" name="id" value={d.id} />
          <span>{d.avisoEstado === "sin_numero" ? "El aviso no salió: falta tu WhatsApp en Pedidos online, Avisos." : `El aviso a tu WhatsApp no salió: ${d.avisoDetalle}.`}</span>
          <button className="shrink-0 underline">Probar de nuevo</button>
        </form>
      )}

      {hecha && (
        <section aria-label="Factura hecha" className="l-carta space-y-3">
          <div className="flex items-baseline justify-between gap-3"><h2 className="text-xl">Factura N° {d.folio ?? "sin número"}</h2><b className="l-num text-2xl">{fmtCLP(Number(d.montoTotal))}</b></div>
          <p className="text-slate-500">{d.fechaEmision ? `${fecha(d.fechaEmision)}. ` : ""}Neto {fmtCLP(Number(d.montoNeto ?? 0))}, IVA {fmtCLP(Number(d.iva ?? 0))}.</p>
          {mal.map((m) => <p key={m} role="alert" className="rounded-2xl bg-[#ffe2bd] px-4 py-3 font-bold text-[#5a3000]">{m}</p>)}
          {d.archivo && <a href={`/admin/facturas/${d.id}/archivo`} target="_blank" className="block font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Ver la factura</a>}
          {d.archivo ? <Mandar id={d.id} destino={destino} mandada={Boolean(d.fechaEnvio)} estado={d.envioEstado} detalle={d.envioDetalle} /> : <p className="font-bold">Se marcó como hecha sin subir el archivo. Súbelo abajo para mandarla.</p>}
        </section>
      )}

      {!hecha && (
        <section aria-label="Datos para hacerla" className="l-carta">
          <div className="flex items-center justify-between gap-3"><h2 className="text-xl">Datos para hacerla</h2><CopiarBtn texto={todo} label="Copiar todo" className="l-op shrink-0" /></div>
          <dl className="mt-2 divide-y divide-slate-200">
            {cliente.map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0"><dt className="text-sm text-slate-500">{k}</dt><dd className={`font-bold ${v ? "" : "text-[#8a4a00] dark:text-[#ffc27a]"}`}>{v || "Falta"}</dd></div>
                {v && <CopiarBtn texto={v} label="Copiar" className="shrink-0 px-2 py-2 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]" />}
              </div>
            ))}
          </dl>
          {items.length > 0 && (
            <table className="mt-2 w-full border-t border-slate-200 text-[15px]">
              <thead><tr className="text-left text-sm text-slate-500"><th className="py-2 font-normal">Producto</th><th className="py-2 text-right font-normal">Neto c/u</th><th className="py-2 text-right font-normal">Neto</th></tr></thead>
              <tbody>{items.map((i, x) => <tr key={x} className="align-top"><td className="py-1.5 pr-2"><b>{i.cantidad}</b> {i.nombre}</td><td className="py-1.5 text-right tabular-nums">{dec(i.unit)}</td><td className="py-1.5 pl-2 text-right font-bold tabular-nums">{fmtCLP(i.total)}</td></tr>)}</tbody>
            </table>
          )}
          <div className="mt-2 space-y-1 border-t-2 border-[#13293d] pt-3 dark:border-slate-500">
            <p className="flex justify-between"><span>Neto</span><b className="tabular-nums">{fmtCLP(neto)}</b></p>
            <p className="flex justify-between"><span>IVA</span><b className="tabular-nums">{fmtCLP(total - neto)}</b></p>
            <p className="flex items-baseline justify-between text-xl font-bold"><span>Total</span><b className="l-num text-3xl">{fmtCLP(total)}</b></p>
          </div>
        </section>
      )}

      <Completar id={d.id} clienteId={n.id} destino={destino} falta={hecha ? [] : falta} />

      {(!hecha || !d.archivo) && <Subir id={d.id} total={total} rut={n.rut} destino={destino} faltaCorreo={Boolean(d.correoEnvio) && !correoActivo()} />}

      {!hecha ? (
        <details className="l-mas l-carta">
          <summary>Ya no quiere factura</summary>
          <form action={pasarABoleta} className="mt-3"><input type="hidden" name="id" value={d.id} /><p className="mb-3">La venta queda con boleta y sale de esta lista.</p><BotonEnviar className="l-g">Dejarla con boleta</BotonEnviar></form>
        </details>
      ) : (
        <details className="l-mas l-carta">
          <summary>Subí la que no era</summary>
          <form action={quitarFactura} className="mt-3"><input type="hidden" name="id" value={d.id} /><p className="mb-3">Se quita y vuelve a quedar por hacer.{d.fechaEnvio ? " Lo que ya se mandó al cliente no se puede deshacer." : ""}</p><BotonEnviar className="l-g">Quitar esta factura</BotonEnviar></form>
        </details>
      )}
    </div>
  );
}
