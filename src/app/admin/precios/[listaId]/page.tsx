import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { canalLabel } from "@/lib/dominio/precios";
import { actualizarLista, eliminarLista } from "../actions";
import EditorEscala from "../EditorEscala";

const canalesEdit = ["sala", "caja", "web", "reparto", "negocio", "punto", "revendedor", "distribuidor", "supermercado"];

export const dynamic = "force-dynamic";

const lineaLabel: Record<string, string> = {
  trufa: "Trufas",
  cuchufli: "Cuchuflís",
  helado: "Helados",
  proteico: "Proteicos",
};

export default async function EditarListaPage({
  params,
}: {
  params: Promise<{ listaId: string }>;
}) {
  const { listaId } = await params;

  const lista = await prisma.listaPrecio.findUnique({ where: { id: listaId } });
  if (!lista) notFound();

  const [productos, precios, tramos] = await Promise.all([
    prisma.producto.findMany({
      where: { activo: true },
      orderBy: [{ linea: "asc" }, { nombre: "asc" }],
    }),
    prisma.precioProducto.findMany({ where: { listaId, cantidadMinima: 1 } }),
    prisma.precioProducto.findMany({
      where: { listaId, cantidadMinima: { gt: 1 } },
      include: { producto: { select: { nombre: true } } },
      orderBy: [{ productoId: "asc" }, { cantidadMinima: "asc" }],
    }),
  ]);

  // productoId -> precio base actual
  const precioDe = new Map(precios.map((p) => [p.productoId, p.precio.toString()]));

  // productoId -> tramos por cantidad (ordenados por cantidad), para mostrar la escala
  const tramosByProd = new Map<string, typeof tramos>();
  for (const t of tramos) {
    const arr = tramosByProd.get(t.productoId) ?? [];
    arr.push(t);
    tramosByProd.set(t.productoId, arr);
  }

  const porLinea = productos.reduce<Record<string, typeof productos>>((acc, p) => {
    (acc[p.linea] ??= []).push(p);
    return acc;
  }, {});

  return (
    <div>
      <Link href="/admin/precios" className="text-sm font-semibold text-naranja">
        ← Listas de precios
      </Link>
      <h1 className="mt-2 text-2xl font-extrabold text-navy">{lista.nombre}</h1>
      <p className="mt-1 text-sm text-choco-2">
        Canal: {canalLabel[lista.canal] ?? lista.canal}. Deja en blanco (o 0) un producto para que
        <strong> no esté disponible</strong> en esta lista.
      </p>

      {lista.canal === "caja" && <p className="mt-2 text-sm font-semibold text-navy">Vale solo en la Caja del local y no cambia la página. Desde la cantidad que no pongas aquí, sigue el precio de Sala de Ventas.</p>}

      {/* Editar / eliminar la lista */}
      <details className="mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-crema-2">
        <summary className="cursor-pointer text-sm font-bold text-navy">⚙️ Editar o eliminar esta lista</summary>
        <form action={actualizarLista} className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
          <input type="hidden" name="id" value={lista.id} />
          <label className="text-sm font-bold text-navy">Nombre
            <input name="nombre" defaultValue={lista.nombre} className="mt-1 w-full rounded-xl border border-crema-2 bg-crema/40 px-3 py-2 font-normal text-choco outline-none focus:border-naranja" />
          </label>
          <label className="text-sm font-bold text-navy">Canal
            <select name="canal" defaultValue={lista.canal} className="mt-1 w-full rounded-xl border border-crema-2 bg-crema/40 px-3 py-2 font-normal text-choco outline-none focus:border-naranja">
              {canalesEdit.map((c) => <option key={c} value={c}>{canalLabel[c] ?? c}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm font-semibold text-navy">
            <input type="checkbox" name="activo" value="si" defaultChecked={lista.activo} className="h-5 w-5 accent-naranja" /> Activa
          </label>
          <button className="rounded-full bg-navy px-4 py-2 text-sm font-bold text-white transition hover:bg-navy-2">Guardar</button>
        </form>
        <form action={eliminarLista} className="mt-3">
          <input type="hidden" name="id" value={lista.id} />
          <button className="text-sm font-semibold text-rojo/80 hover:text-rojo">Eliminar esta lista</button>
        </form>
      </details>


      {/* Escala por producto (base + tramos por cantidad), todo editable de una vez */}
      <section className="mt-10 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-crema-2">
        <h2 className="text-lg font-extrabold text-navy">📦 Precio por cantidad (escala por producto)</h2>
        <p className="mt-1 text-sm text-choco-2">
          El precio base (1 u) y los tramos por cantidad, <strong>solo para esta lista/canal</strong>. Carga toda la escala
          de un producto y guarda de una vez. Se aplica solo según cuánto lleve el cliente, y te muestra el total por tramo.
          <br />Ej: base $300 → desde 100: $290 → desde 300: $280 → desde 1.000: $230.
        </p>

        <div className="mt-4 space-y-5">
          {Object.entries(porLinea).map(([linea, items]) => (
            <div key={linea}>
              <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-choco-2">{lineaLabel[linea] ?? linea}</h3>
              <div className="space-y-3">
                {items.map((p) => (
                  <EditorEscala
                    key={p.id}
                    listaId={lista.id}
                    productoId={p.id}
                    nombre={p.nombre}
                    formato={p.formato}
                    base={precioDe.get(p.id) ?? ""}
                    tramos={(tramosByProd.get(p.id) ?? []).map((t) => ({ cantidadMinima: t.cantidadMinima, precio: t.precio.toString() }))}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
