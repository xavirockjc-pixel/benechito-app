import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { SECCIONES_PRODUCTO, normal } from "@/lib/dominio/secciones-local";
import { CATALOGO_LOCAL, vendeLaPagina } from "@/lib/dominio/catalogo-caja";
import { nombreCorto } from "@/lib/dominio/compras-local-datos";
import NuevoProductoCaja from "./NuevoProductoCaja";

export const dynamic = "force-dynamic";

export default async function NuevoProductoPage({ searchParams }: { searchParams: Promise<{ nombre?: string; seccion?: string }> }) {
  const sp = await searchParams;
  const prods = await prisma.producto.findMany({ where: CATALOGO_LOCAL, select: { nombre: true, formato: true, ocultoCaja: true, publicarTienda: true, tiendaPronto: true } });
  const nombres = (oculto: boolean) => prods.filter((p) => (p.ocultoCaja && !vendeLaPagina(p)) === oculto).map((p) => normal(nombreCorto(p.nombre, p.formato)));
  const nombre = (sp.nombre ?? "").trim().slice(0, 80);

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1>Producto nuevo</h1>
        <Link href="/caja" className="py-2 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Volver</Link>
      </div>
      <NuevoProductoCaja
        inicial={{ nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1), seccion: SECCIONES_PRODUCTO.some((s) => s.id === sp.seccion) ? sp.seccion! : "" }}
        existentes={nombres(false)} quitados={nombres(true)}
      />
    </div>
  );
}
