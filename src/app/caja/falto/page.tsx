import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { medioPagoLabel } from "@/lib/dominio/ventas";
import { SE_VE_EN_CAJA, escalerasCaja } from "@/lib/dominio/catalogo-caja";
import { juntarTuyYo } from "@/lib/dominio/tuyyo-caja";
import { nombreCorto } from "@/lib/dominio/compras-local-datos";
import { seccionDe } from "@/lib/dominio/secciones-local";
import { resumenCajaLocal } from "@/lib/dominio/caja-local-resumen";
import { cajasParaAgregar } from "./cajas";
import FaltoForm from "./FaltoForm";

export const dynamic = "force-dynamic";

const dia = (d: Date) => d.toLocaleDateString("es-CL", { timeZone: "America/Santiago", weekday: "long", day: "numeric" });

const queLleva = (items: { nombre: string; cantidad: number }[]) => items.map((i) => `${i.cantidad > 1 ? `${i.cantidad} ` : ""}${i.nombre}`).join(", ");

/** Agregar lo que faltó: ventas que se cobraron y no se alcanzaron a pasar por la Caja. */
export default async function FaltoPage({ searchParams }: { searchParams: Promise<{ caja?: string; listo?: string }> }) {
  const sp = await searchParams;
  const cajas = await cajasParaAgregar(), caja = cajas.find((c) => c.id === sp.caja) ?? cajas[0];
  if (!caja) return (
    <div className="mx-auto max-w-md space-y-4">
      <h1>Agregar lo que faltó</h1>
      <p className="l-carta">No hay una caja abierta ni una cerrada hace poco. <Link href="/caja" className="font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Abrir la caja</Link></p>
    </div>
  );
  const [ventas, movimientos, prods, precios] = await Promise.all([
    prisma.venta.findMany({ where: { sesionCajaId: caja.id }, include: { pagos: true, items: true }, orderBy: { fecha: "desc" } }),
    prisma.movimientoCaja.findMany({ where: { sesionCajaId: caja.id } }),
    prisma.producto.findMany({ where: SE_VE_EN_CAJA, orderBy: { nombre: "asc" } }),
    prisma.precioProducto.findMany({ include: { lista: { select: { canal: true } } } }),
  ]);
  const escaleraDe = escalerasCaja(precios), r = resumenCajaLocal(caja.sesion, ventas, movimientos);
  const agregadas = ventas.filter((v) => v.etiqueta === "faltaba"), lista = agregadas.find((v) => v.id === sp.listo);
  const productos = juntarTuyYo(prods, new Map()).prods.map((p) => ({ id: p.id, nombre: p.seccion === "promo" ? p.nombre : nombreCorto(p.nombre, p.formato), seccion: seccionDe(p), escalera: escaleraDe(p).map((e) => ({ desde: e.desde, precio: e.precio })) }));

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1>Agregar lo que faltó</h1>
        <Link href="/caja" className="shrink-0 py-2 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Volver</Link>
      </div>
      {cajas.length > 1 ? (
        <nav aria-label="De qué día" className="grid grid-cols-2 gap-2">
          {cajas.map((c) => <Link key={c.id} href={`/caja/falto?caja=${c.id}`} aria-current={c.id === caja.id ? "true" : undefined} className={`l-op grid place-items-center text-center leading-tight ${c.id === caja.id ? "!border-[#1479c4] !bg-[#e2f1fc] !text-[#0d4f84]" : ""}`}>{c.cierre ? `La cerrada del ${dia(c.apertura)}` : "La caja de hoy"}</Link>)}
        </nav>
      ) : caja.cierre && <p className="rounded-2xl bg-[#ffe2bd] px-4 py-3 font-bold text-[#5a3000]">Se agrega a la caja del {dia(caja.apertura)}, que ya está cerrada.</p>}

      {lista && <p role="status" className="rounded-2xl bg-[#dff4e6] px-4 py-3 text-lg font-bold text-[#125c30]">✓ Agregado: {fmtCLP(Number(lista.total))}, {queLleva(lista.items)}</p>}

      <FaltoForm key={`${caja.id}${sp.listo ?? ""}`} caja={caja.id} productos={productos} />

      <section className="l-carta">
        <h2 className="text-lg">Así queda la caja</h2>
        <dl className="mt-2 divide-y divide-slate-200">
          {([["Vendido", r.totalVentas], ["Débito", r.debito], ["Transferencia", r.transferencia], ["Efectivo que debería haber", r.esperado]] as const).map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-3 py-2"><dt>{k}</dt><dd className="l-num text-lg">{fmtCLP(v)}</dd></div>
          ))}
        </dl>
      </section>

      {agregadas.length > 0 && (
        <section className="l-carta">
          <h2 className="flex items-baseline justify-between gap-3 text-lg"><span>Lo que agregaste</span><b className="l-num">{fmtCLP(agregadas.reduce((s, v) => s + Number(v.total), 0))}</b></h2>
          <ul className="mt-2 divide-y divide-slate-200">
            {agregadas.map((v) => (
              <li key={v.id} className="flex items-baseline justify-between gap-3 py-2">
                <span className="min-w-0"><b>{queLleva(v.items)}</b> <span className="text-sm text-slate-500">{medioPagoLabel[v.pagos[0]?.medio ?? ""]}</span></span>
                <b className="l-num shrink-0">{fmtCLP(Number(v.total))}</b>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-slate-500">Si te equivocaste, anúlala en Ventas y comprobantes, con la clave del dueño.</p>
        </section>
      )}
    </div>
  );
}
