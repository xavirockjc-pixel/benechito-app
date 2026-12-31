import Link from "next/link";
import { hayCuenta } from "@/lib/dominio/pagar-pedido";
import { pedidosCentral, repartosAnotados, type PedidoCentral } from "@/lib/dominio/central-pedidos";
import { horaDe } from "@/lib/dominio/dias-pedido";
import { FERIADOS, ZONAS, diasDe, fechaEnPalabras, iso } from "@/lib/dominio/reparto-zona";
import { ERROR_COBRO, HECHO } from "@/app/caja/pedidos/datos";
import Pestanas from "../Pestanas";
import FichaCentral from "../FichaCentral";

export const dynamic = "force-dynamic";

type Evento = { id: string; reparto: boolean; cuando: string; nombre: string; pide: string; falta: string; orden: number };
const deISO = (f: string) => new Date(`${f}T12:00:00`);
const Mayus = ({ children }: { children: string }) => <>{children[0].toUpperCase() + children.slice(1)}</>;

/** Retiros y repartos por día. Los que no tienen día van arriba: son los que se pueden perder. */
export default async function Calendario({ searchParams }: { searchParams: Promise<{ mes?: string; dia?: string; error?: string; hecho?: string }> }) {
  const [sp, pedidos, anotados, cuenta] = await Promise.all([searchParams, pedidosCentral(), repartosAnotados(), hayCuenta()]);
  const hoy = iso(new Date()), sinDia = pedidos.filter((p) => p.sinDia), atrasados = pedidos.filter((p) => p.atrasado);
  const evento = (p: PedidoCentral): Evento => ({
    id: p.id, reparto: p.reparto, nombre: p.nombre, pide: p.pide.join(", "), falta: p.faltas.map((f) => f.texto).join(". "), orden: p.fechaAgenda?.getTime() ?? 0,
    cuando: p.reparto ? `Reparto${p.sector ? ` en ${p.sector}` : ""}` : p.fechaAgenda ? `Retira a las ${horaDe(p.fechaAgenda)}` : "Retira cuando esté listo",
  });
  const porDia = new Map<string, Evento[]>();
  const poner = (f: string, e: Evento) => porDia.set(f, [...(porDia.get(f) ?? []), e]);
  // Un retiro sin día es para hoy; los atrasados y los que esperan día van aparte.
  for (const p of pedidos) if (!p.sinDia && !p.atrasado) poner(p.fechaAgenda ? iso(p.fechaAgenda) : hoy, evento(p));
  for (const r of anotados) poner(iso(r.fecha), { id: r.id, reparto: true, nombre: r.cliente ?? "Cliente", pide: r.pedido, falta: "", orden: r.fecha.getTime(), cuando: `Reparto${r.sector ? ` en ${r.sector}` : ""}, anotado por el vendedor` });
  for (const l of porDia.values()) l.sort((a, b) => a.orden - b.orden);

  const mes = /^\d{4}-\d{2}$/.test(sp.mes ?? "") ? sp.mes! : null, dia = /^\d{4}-\d{2}-\d{2}$/.test(sp.dia ?? "") ? sp.dia! : null;
  const semana = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return iso(d); });
  const despues = [...porDia.keys()].filter((f) => f > semana[6]).sort();
  const rutasDe = (f: string) => (FERIADOS.includes(f.slice(5)) ? [] : ZONAS.filter((z) => diasDe(z)?.includes(deISO(f).getDay())));
  const pildora = (on: boolean) => `rounded-full border-2 px-4 py-1.5 font-extrabold ${on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-800"}`;

  const verDia = (f: string, vacio = true) => {
    const l = porDia.get(f) ?? [], rutas = rutasDe(f);
    if (l.length === 0 && (!vacio || rutas.length === 0)) return null;
    return (
      <section key={f} aria-label={fechaEnPalabras(f)}>
        <h2 className="mb-2 text-lg font-extrabold text-slate-900">{f === hoy ? "Hoy, " : ""}{f === hoy ? fechaEnPalabras(f) : <Mayus>{fechaEnPalabras(f)}</Mayus>}</h2>
        {l.length === 0 ? <p className="rounded-2xl border-2 border-dashed border-slate-300 px-4 py-3 text-slate-500">Reparto en {rutas.join(" y ")}. Todavía sin pedidos.</p> : (
          <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            {l.map((e) => (
              <li key={e.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                <span aria-hidden className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-xl ${e.reparto ? "bg-[#d3e9fa]" : "bg-[#ffe2bd]"}`}>{e.reparto ? "🚚" : "🏪"}</span>
                <span className="min-w-0 leading-snug">
                  <span className="block text-[15px] font-bold text-slate-600">{e.cuando}</span>
                  <b className="block text-lg text-slate-900">{e.nombre}</b>
                  <span className="block text-[15px] text-slate-500">{e.pide}</span>
                  {e.falta && <b className="block text-[15px] text-[#8a4a00]">{e.falta}</b>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Pestanas activa="calendario" />
      <h1 className="text-2xl font-extrabold text-slate-900">Calendario</h1>
      {sp.hecho && HECHO[sp.hecho] && <p role="status" className="rounded-2xl bg-[#dff4e6] px-4 py-3 font-bold text-[#125c30]">{HECHO[sp.hecho]}</p>}
      {sp.error && <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 font-bold text-red-800">{ERROR_COBRO[sp.error] ?? "No se pudo. Inténtalo de nuevo."}</p>}
      <nav className="flex gap-2" aria-label="Vista">
        <Link href="/admin/pedidos-online/calendario" className={pildora(!mes)}>Semana</Link>
        <Link href={`/admin/pedidos-online/calendario?mes=${hoy.slice(0, 7)}`} className={pildora(Boolean(mes))}>Mes</Link>
      </nav>
      {[{ l: sinDia, uno: "1 pedido sin día", varios: "pedidos sin día" }, { l: atrasados, uno: "1 pedido que ya pasó su día", varios: "pedidos que ya pasaron su día" }].map((g) => g.l.length > 0 && (
        <details key={g.uno} className="rounded-2xl bg-[#ffe2bd] text-[#5a3000]">
          <summary className="cursor-pointer list-none px-4 py-3 [&::-webkit-details-marker]:hidden"><b className="block">{g.l.length === 1 ? g.uno : `${g.l.length} ${g.varios}`}</b>{g.l.map((p) => p.nombre).slice(0, 4).join(", ")}{g.l.length > 4 && ` y ${g.l.length - 4} más`}. Toca para verlos.</summary>
          <ul className="mx-2 mb-2 divide-y divide-slate-200 rounded-xl bg-white p-3">{g.l.map((p) => <FichaCentral key={p.id} p={p} cuenta={cuenta} volver="/admin/pedidos-online/calendario" />)}</ul>
        </details>
      ))}
      {mes ? <><Mes mes={mes} hoy={hoy} dia={dia} porDia={porDia} />{dia && ((porDia.get(dia) ?? []).length > 0 || rutasDe(dia).length > 0 ? verDia(dia) : <p className="text-center text-slate-500">Ese día no hay nada.</p>)}</>
        : <>{semana.map((f) => verDia(f))}{despues.length > 0 && <><p className="pt-2 text-center font-bold text-slate-500">Más adelante</p>{despues.map((f) => verDia(f, false))}</>}</>}
    </div>
  );
}

function Mes({ mes, hoy, dia, porDia }: { mes: string; hoy: string; dia: string | null; porDia: Map<string, Evento[]> }) {
  const [a, m] = mes.split("-").map(Number), vacios = (new Date(a, m - 1, 1).getDay() + 6) % 7, dias = new Date(a, m, 0).getDate();
  const otro = (n: number) => `/admin/pedidos-online/calendario?mes=${iso(new Date(a, m - 1 + n, 1)).slice(0, 7)}`, flecha = "grid h-11 w-11 place-items-center rounded-xl bg-slate-100 text-lg font-extrabold text-slate-800";
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-3 text-slate-900 shadow-sm">
      <div className="mb-2 flex items-center justify-between"><Link href={otro(-1)} aria-label="Mes anterior" className={flecha}>‹</Link><b className="text-lg"><Mayus>{new Date(a, m - 1, 1).toLocaleDateString("es-CL", { month: "long", year: "numeric" })}</Mayus></b><Link href={otro(1)} aria-label="Mes siguiente" className={flecha}>›</Link></div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => <span key={i} className="text-sm font-bold text-slate-500">{d}</span>)}
        {Array.from({ length: vacios }, (_, i) => <span key={`v${i}`} />)}
        {Array.from({ length: dias }, (_, i) => {
          const f = `${mes}-${String(i + 1).padStart(2, "0")}`, l = porDia.get(f) ?? [], ret = l.filter((e) => !e.reparto).length, rep = l.length - ret;
          return (
            <Link key={f} href={`/admin/pedidos-online/calendario?mes=${mes}&dia=${f}`} scroll={false} aria-label={`${fechaEnPalabras(f)}: ${ret} retiros y ${rep} repartos`} className={`flex min-h-14 flex-col items-center gap-0.5 rounded-xl border-2 pt-1 ${f === dia ? "border-[#1479c4] bg-[#e2f1fc]" : f === hoy ? "border-slate-900" : "border-transparent bg-slate-50"}`}>
              <span className={`font-bold ${f < hoy ? "text-slate-400" : ""}`}>{i + 1}</span>
              <span className="flex gap-0.5 text-[11px] font-extrabold leading-4">{ret > 0 && <span className="rounded bg-[#ffd9a8] px-1 text-[#6b3a00]">{ret}</span>}{rep > 0 && <span className="rounded bg-[#bfe0f8] px-1 text-[#0d4f84]">{rep}</span>}</span>
            </Link>
          );
        })}
      </div>
      <p className="mt-3 flex justify-center gap-4 text-sm text-slate-600"><span><span className="mr-1 inline-block h-3 w-3 rounded bg-[#ffd9a8]" />Retiros</span><span><span className="mr-1 inline-block h-3 w-3 rounded bg-[#bfe0f8]" />Repartos</span></p>
    </section>
  );
}
