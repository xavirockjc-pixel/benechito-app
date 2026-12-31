import Link from "next/link";
import AvisoNuevosPedidos from "@/app/_shared/AvisoNuevosPedidos";
import { hayCuenta } from "@/lib/dominio/pagar-pedido";
import { pedidosCentral, type Seccion } from "@/lib/dominio/central-pedidos";
import { ERROR_COBRO, HECHO } from "@/app/caja/pedidos/datos";
import ResumenSectores from "@/app/_shared/ResumenSectores";
import { resumenSectores } from "@/lib/dominio/resumen-sectores";
import Pestanas from "./Pestanas";
import FichaCentral from "./FichaCentral";

export const dynamic = "force-dynamic";

const SECCIONES: { id: Seccion; titulo: string; nota: string }[] = [
  { id: "local", titulo: "Local", nota: "Los que vienen a retirar" },
  { id: "vendedor", titulo: "Vendedor", nota: "Los que van con reparto" },
];

/** La central: todos los pedidos abiertos, separados en local y vendedor, con lo que le falta a cada uno. */
export default async function PedidosOnline({ searchParams }: { searchParams: Promise<{ ver?: string; error?: string; hecho?: string; avisados?: string }> }) {
  const [sp, pedidos, cuenta, sectores] = await Promise.all([searchParams, pedidosCentral(), hayCuenta(), resumenSectores()]);
  const rutas = sectores.filter((s) => s.reparto && s.clientes.some((c) => c.tel));
  const ver = SECCIONES.find((s) => s.id === sp.ver)?.id ?? null, de = (s: Seccion) => pedidos.filter((p) => p.seccion === s);
  const nuevos = pedidos.filter((p) => p.nuevo), nl = nuevos.filter((p) => p.seccion === "local").length, nv = nuevos.length - nl;
  // Primero lo que alguien tiene que confirmar; después, por día.
  const orden = (a: (typeof pedidos)[number], b: (typeof pedidos)[number]) => Number(b.nuevo) - Number(a.nuevo) || (a.fechaAgenda ?? a.createdAt).getTime() - (b.fechaAgenda ?? b.createdAt).getTime();
  const pildora = (on: boolean) => `rounded-full border-2 px-4 py-1.5 font-extrabold ${on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-800"}`;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Pestanas activa="pagina" />
      <h1 className="text-2xl font-extrabold text-slate-900">Pedidos</h1>
      <AvisoNuevosPedidos count={pedidos.length} etiqueta="pedido" />
      {sp.hecho && HECHO[sp.hecho] && <p role="status" className="rounded-2xl bg-[#dff4e6] px-4 py-3 font-bold text-[#125c30]">{HECHO[sp.hecho]}</p>}
      {sp.avisados && <p role="status" className="rounded-2xl bg-[#dff4e6] px-4 py-3 font-bold text-[#125c30]">{Number(sp.avisados) === 1 ? "Le avisamos a 1 cliente." : `Les avisamos a ${Number(sp.avisados) || 0} clientes.`}</p>}
      {sp.error && <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 font-bold text-red-800">{ERROR_COBRO[sp.error] ?? "No se pudo. Inténtalo de nuevo."}</p>}
      {nuevos.length > 0 && (
        <p className="rounded-2xl bg-[#ffe2bd] px-4 py-3 text-[#5a3000]">
          <b className="block">{nuevos.length === 1 ? "1 espera que alguien lo confirme" : `${nuevos.length} esperan que alguien los confirme`}</b>
          {[nl && `${nl} en el local`, nv && `${nv} del vendedor`].filter(Boolean).join(" y ")}.
        </p>
      )}
      {pedidos.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-500">No hay pedidos pendientes.</p>
      ) : (
        <>
          <nav className="flex flex-wrap gap-2" aria-label="Sección">
            <Link href="/admin/pedidos-online" className={pildora(!ver)}>Todos {pedidos.length}</Link>
            {SECCIONES.map((s) => <Link key={s.id} href={`/admin/pedidos-online?ver=${s.id}`} className={pildora(ver === s.id)}>{s.titulo} {de(s.id).length}</Link>)}
          </nav>
          {SECCIONES.filter((s) => (!ver || ver === s.id) && de(s.id).length > 0).map((s) => (
            <section key={s.id} aria-label={s.titulo}>
              <h2 className="mb-2 text-lg font-extrabold text-slate-900">{s.titulo} <span className="text-[15px] font-normal text-slate-500">{s.nota}</span></h2>
              <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm">{de(s.id).sort(orden).map((p) => <FichaCentral key={p.id} p={p} cuenta={cuenta} volver="/admin/pedidos-online" />)}</ul>
            </section>
          ))}
          <p className="text-center text-[15px] text-slate-500">Toca un pedido para ver su teléfono, su mapa y su total.</p>
          {rutas.length > 0 && (
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center justify-center font-bold text-[#0f5f9c] underline">Avisar el día a varios de un sector</summary>
              <div className="mt-2"><ResumenSectores sectores={rutas} volver="/admin/pedidos-online" /></div>
            </details>
          )}
        </>
      )}
    </div>
  );
}
