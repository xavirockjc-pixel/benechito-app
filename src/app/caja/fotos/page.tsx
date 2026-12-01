import Link from "next/link";
import { prisma } from "@/lib/prisma";
import SubirFoto from "@/app/admin/productos/SubirFoto";

export const dynamic = "force-dynamic";

/**
 * Pantalla súper simple para ponerle una foto a cada producto.
 * La foto se ve luego en "vendido por producto" y en el historial de ventas de la caja.
 * Usa el mismo SubirFoto del panel (cámara o galería, se comprime en el celular).
 */
export default async function FotosProductosPage() {
  const productos = await prisma.producto.findMany({
    where: { activo: true, seccion: { not: "ruta" } },
    orderBy: { nombre: "asc" },
    select: { id: true, nombre: true, fotoUrl: true, formato: true },
  });
  const conFoto = productos.filter((p) => p.fotoUrl).length;

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/caja" className="text-sm font-semibold text-[#0f7a44]">← Volver a la caja</Link>
      <h1 className="mt-1 text-xl font-extrabold text-slate-900">📷 Fotos de productos</h1>
      <p className="mt-1 text-sm text-slate-500">
        Tómale una foto a cada producto. Se verá en <b>“vendido por producto”</b> y en el <b>historial de ventas</b>.
      </p>

      <div className="mt-3 inline-block rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-600">
        {conFoto}/{productos.length} con foto
      </div>

      {productos.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
          No hay productos todavía.
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {productos.map((p) => (
            <div key={p.id} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <SubirFoto id={p.id} fotoUrl={p.fotoUrl} nombre={p.nombre} />
              <p className="mt-2 truncate text-sm font-bold text-slate-900">{p.nombre}</p>
              {p.formato && <p className="truncate text-[11px] text-slate-400">{p.formato}</p>}
            </div>
          ))}
        </div>
      )}

      <p className="mt-4 text-[11px] text-slate-400">💡 La foto se guarda sola apenas la eliges. Puedes cambiarla cuando quieras.</p>
    </div>
  );
}
