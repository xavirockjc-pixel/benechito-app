import Link from "next/link";
import { controlProduccion, hoyDesde } from "@/lib/dominio/bodega-datos";
import { n0 } from "../Piezas";

export const dynamic = "force-dynamic";

const PERIODOS = [{ id: "hoy", nombre: "Hoy", dias: 0 }, { id: "semana", nombre: "7 días", dias: 6 }, { id: "mes", nombre: "30 días", dias: 29 }];

/** Lo que hizo Producción contra lo que hay y lo que salió, todo en helados. */
export default async function ControlPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { p } = await searchParams;
  const per = PERIODOS.find((x) => x.id === p) ?? PERIODOS[1];
  const desde = hoyDesde(); desde.setDate(desde.getDate() - per.dias);
  const filas = await controlProduccion(desde);
  return (
    <div>
      <h1>Control con Producción</h1>
      <p className="mt-1 text-slate-500">Todo contado en unidades: una bolsa son 50 y un pack de postres 16.</p>
      <nav aria-label="Período" className="mt-3 flex gap-2">
        {PERIODOS.map((x) => <Link key={x.id} href={`/bodega/control?p=${x.id}`} aria-current={x.id === per.id ? "page" : undefined} className={`l-sec grid place-items-center ${x.id === per.id ? "!border-[#13293d] !bg-[#13293d] !text-white" : ""}`}>{x.nombre}</Link>)}
      </nav>
      {filas.map((f) => (
        <section key={f.id} className="l-carta mt-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl">{f.nombre}</h2>
            {f.diferencia === 0 ? <span className="l-tag !bg-[#d5f0dd] !text-[#125c30]">Calza</span> : <span className="l-tag">{f.diferencia < 0 ? `Faltaron ${n0(-f.diferencia)}` : `Sobraron ${n0(f.diferencia)}`}</span>}
          </div>
          <dl className="mt-2 divide-y divide-slate-200 text-[17px]">
            <Linea t={per.id === "hoy" ? "Había al partir el día" : "Había al partir"} n={f.habia} />
            <Linea t="Hizo Producción" n={f.hecho} s="+" />
            {f.otras !== 0 && <Linea t="Entró por otro lado o volvió" n={f.otras} s="+" />}
            <Linea t="Salió de bodega" n={f.salio} s="−" />
            <Linea t="Debería haber" n={f.deberia} fuerte />
            <Linea t="Hay" n={f.hay} fuerte />
          </dl>
          <p className="mt-2 text-[15px] text-slate-500">{[f.bolsas ? `${n0(f.bolsas)} en ${f.id === "postres" ? "packs y sueltos" : "bolsas"}` : "", f.porSabor ? `${n0(f.porSabor)} por sabor` : "", f.porRecibir ? `${n0(f.porRecibir)} por recibir` : ""].filter(Boolean).join(", ")}</p>
        </section>
      ))}
      <p className="mt-4 text-[15px] text-slate-500">Lo que falta o sobra aparece cuando alguien cuenta y corrige. Para saber si calza hoy, <Link href="/bodega/contar" className="font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">cuenta la bodega</Link>.</p>
    </div>
  );
}
function Linea({ t, n, s = "", fuerte = false }: { t: string; n: number; s?: string; fuerte?: boolean }) {
  return <div className={`flex items-baseline justify-between gap-3 py-2 ${fuerte ? "font-extrabold" : ""}`}><dt>{t}</dt><dd className={`l-num ${fuerte ? "text-xl" : ""}`}>{n && s ? s : ""}{n0(n)}</dd></div>;
}
