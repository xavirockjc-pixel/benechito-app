import Link from "next/link";
import { ubicacionBodegaId } from "@/lib/dominio/ubicaciones";
import { saboresBodega } from "@/lib/dominio/bodega-datos";
import ArmarSurtidas from "./ArmarSurtidas";

export const dynamic = "force-dynamic";

/** De los sabores salen los helados usados y entran las bolsas surtidas. */
export default async function ArmarPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const { f } = await searchParams;
  const bodegaId = await ubicacionBodegaId();
  if (!bodegaId) return null;
  const { grupos } = await saboresBodega(bodegaId);
  const g = grupos.find((x) => x.familia === f) ?? grupos[0];
  return (
    <div>
      <Link href={`/bodega/por-sabor?f=${g.familia}`} className="font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Volver</Link>
      <h1 className="mb-4 mt-2">Armar surtidas de {g.nombre}</h1>
      <ArmarSurtidas familia={g.familia} hayBolsas={g.bolsas} sabores={g.sabores.filter((s) => s.cantidad > 0)} />
    </div>
  );
}
