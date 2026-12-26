import Link from "next/link";
import { pendientesDeProduccion } from "@/lib/dominio/bodega-datos";
import { Listo } from "../Piezas";
import LlegoProduccion from "./LlegoProduccion";

export const dynamic = "force-dynamic";

/** Lo que hizo Producción y todavía no se cuenta en bodega. */
export default async function LlegoPage({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const { ok } = await searchParams;
  const filas = await pendientesDeProduccion();
  return (
    <div>
      {ok && <Listo>{ok === "otra" ? "Listo, quedó sumado." : "Listo, ya está en bodega."}</Listo>}
      {ok === "1" && <Link href="/bodega/por-sabor" className="l-g mb-4">Ordenar las bolsas</Link>}
      <h1>Llegó de producción</h1>
      {filas.length > 0 ? <LlegoProduccion key={filas.map((f) => f.key + f.unidades).join()} filas={filas} /> : <p className="l-carta mt-4 text-center text-lg font-bold">No hay nada por recibir.</p>}
      <Link href="/bodega/recibir/otra" className="l-g mt-4">Anotar otra cosa</Link>
    </div>
  );
}
