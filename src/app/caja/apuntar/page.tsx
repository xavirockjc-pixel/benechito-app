import { redirect } from "next/navigation";
import { apuntesPendientes, apuntesQueFaltan, loMasVendido, productosCuadre } from "@/lib/dominio/cuadrar-dia-datos";
import { cajasParaAgregar } from "../falto/cajas";
import Apuntar from "./Apuntar";

export const dynamic = "force-dynamic";

/** Con mucha gente: tachar lo que más se vende o dejarlo dicho, y agregarlo después a las ventas. */
export default async function ApuntarPage() {
  const cajas = await cajasParaAgregar(), abierta = cajas.find((c) => !c.cierre);
  if (!abierta) redirect("/caja");
  const base = await productosCuadre(), { productos, canon } = base;
  const [pend, top] = await Promise.all([apuntesPendientes(cajas), loMasVendido(productos, canon)]);
  const faltan = await apuntesQueFaltan(abierta.id, pend.de.get(abierta.id) ?? [], base);
  return <Apuntar caja={abierta.id} productos={productos} top={top} pendientes={faltan} />;
}
