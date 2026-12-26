import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { aDonde, faltaParaHacerla } from "@/lib/dominio/facturas";
import { REDONDEO } from "@/lib/dominio/facturas-calculo";
import { rutValido } from "@/lib/dominio/rut";
import { leerNumeros } from "@/lib/dominio/avisos-pedido";
import { correoActivo } from "@/lib/correo";
import { whatsappCentralActivo } from "@/lib/whatsapp";
import Pestanas from "./Pestanas";

export const dynamic = "force-dynamic";
const dia = (d: Date) => d.toLocaleDateString("es-CL", { day: "numeric", month: "short" });
const cuando = (d: Date) => `${d.toDateString() === new Date().toDateString() ? "hoy" : dia(d)}, ${d.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false })}`;

/** Las facturas que pidieron en las ventas: por hacer, hechas y enviadas. */
export default async function Facturas() {
  const include = {
    venta: { select: { total: true, fecha: true } }, archivo: { select: { id: true } },
    negocio: { select: { nombreNegocio: true, rut: true, razonSocial: true, giro: true, direccion: true, direccionFacturacion: true, comuna: true } },
  } as const;
  const omit = { urlPdf: true, urlXml: true } as const;
  const [pendientes, hechas, { dueno }] = await Promise.all([
    prisma.documentoVenta.findMany({ where: { tipo: "factura", estado: { in: ["pendiente", "rechazado"] } }, orderBy: { createdAt: "asc" }, include, omit }),
    prisma.documentoVenta.findMany({ where: { tipo: "factura", estado: { notIn: ["pendiente", "rechazado"] } }, orderBy: [{ fechaEmision: "desc" }, { createdAt: "desc" }], take: 80, include, omit }),
    leerNumeros(),
  ]);
  const sinMandar = hechas.filter((d) => !d.fechaEnvio || d.envioEstado === "parcial"), enviadas = hechas.filter((d) => !sinMandar.includes(d));
  const nombre = (d: (typeof hechas)[number]) => d.negocio.razonSocial || d.negocio.nombreNegocio;
  const problemas = [
    !whatsappCentralActivo() ? "El WhatsApp no está conectado en el servidor: no salen avisos ni facturas por ahí." : !dueno ? "Falta tu WhatsApp para avisarte. Se escribe en Pedidos online, Avisos." : "",
    !correoActivo() && [...pendientes, ...sinMandar].some((d) => d.correoEnvio) ? "Falta conectar el correo: las que van por correo todavía no salen solas." : "",
  ].filter(Boolean);

  return (
    <div className="space-y-6">
      <Pestanas activa="facturas" />
      <h1>Facturas</h1>
      {problemas.map((p) => <p key={p} role="alert" className="rounded-2xl bg-[#ffe2bd] px-4 py-3 font-bold text-[#5a3000]">{p}</p>)}

      <section aria-label="Por hacer" className="space-y-3">
        <h2 className="text-xl">Por hacer{pendientes.length > 0 ? ` (${pendientes.length})` : ""}</h2>
        {pendientes.length === 0 && <p className="text-slate-500">No hay facturas por hacer.</p>}
        {pendientes.map((d) => {
          const falta = faltaParaHacerla(d.negocio);
          return (
            <Link key={d.id} href={`/admin/facturas/${d.id}`} className="l-carta block">
              <span className="flex items-start justify-between gap-3"><b className="min-w-0 text-lg leading-tight">{nombre(d)}</b><b className="l-num shrink-0 text-xl">{fmtCLP(Number(d.venta.total))}</b></span>
              <span className="mt-1 block text-slate-500">{rutValido(d.negocio.rut) ?? d.negocio.rut ?? "Sin RUT"}, {cuando(d.venta.fecha)}{d.pedidaPor ? `, ${d.pedidaPor}` : ""}</span>
              {falta.length > 0 && <span className="mt-1 block font-bold text-[#8a4a00] dark:text-[#ffc27a]">Falta {falta.join(", ")}</span>}
              <span className="l-b mt-3 !min-h-[48px]">Ver datos y subirla</span>
            </Link>
          );
        })}
      </section>

      {sinMandar.length > 0 && (
        <section aria-label="Sin enviar" className="space-y-3">
          <h2 className="text-xl">Hechas, sin enviar ({sinMandar.length})</h2>
          {sinMandar.map((d) => (
            <Link key={d.id} href={`/admin/facturas/${d.id}`} className="l-carta block">
              <span className="flex items-start justify-between gap-3"><b className="min-w-0 leading-tight">N° {d.folio ?? "sin número"}, {nombre(d)}</b><b className="l-num shrink-0 text-lg">{fmtCLP(Number(d.montoTotal))}</b></span>
              <span className="mt-1 block font-bold text-[#8a4a00] dark:text-[#ffc27a]">{d.envioDetalle ?? (d.archivo ? "Guardada, falta mandarla." : "Marcada como hecha, sin el archivo.")}</span>
            </Link>
          ))}
        </section>
      )}

      {enviadas.length > 0 && (
        <section aria-label="Enviadas">
          <h2 className="text-xl">Enviadas</h2>
          <ul className="l-carta mt-3 divide-y divide-slate-200 !py-1">
            {enviadas.map((d) => {
              const distinta = Math.abs(Number(d.montoTotal) - Number(d.venta.total)) > REDONDEO || d.rutCalza === false;
              return (
                <li key={d.id}><Link href={`/admin/facturas/${d.id}`} className="block py-3">
                  <span className="flex items-start justify-between gap-3"><b className="min-w-0 leading-tight">N° {d.folio ?? "sin número"}, {nombre(d)}</b><b className="l-num shrink-0">{fmtCLP(Number(d.montoTotal))}</b></span>
                  <span className="block text-sm text-slate-500">{d.fechaEnvio ? cuando(d.fechaEnvio) : ""}{aDonde(d) ? `, a ${aDonde(d)}` : ""}</span>
                  {distinta && <span className="block text-sm font-bold text-[#8a4a00] dark:text-[#ffc27a]">No calza con la venta</span>}
                </Link></li>
              );
            })}
          </ul>
        </section>
      )}

      <Link href="/admin/facturas/otra" className="l-g">Pedir factura de otra venta</Link>
    </div>
  );
}
