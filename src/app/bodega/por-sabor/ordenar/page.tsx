import Link from "next/link";
import { ubicacionBodegaId } from "@/lib/dominio/ubicaciones";
import { loteDe, saboresBodega } from "@/lib/dominio/bodega-datos";
import { norm } from "@/lib/dominio/bodega-familias";
import OrdenarBolsas from "./OrdenarBolsas";

export const dynamic = "force-dynamic";

/** Las bolsas del turno: unas quedan aparte por sabor y el resto surtidas. */
export default async function OrdenarPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const { f } = await searchParams;
  const bodegaId = await ubicacionBodegaId();
  if (!bodegaId) return null;
  const { grupos } = await saboresBodega(bodegaId);
  const g = grupos.find((x) => x.familia === f) ?? grupos[0], hechos = await loteDe(g.familia);
  const de = (n: string) => g.sabores.find((s) => norm(s.nombre) === norm(n)) ?? { id: `nuevo:${g.familia}:${n}`, nombre: n, cantidad: 0, reserva: 0 };
  const delLote = hechos.map(de), otros = g.sabores.filter((s) => !delLote.some((x) => x.id === s.id)).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return (
    <div>
      <Link href={`/bodega/por-sabor?f=${g.familia}`} className="font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Volver</Link>
      <h1 className="mb-4 mt-2">Ordenar {g.nombre}</h1>
      {g.porOrdenar > 0 ? <OrdenarBolsas key={g.porOrdenar} familia={g.familia} porOrdenar={g.porOrdenar} haySurtidas={g.bolsas} hechos={delLote} otros={otros} /> : <p className="l-carta text-center text-lg font-bold">No hay nada por ordenar.</p>}
    </div>
  );
}
