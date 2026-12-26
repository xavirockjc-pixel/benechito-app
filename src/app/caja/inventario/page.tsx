import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { nombreCorto } from "@/lib/dominio/compras-local-datos";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { quitarProductoCaja } from "../actions";
import ElegirSeccion from "./ElegirSeccion";
import { SECCIONES, seccionDe } from "@/lib/dominio/secciones-local";
import CorregirStock from "@/app/bodega/CorregirStock";

export const dynamic = "force-dynamic";

export default async function InventarioLocal({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const { ok } = await searchParams;
  const salaUbic = (await prisma.ubicacion.findFirst({ where: { tipo: "sala" } })) ?? (await prisma.ubicacion.findFirst());
  const salaLista = (await prisma.listaPrecio.findFirst({ where: { canal: "sala" } })) ?? (await prisma.listaPrecio.findFirst({ where: { activo: true } }));

  const [productos, stockSala, precios] = await Promise.all([
    prisma.producto.findMany({ where: { activo: true, seccion: { not: "ruta" } }, orderBy: [{ linea: "asc" }, { nombre: "asc" }], select: { id: true, nombre: true, formato: true, linea: true, categoria: true, seccion: true, stockMinimo: true } }),
    salaUbic ? prisma.stock.findMany({ where: { ubicacionId: salaUbic.id } }) : Promise.resolve([]),
    salaLista ? prisma.precioProducto.findMany({ where: { listaId: salaLista.id, cantidadMinima: 1 } }) : Promise.resolve([]),
  ]);

  const stockDe = new Map(stockSala.map((s) => [s.productoId, s.cantidad]));
  const precioDe = new Map(precios.map((p) => [p.productoId, Number(p.precio)]));

  // En las mismas secciones que se ven al vender.
  const secciones = SECCIONES.map((s) => ({ ...s, items: productos.filter((p) => seccionDe(p) === s.id) })).filter((s) => s.items.length > 0)
    .sort((a, b) => Number(a.id === "promos") - Number(b.id === "promos"));

  // Conteo/corrección del local (sala): todos los productos con su stock actual.
  const itemsConteo = productos.map((p) => ({
    id: `prod:${p.id}`, nombre: p.nombre, actual: stockDe.get(p.id) ?? 0, grupo: "Productos" as const,
  }));

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center justify-between">
        <h1>Productos</h1>
        <Link href="/caja/nuevo-producto" className="rounded-xl border-2 border-slate-300 px-4 py-2 font-extrabold">+ Nuevo</Link>
      </div>

      {ok && <p className="mt-3 rounded-xl bg-green-100 px-4 py-3 text-center text-sm font-bold text-green-700">✓ Stock actualizado</p>}

      {/* Corregir/poner el stock real del local directo (conteo). Queda registrado el ajuste. */}
      {productos.length > 0 && (
        <div className="mt-4">
          <CorregirStock items={itemsConteo} zona="sala" />
        </div>
      )}

      {productos.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">No hay productos. Agrega el primero con “+ Nuevo”.</p>
      ) : (
        secciones.map(({ id, nombre, items }) => (
          <section key={id} className="l-carta mt-4">
            <h2 className="text-xl">{nombre}</h2>
            <ul className="mt-1 divide-y divide-slate-200">
              {items.map((p) => {
                const stock = stockDe.get(p.id) ?? 0;
                const precio = precioDe.get(p.id);
                const bajo = p.stockMinimo > 0 && stock <= p.stockMinimo;
                return (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
                    <span className={`min-w-0 flex-1 ${id === "promos" ? "" : "basis-full"}`}>
                      <span className="block font-bold leading-tight">{nombreCorto(p.nombre, p.formato)}</span>
                      <span className="text-sm text-slate-500">{id === "promos" ? "Precio de la página" : <>Quedan <b className={bajo ? "text-red-600" : ""}>{stock}</b>{precio != null && `, a ${fmtCLP(precio)}`}</>}</span>
                    </span>
                    {id !== "promos" && <ElegirSeccion id={p.id} actual={id} />}
                    <form action={quitarProductoCaja}>
                      <input type="hidden" name="id" value={p.id} />
                      <button className="py-2 font-bold text-slate-500 underline">Quitar</button>
                    </form>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
      <p className="mt-4 text-slate-500">“Quitar” lo oculta de la venta, no lo borra.</p>
    </div>
  );
}
