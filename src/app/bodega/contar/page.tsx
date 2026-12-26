import Link from "next/link";
import { ubicacionBodegaId } from "@/lib/dominio/ubicaciones";
import { productosBodega, saboresBodega } from "@/lib/dominio/bodega-datos";
import { BOLSA, medida } from "@/lib/dominio/bodega-familias";
import ContarBodega, { type Contable } from "./ContarBodega";

export const dynamic = "force-dynamic";

/** Contar lo que hay de verdad. Con `todo` es un inventario: se cuenta todo y parte de nuevo el control. */
export default async function ContarPage({ searchParams }: { searchParams: Promise<{ todo?: string }> }) {
  const todo = (await searchParams).todo === "1";
  const bodegaId = await ubicacionBodegaId();
  if (!bodegaId) return null;
  const [items, { grupos }] = await Promise.all([productosBodega(bodegaId), saboresBodega(bodegaId)]);
  const deProd = (i: (typeof items)[number]): Contable => ({ clase: "p", id: i.id, nombre: i.nombre, hay: i.cantidad, medida: medida(i.porPack), foto: i.nombre, fotoUrl: i.fotoUrl });
  const enBolsas = (id: string, nombre: string, hay: number): Contable => ({ clase: "s", id, nombre, hay, medida: "bolsas", porBolsa: BOLSA });
  const secciones = [
    { titulo: "Bolsas y packs", items: items.filter((i) => i.porPack).map(deProd) },
    ...grupos.flatMap((g) => [{
      titulo: `${g.nombre}, por sabor`,
      items: [
        enBolsas(`orden:${g.familia}`, "Por ordenar", g.porOrdenar),
        // En un inventario salen solo los que figuran o los que la persona agregue; al corregir, todos.
        ...g.sabores.filter((s) => s.cantidad !== 0 || !todo).map((s) => enBolsas(s.id, s.nombre, s.cantidad)),
        ...g.sabores.filter((s) => s.reserva !== 0 || !todo).map((s) => enBolsas(`reserva:${s.id}`, `${s.nombre}, de reserva`, s.reserva)),
      ],
      otros: todo ? [...g.sabores.filter((s) => s.cantidad === 0).map((s) => enBolsas(s.id, s.nombre, 0)), ...g.sabores.filter((s) => s.reserva === 0).map((s) => enBolsas(`reserva:${s.id}`, `${s.nombre}, de reserva`, 0))] : [],
    }]),
    { titulo: "Por unidad", items: items.filter((i) => !i.porPack && (i.cantidad !== 0 || !todo)).map(deProd), otros: todo ? items.filter((i) => !i.porPack && i.cantidad === 0).map(deProd) : [] },
  ].filter((s) => s.items.length > 0);
  return (
    <div>
      <Link href={todo ? "/bodega/control" : "/bodega/stock"} className="font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Volver</Link>
      <h1 className="mt-2">{todo ? "Inventario" : "Contar"}</h1>
      <p className="mt-1 text-slate-500">{todo ? "Cuenta todo lo que hay. Mejor con la bodega quieta, sin que entre ni salga nada." : "Escribe lo que hay de verdad. Lo que dejes en blanco no cambia."} La reserva sin sellar puede ser aproximada.</p>
      <ContarBodega secciones={secciones} todo={todo} />
    </div>
  );
}
