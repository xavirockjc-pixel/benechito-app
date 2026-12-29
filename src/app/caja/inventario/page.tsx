import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { CATALOGO_LOCAL, vendeLaPagina } from "@/lib/dominio/catalogo-caja";
import { TUYYO, grupoTuyYo } from "@/lib/dominio/tuyyo-caja";
import { nombreCorto } from "@/lib/dominio/compras-local-datos";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { afichePromo, fotoDeCaja, fotoProducto } from "@/lib/dominio/fotos-producto";
import { SECCIONES, seccionDe } from "@/lib/dominio/secciones-local";
import CorregirStock from "@/app/bodega/CorregirStock";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { quitarProductoCaja, volverProductoCaja } from "../actions";
import FotoProducto from "./FotoProducto";

export const dynamic = "force-dynamic";

/** Los productos que se ven en Vender: ponerles foto, agregar y quitar. Nada de esto cambia la tienda ni la fábrica. */
export default async function ProductosLocal({ searchParams }: { searchParams: Promise<{ ok?: string; seccion?: string; listo?: string }> }) {
  const { ok, seccion, listo } = await searchParams;
  const salaUbic = (await prisma.ubicacion.findFirst({ where: { tipo: "sala" } })) ?? (await prisma.ubicacion.findFirst());
  const salaLista = (await prisma.listaPrecio.findFirst({ where: { canal: "sala" } })) ?? (await prisma.listaPrecio.findFirst({ where: { activo: true } }));

  const [productos, stockSala, precios] = await Promise.all([
    prisma.producto.findMany({ where: CATALOGO_LOCAL, orderBy: { nombre: "asc" } }),
    salaUbic ? prisma.stock.findMany({ where: { ubicacionId: salaUbic.id } }) : Promise.resolve([]),
    salaLista ? prisma.precioProducto.findMany({ where: { listaId: salaLista.id, cantidadMinima: 1 } }) : Promise.resolve([]),
  ]);

  const stockDe = new Map(stockSala.map((s) => [s.productoId, s.cantidad]));
  const precioDe = new Map(precios.map((p) => [p.productoId, Number(p.precio)]));
  const quitados = productos.filter((p) => p.ocultoCaja && !vendeLaPagina(p)), visibles = productos.filter((p) => !quitados.includes(p));

  const tuyyo = grupoTuyYo(visibles), seJunta = (id: string) => Boolean(tuyyo && tuyyo.otros.length > 0 && [tuyyo.base, ...tuyyo.otros].some((p) => p.id === id));

  // En las mismas secciones que se ven al vender.
  const secciones = SECCIONES.map((s) => ({ ...s, items: visibles.filter((p) => seccionDe(p) === s.id) })).filter((s) => s.items.length > 0);

  // Conteo/corrección del local (sala): todos los productos con su stock actual.
  const itemsConteo = visibles.filter((p) => p.seccion !== "promo").map((p) => ({
    id: `prod:${p.id}`, nombre: p.nombre, actual: stockDe.get(p.id) ?? 0, grupo: "Productos" as const,
  }));

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h1>Productos</h1>
        <Link href="/caja" className="py-2 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Volver a vender</Link>
      </div>
      <Link href="/caja/nuevo-producto" className="l-b">+ Agregar un producto</Link>

      {(ok || listo) && <p role="status" className="rounded-2xl bg-[#dff4e6] px-4 py-3 font-bold text-[#125c30]">{listo ? "Producto guardado" : "Stock actualizado"}</p>}

      {secciones.map(({ id, nombre, items }) => (
        <details key={id} id={id} className="l-carta l-mas" open={seccion === id}>
          <summary className="text-xl">{nombre}</summary>
          <ul className="mt-2 divide-y divide-slate-200">
            {items.map((p) => {
              const stock = stockDe.get(p.id) ?? 0, precio = precioDe.get(p.id);
              const promo = id === "promos", corto = promo ? p.nombre : nombreCorto(p.nombre, p.formato);
              const afiche = promo ? afichePromo(p.nombre) : null;
              return (
                <li key={p.id} className="flex items-center gap-3 py-3">
                    {promo
                      ? <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-[#f7a348] font-extrabold">{afiche
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={afiche.src} alt="" loading="lazy" className="h-full w-full object-cover" /> : "%"}</span>
                      : <FotoProducto id={p.id} nombre={corto} foto={fotoProducto(p.nombre, fotoDeCaja(p))} />}
                    {promo ? <span className="min-w-0 flex-1 font-bold leading-tight">{corto}{vendeLaPagina(p) && <span className="block text-sm font-normal text-slate-500">En la página</span>}</span> : (
                      <div className="min-w-0 flex-1">
                        <span className="block font-bold leading-tight">{corto}</span>
                        <span className="text-sm text-slate-500">{stock > 0 ? `Quedan ${stock.toLocaleString("es-CL")}` : "No queda"}{precio != null && `, a ${fmtCLP(precio)}`}{vendeLaPagina(p) && <span className="block">En la página</span>}{seJunta(p.id) && <span className="block">Al vender sale como {TUYYO}</span>}</span>
                        <Link href={`/caja/inventario/${p.id}`} aria-label={`Cambiar ${corto}`} className="block w-fit py-1.5 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Cambiar</Link>
                      </div>
                    )}
                    {/* Lo que vende la página no se quita de la Caja: si no queda, se marca en Sabores. */}
                    {vendeLaPagina(p) ? <Link href="/caja/sabores" aria-label={`Marcar en Sabores si no queda ${corto}`} className="l-op inline-flex items-center justify-center">Sabores</Link> : (
                      <form action={quitarProductoCaja}>
                        <input type="hidden" name="id" value={p.id} />
                        <BotonEnviar className="l-op" enviando="…">Quitar</BotonEnviar>
                      </form>
                    )}
                </li>
              );
            })}
          </ul>
        </details>
      ))}

      {quitados.length > 0 && (
        <details className="l-carta l-mas">
          <summary className="text-xl">Quitados ({quitados.length})</summary>
          <ul className="mt-2 divide-y divide-slate-200">
            {quitados.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0 font-bold leading-tight">{p.seccion === "promo" ? p.nombre : nombreCorto(p.nombre, p.formato)}</span>
                <form action={volverProductoCaja}>
                  <input type="hidden" name="id" value={p.id} />
                  <BotonEnviar className="l-op whitespace-nowrap" enviando="…">Volver a poner</BotonEnviar>
                </form>
              </li>
            ))}
          </ul>
        </details>
      )}

      {itemsConteo.length > 0 && <CorregirStock items={itemsConteo} zona="sala" />}
    </div>
  );
}
