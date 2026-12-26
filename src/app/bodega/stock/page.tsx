import Link from "next/link";
import { ubicacionBodegaId } from "@/lib/dominio/ubicaciones";
import { productosBodega, saboresBodega, type ItemBodega } from "@/lib/dominio/bodega-datos";
import { enTexto, medida } from "@/lib/dominio/bodega-familias";
import { Foto, Listo, n0 } from "../Piezas";

export const dynamic = "force-dynamic";

/** Lo que hay en bodega ahora. Los sabores van en su propia sección. */
export default async function StockPage({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const { ok } = await searchParams;
  const bodegaId = await ubicacionBodegaId();
  if (!bodegaId) return null;
  const [items, { grupos }] = await Promise.all([productosBodega(bodegaId), saboresBodega(bodegaId)]);
  const enPack = items.filter((i) => i.porPack), unidad = items.filter((i) => !i.porPack && i.cantidad !== 0), sin = items.filter((i) => !i.porPack && i.cantidad === 0);
  const porSabor = grupos.map((g) => ({ n: g.nombre, f: g.familia, c: g.sabores.reduce((s, x) => s + x.cantidad + x.reserva, 0), o: g.porOrdenar })).filter((g) => g.c !== 0 || g.o !== 0);
  const fecha = new Date().toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" });
  const texto = [
    `*Stock de bodega*, ${fecha}`, "", ...[...enPack, ...unidad].filter((i) => i.cantidad > 0).map((i) => `${i.nombre}: ${n0(i.cantidad)} ${medida(i.porPack, i.cantidad)}`),
    ...(porSabor.length ? ["", "*Por sabor*", ...porSabor.map((g) => `${g.n}: ${enTexto(g.c)}${g.o ? `, y ${enTexto(g.o)} por ordenar` : ""}`)] : []),
  ].join("\n");

  return (
    <div>
      {ok && <Listo>{ok === "0" ? "Listo. Todo calzó." : ok === "nuevo" ? "Listo, producto agregado." : `Listo. ${ok === "1" ? "Se corrigió 1 cantidad" : `Se corrigieron ${ok} cantidades`}.`}</Listo>}
      <div className="flex items-center justify-between gap-3"><h1>Stock de bodega</h1><Link href="/bodega/contar" className="l-op grid place-items-center">Contar</Link></div>
      <Lista titulo="Bolsas y packs" items={enPack} />
      {porSabor.length > 0 && (
        <section className="l-carta mt-4"><h2 className="text-xl">Aparte, por sabor</h2>
          <ul className="divide-y divide-slate-200">{porSabor.map((g) => <li key={g.f}><Link href={`/bodega/por-sabor?f=${g.f}`} className="flex items-center justify-between gap-3 py-3"><b className="underline decoration-dotted underline-offset-4">{g.n}</b><span className="text-right leading-tight"><b className="block">{enTexto(g.c)}</b>{g.o > 0 && <span className="block text-sm text-slate-500">y {enTexto(g.o)} por ordenar</span>}</span></Link></li>)}</ul>
        </section>
      )}
      <Lista titulo="Por unidad" items={unidad} />
      {sin.length > 0 && <details className="l-mas l-carta mt-3"><summary>Sin stock ({sin.length})</summary><p className="mt-2 text-slate-500">{sin.map((i) => i.nombre).join(", ")}</p></details>}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <a href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer" className="l-g">Mandar por WhatsApp</a>
        <Link href="/bodega/nuevo-producto" className="l-g">Agregar producto</Link>
      </div>
    </div>
  );
}

function Lista({ titulo, items }: { titulo: string; items: ItemBodega[] }) {
  if (items.length === 0) return null;
  return (
    <section className="l-carta mt-4">
      <h2 className="text-xl">{titulo}</h2>
      <ul className="divide-y divide-slate-200">
        {items.map((i) => {
          const hoy = [i.entro ? `llegaron ${n0(i.entro)}` : "", i.salio ? `salieron ${n0(i.salio)}` : ""].filter(Boolean).join(" y ");
          return (
            <li key={i.id} className="flex items-center gap-3 py-3">
              <Foto nombre={i.nombre} url={i.fotoUrl} />
              <span className="min-w-0 flex-1 leading-tight"><b>{i.nombre}</b>{hoy && <><br /><span className="text-sm text-slate-500">Hoy {hoy}</span></>}</span>
              {i.cantidad <= 0 ? <span className="l-tag">No queda</span> : i.cantidad <= i.minimo && <span className="l-tag">Queda poco</span>}
              <b className={`l-num text-2xl ${i.cantidad < 0 ? "text-red-700" : ""}`}>{n0(i.cantidad)}</b>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
