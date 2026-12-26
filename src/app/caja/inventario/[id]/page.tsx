import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { nombreCorto } from "@/lib/dominio/compras-local-datos";
import { CATALOGO_LOCAL, esPropioDelLocal, preciosEditables, vendeLaPagina } from "@/lib/dominio/catalogo-caja";
import { fotoDeCaja, fotoProducto } from "@/lib/dominio/fotos-producto";
import { seccionDe } from "@/lib/dominio/secciones-local";
import EditarProducto from "./EditarProducto";

export const dynamic = "force-dynamic";

/** Cambiar un producto desde la Caja. Lo propio del local, entero; lo de la fábrica y la página, solo su foto y su sección en la Caja. */
export default async function EditarProductoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await prisma.producto.findFirst({ where: { AND: [CATALOGO_LOCAL, { id, seccion: { not: "promo" } }] } });
  if (!p) notFound();
  const sala = (await prisma.ubicacion.findFirst({ where: { tipo: "sala" } })) ?? (await prisma.ubicacion.findFirst());
  const [filas, stock, ultimo] = await Promise.all([
    prisma.precioProducto.findMany({ where: { productoId: id }, include: { lista: { select: { canal: true } } } }),
    sala ? prisma.stock.findUnique({ where: { productoId_ubicacionId: { productoId: id, ubicacionId: sala.id } } }) : null,
    prisma.auditoria.findFirst({ where: { entidad: "Producto", entidadId: id, accion: "cambiar_en_caja" }, orderBy: { createdAt: "desc" }, include: { usuario: { select: { nombre: true } } } }),
  ]);
  const seccion = seccionDe(p);

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1>Cambiar producto</h1>
        <Link href={`/caja/inventario?seccion=${seccion}`} className="py-2 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Volver</Link>
      </div>
      <EditarProducto
        id={p.id} nombre={p.nombre} corto={nombreCorto(p.nombre, p.formato)} formato={p.formato ?? ""} seccion={seccion} hay={stock?.cantidad ?? 0}
        precios={preciosEditables(filas)} foto={fotoProducto(p.nombre, fotoDeCaja(p))}
        propio={esPropioDelLocal(p)} enPagina={vendeLaPagina(p)}
      />
      {ultimo && <p className="text-center text-sm text-slate-500">Último cambio: {ultimo.createdAt.toLocaleDateString("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "long" })}{ultimo.usuario ? `, ${ultimo.usuario.nombre}` : ""}</p>}
    </div>
  );
}
