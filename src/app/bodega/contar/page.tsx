import Link from "next/link";
import { ubicacionBodegaId } from "@/lib/dominio/ubicaciones";
import { productosBodega, saboresBodega } from "@/lib/dominio/bodega-datos";
import { medida } from "@/lib/dominio/bodega-familias";
import ContarBodega, { type Contable } from "./ContarBodega";

export const dynamic = "force-dynamic";

/** Contar lo que hay de verdad. Lo que se deja en blanco no cambia. */
export default async function ContarPage() {
  const bodegaId = await ubicacionBodegaId();
  if (!bodegaId) return null;
  const [items, { grupos }] = await Promise.all([productosBodega(bodegaId), saboresBodega(bodegaId)]);
  const deProd = (i: (typeof items)[number]): Contable => ({ clase: "p", id: i.id, nombre: i.nombre, hay: i.cantidad, medida: medida(i.porPack), foto: i.nombre, fotoUrl: i.fotoUrl });
  const secciones = [
    { titulo: "Bolsas y packs", items: items.filter((i) => i.porPack).map(deProd) },
    ...grupos.map((g) => ({ titulo: `${g.nombre}, por sabor`, items: g.sabores.map((s): Contable => ({ clase: "s", id: s.id, nombre: s.nombre, hay: s.cantidad, medida: "helados" })) })),
    { titulo: "Por unidad", items: items.filter((i) => !i.porPack).map(deProd) },
  ].filter((s) => s.items.length > 0);
  return (
    <div>
      <Link href="/bodega/stock" className="font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Volver</Link>
      <h1 className="mt-2">Contar</h1>
      <p className="mt-1 text-slate-500">Escribe lo que hay de verdad. Lo que dejes en blanco no cambia.</p>
      <ContarBodega secciones={secciones} />
    </div>
  );
}
