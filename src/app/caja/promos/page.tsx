import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { PRODUCTOS_LOCAL, SE_VE_EN_CAJA, escalerasCaja } from "@/lib/dominio/catalogo-caja";
import { ES_PROMO_LOCAL } from "@/lib/dominio/promos-local";
import { juntarTuyYo } from "@/lib/dominio/tuyyo-caja";
import { nombreCorto } from "@/lib/dominio/compras-local-datos";
import { promosQueAlcanzan } from "@/lib/dominio/venta-local";
import { leerComponentes } from "@/lib/sabores-eleccion";
import { seccionDe } from "@/lib/dominio/secciones-local";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import PromoForm from "./PromoForm";
import DescuentoForm from "./DescuentoForm";
import { prenderDescuento, prenderPromo } from "./actions";

export const dynamic = "force-dynamic";

/** Promos y descuentos del local: se crean, se cambian y se apagan aquí. Nada de esto sale en la página. */
export default async function PromosPage({ searchParams }: { searchParams: Promise<{ listo?: string; cambiar?: string; nueva?: string }> }) {
  const sp = await searchParams;
  const sala = (await prisma.ubicacion.findFirst({ where: { tipo: "sala" } })) ?? (await prisma.ubicacion.findFirst());
  const [promos, prods, precios, stock, descuentos] = await Promise.all([
    prisma.producto.findMany({ where: ES_PROMO_LOCAL, orderBy: { createdAt: "desc" } }),
    prisma.producto.findMany({ where: { AND: [PRODUCTOS_LOCAL, SE_VE_EN_CAJA] }, orderBy: { nombre: "asc" } }),
    prisma.precioProducto.findMany({ include: { lista: { select: { canal: true } } } }),
    sala ? prisma.stock.findMany({ where: { ubicacionId: sala.id } }) : Promise.resolve([]),
    prisma.descuentoLocal.findMany({ orderBy: { createdAt: "desc" } }),
  ]);
  const escaleraDe = escalerasCaja(precios), stockDe = new Map(stock.map((s) => [s.productoId, s.cantidad]));
  const todos = await prisma.producto.findMany({ where: PRODUCTOS_LOCAL, select: { id: true, sku: true } });
  const idDe = new Map(todos.flatMap((p) => (p.sku ? [[p.sku, p.id] as const] : []))), porSku = new Map(todos.flatMap((p) => (p.sku ? [[p.sku, stockDe.get(p.id) ?? 0] as const] : [])));
  // Un solo Tú y Yo para elegir. Si la promo que se cambia trae otro, ese sigue a la vista.
  const enCambio = promos.find((p) => p.id === sp.cambiar), suyos = leerComponentes(enCambio?.componentesPromo ?? null).map((c) => c.sku);
  const unTuyYo = juntarTuyYo(prods, stockDe).prods, ofrece = [...unTuyYo, ...prods.filter((p) => p.sku && suyos.includes(p.sku) && !unTuyYo.some((x) => x.id === p.id))];
  const productos = ofrece.map((p) => ({ id: p.id, nombre: nombreCorto(p.nombre, p.formato), seccion: seccionDe(p), precio: escaleraDe(p)[0]?.precio ?? 0 }));

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1>Promos y descuentos</h1>
        <Link href="/caja?seccion=promos" className="shrink-0 py-2 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Volver</Link>
      </div>
      <p className="text-slate-500">Son solo del local. No salen en la página.</p>
      {sp.listo && <p role="status" className="rounded-2xl bg-[#dff4e6] px-4 py-3 font-bold text-[#125c30]">✓ Guardado. Ya se puede usar en Vender.</p>}

      {enCambio ? (
        <PromoForm key={enCambio.id} productos={productos} promo={{ id: enCambio.id, nombre: enCambio.nombre, precio: escaleraDe(enCambio)[0]?.precio ?? 0, trae: leerComponentes(enCambio.componentesPromo).flatMap((c) => { const id = c.sku ? idDe.get(c.sku) : undefined; return id ? [{ id, und: c.und }] : []; }) }} />
      ) : (
        <details className="l-carta l-mas" open={sp.nueva === "1" || promos.length === 0}>
          <summary className="text-xl">Nueva promo</summary>
          <PromoForm key={sp.listo ?? ""} productos={productos} />
        </details>
      )}

      {promos.length > 0 && (
        <section className="l-carta">
          <h2 className="text-xl">Promos del local</h2>
          <ul className="mt-2 divide-y divide-slate-200">
            {promos.map((p) => {
              const alcanza = promosQueAlcanzan(p.componentesPromo, porSku);
              return (
                <li key={p.id} className="py-3">
                  <div className="flex items-baseline justify-between gap-3"><span className={`min-w-0 text-lg font-bold leading-tight ${p.ocultoCaja ? "text-slate-400" : ""}`}>{p.nombre}</span><b className="l-num shrink-0 text-xl">{fmtCLP(escaleraDe(p)[0]?.precio ?? 0)}</b></div>
                  <div className="mt-2 flex items-center gap-3">
                    <span className="flex-1 text-sm text-slate-500">{p.ocultoCaja ? "Apagada" : alcanza == null ? "" : alcanza > 0 ? `Alcanza para ${alcanza}` : "No queda stock"}</span>
                    <Link href={`/caja/promos?cambiar=${p.id}`} className="py-2 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Cambiar</Link>
                    <form action={prenderPromo}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="prender" value={p.ocultoCaja ? "1" : "0"} /><BotonEnviar className="l-op" enviando="…">{p.ocultoCaja ? "Prender" : "Apagar"}</BotonEnviar></form>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="l-carta">
        <h2 className="text-xl">Descuentos</h2>
        <p className="mt-1 text-slate-500">Un monto y su motivo. Se tocan al cobrar.</p>
        {descuentos.length > 0 && (
          <ul className="mt-2 divide-y divide-slate-200">
            {descuentos.map((d) => (
              <li key={d.id} className="flex items-center gap-3 py-2">
                <span className={`min-w-0 flex-1 font-bold ${d.activo ? "" : "text-slate-400"}`}>{d.motivo}{!d.activo && " (apagado)"}</span><b className="l-num">{fmtCLP(d.monto)}</b>
                <form action={prenderDescuento}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="prender" value={d.activo ? "0" : "1"} /><BotonEnviar className="l-op" enviando="…">{d.activo ? "Apagar" : "Prender"}</BotonEnviar></form>
              </li>
            ))}
          </ul>
        )}
        <DescuentoForm key={descuentos.length} />
      </section>
    </div>
  );
}
