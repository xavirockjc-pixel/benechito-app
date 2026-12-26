import Link from "next/link";
import { controlEntre, enBodega, inventarios, type FilaControl } from "@/lib/dominio/bodega-datos";
import { enTexto } from "@/lib/dominio/bodega-familias";
import { Listo, n0 } from "../Piezas";

export const dynamic = "force-dynamic";

const dia = (d: Date) => d.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" });
const corto = (d: Date) => d.toLocaleDateString("es-CL", { day: "numeric", month: "short" });

/** De un inventario al otro: qué se hizo, qué llegó, qué salió y en qué tramo no calza. Solo cantidades. */
export default async function ControlPage({ searchParams }: { searchParams: Promise<{ i?: string; ok?: string }> }) {
  const { i, ok } = await searchParams;
  const inv = await inventarios();
  // Recién hecho un inventario interesa el período que cerró; si no, lo que va desde el último.
  const n = Math.max(0, Math.min(inv.length - 1, i !== undefined ? Number(i) || 0 : ok && inv.length > 1 ? 1 : 0));
  const desde = inv[n], hasta = n > 0 ? inv[n - 1] : null;
  const filas = desde ? (await controlEntre(desde, hasta)).filter((f) => f.habia || f.hecho || f.hay || f.salio) : [];

  return (
    <div>
      {ok && <Listo>{inv.length > 1 ? "Inventario guardado. Así quedó." : "Primer inventario guardado. Desde aquí se empieza a cuadrar."}</Listo>}
      <div className="flex items-center justify-between gap-3"><h1>Control</h1><Link href="/bodega/contar?todo=1" className="l-op grid place-items-center">Hacer inventario</Link></div>
      {!desde ? (
        <div className="l-carta mt-4 space-y-2"><p className="text-lg font-bold">Falta el primer inventario.</p><p>Es el punto de partida: se cuenta todo una vez, y desde ahí se ve si calza lo que hace Producción con lo que llega, lo que sale y lo que queda.</p></div>
      ) : (
        <>
          {inv.length > 1 && (
            <nav aria-label="Período" className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
              {inv.map((x, k) => <Link key={x.id} href={`/bodega/control?i=${k}`} aria-current={k === n ? "page" : undefined} className={`l-sec grid place-items-center whitespace-nowrap ${k === n ? "!border-[#13293d] !bg-[#13293d] !text-white" : ""}`}>{k === 0 ? "Ahora" : `${corto(x.fecha)} al ${corto(inv[k - 1].fecha)}`}</Link>)}
            </nav>
          )}
          <p className="mt-3 text-slate-500">Desde el inventario del {dia(desde.fecha)}{hasta ? ` hasta el del ${dia(hasta.fecha)}` : ""}. Todo en unidades: una bolsa son 50.</p>
          {filas.map((f) => <Tarjeta key={f.id} f={f} cerrado={Boolean(hasta)} />)}
          {!hasta && <p className="mt-4 text-[15px] text-slate-500">Dentro de bodega, la diferencia aparece al contar. Con un inventario a la semana se encuentra más fácil.</p>}
        </>
      )}
    </div>
  );
}

function Tarjeta({ f, cerrado }: { f: FilaControl; cerrado: boolean }) {
  const detalle = [[f.ahora.surtidas, f.id === "postres" ? "en packs y sueltos" : "en bolsas surtidas o tradicional"], [f.ahora.selladas, "sellados por sabor"], [f.ahora.reserva, "de reserva"], [f.ahora.porOrdenar, "por ordenar"]].filter(([n]) => n).map(([n, t]) => `${n0(n as number)} ${t}`).join(", ");
  return (
    <section className="l-carta mt-4">
      <h2 className="text-2xl">{f.nombre}</h2>
      {(f.hecho || f.recibido || f.pendiente || f.pendienteAntes) !== 0 && <Tramo titulo="De Producción a bodega" dif={f.entrega} espera={f.pendiente > 0 && f.entrega === 0 ? `Faltan por recibir ${n0(f.pendiente)}` : ""} filas={[["Producción anotó", f.hecho], ["Bodega recibió", f.recibido], ...(f.pendienteAntes ? [["Venía de antes, por recibir", f.pendienteAntes] as Linea] : []), ...(f.pendiente ? [["Por recibir", f.pendiente] as Linea] : [])]} />}
      <Tramo titulo="Dentro de bodega" dif={f.bodega} espera={!cerrado && f.bodega === 0 ? "Falta contar" : ""} filas={[["Había", f.habia], ["Recibió", f.recibido, "+"], ...(f.otras ? [["Entró por otro lado o volvió", f.otras, "+"] as Linea] : []), ["Salió", f.salio, "−"], ["Debería haber", f.deberia, "", true], [cerrado ? "Se contó" : "Figura ahora", f.hay, "", true]]} />
      {detalle && <p className="mt-2 text-[15px] text-slate-500">{detalle}</p>}
      {f.ahora.porOrdenar >= 50 && !cerrado && <Link href={`/bodega/por-sabor?f=${f.id === "tuyyo" ? "tuyyo" : "leche"}`} className="mt-2 inline-block font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Faltan {enTexto(f.ahora.porOrdenar)} por ordenar</Link>}
      <p className="sr-only">En bodega: {n0(enBodega(f.ahora))}</p>
    </section>
  );
}
type Linea = [string, number, string?, boolean?];
function Tramo({ titulo, dif, espera, filas }: { titulo: string; dif: number; espera: string; filas: Linea[] }) {
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between gap-2"><h3 className="font-extrabold">{titulo}</h3><Marca dif={dif} espera={espera} /></div>
      <dl className="mt-1 divide-y divide-slate-200">{filas.map(([t, n, s, fuerte]) => <div key={t} className={`flex items-baseline justify-between gap-3 py-1.5 ${fuerte ? "font-extrabold" : ""}`}><dt>{t}</dt><dd className="l-num">{n && s ? s : ""}{n0(n)}</dd></div>)}</dl>
    </div>
  );
}
function Marca({ dif, espera }: { dif: number; espera: string }) {
  if (espera) return <span className="l-tag !bg-slate-200 !text-slate-700">{espera}</span>;
  if (dif === 0) return <span className="l-tag !bg-[#d5f0dd] !text-[#125c30]">Calza</span>;
  return <span className="l-tag">{dif < 0 ? `Faltan ${n0(-dif)}` : `Sobran ${n0(dif)}`}</span>;
}
