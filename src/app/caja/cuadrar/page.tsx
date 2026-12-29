import Link from "next/link";
import { datosCuadre } from "@/lib/dominio/cuadrar-dia-datos";
import Cuadrar, { type Vista } from "./Cuadrar";

export const dynamic = "force-dynamic";

const VISTAS: Vista[] = ["inicio", "plata", "contar", "ventas", "pasar"];

/** Cuadrar el día: encontrar qué venta no se anotó, o quedó con el pago cambiado, antes de cerrar. */
export default async function CuadrarPage({ searchParams }: { searchParams: Promise<{ v?: string; caja?: string }> }) {
  const sp = await searchParams, datos = await datosCuadre(sp.caja);
  if (!datos) return (
    <div className="mx-auto max-w-md space-y-4">
      <h1>Cuadrar el día</h1>
      <p className="l-carta">No hay una caja abierta ni una cerrada hace poco. <Link href="/caja" className="font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Abrir la caja</Link></p>
    </div>
  );
  return <Cuadrar key={datos.caja.id} datos={datos} vista={VISTAS.find((v) => v === sp.v) ?? "inicio"} />;
}
