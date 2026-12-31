import { prisma } from "@/lib/prisma";
import { inicioDelDia } from "@/lib/dominio/empresa";
import { fmtCLP } from "@/lib/dominio/pedidos";
import CapturaPedido from "../pedidos/CapturaPedido";
import VentaDictada from "../pedidos/VentaDictada";
import ResumenSectores from "@/app/_shared/ResumenSectores";
import { resumenSectores } from "@/lib/dominio/resumen-sectores";
import { contacto, mapaDe, pedidosDelVendedor, tituloDia } from "@/lib/dominio/pedidos-vendedor";
import { iso } from "@/lib/dominio/reparto-zona";
import { ERROR_COBRO, HECHO } from "@/app/caja/pedidos/datos";
import Ficha from "./Ficha";
import FichaAnotado, { type Anotado } from "./FichaAnotado";
import "./pedidos.css";

export const dynamic = "force-dynamic";

// Pedidos online: pantalla única del vendedor para los pedidos con reparto que llegan por la
// página y los que se anotan de WhatsApp. Primero lo que falta confirmar y lo que no tiene día;
// después, lo que hay que llevar cada día. El retiro y la moto los ve el local.

const VOLVER = "/vendedor/pedidos-online";
const fmtHora = (d: Date) => new Date(d).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false });

export default async function PedidosOnline({ searchParams }: { searchParams: Promise<{ venta?: string; avisados?: string; error?: string; hecho?: string }> }) {
  const { venta, avisados, error, hecho } = await searchParams;
  const hace7 = new Date(); hace7.setDate(hace7.getDate() - 7); hace7.setHours(0, 0, 0, 0);

  const [{ pedidos, hayCuenta }, sectores, reparto, repEntregado, webEntregado, negocios, entregadosHoy] = await Promise.all([
    pedidosDelVendedor(),
    resumenSectores(),
    prisma.pedidoReparto.findMany({ where: { estado: { in: ["pendiente", "en_ruta"] } }, orderBy: [{ fecha: "asc" }, { orden: "asc" }], take: 200 }),
    prisma.pedidoReparto.findMany({ where: { estado: "entregado", entregadoEn: { gte: hace7 } }, orderBy: { entregadoEn: "desc" }, take: 100 }),
    prisma.pedido.findMany({
      where: { destino: "reparto", estado: { in: ["entregado", "finalizado"] }, createdAt: { gte: hace7 } },
      orderBy: { createdAt: "desc" }, take: 100,
      include: { negocio: { select: { nombreNegocio: true } }, items: { include: { producto: { select: { nombre: true } } } } },
    }),
    prisma.negocio.findMany({ select: { nombreNegocio: true, nombreContacto: true }, take: 500 }),
    inicioDelDia().then((hoy) => prisma.pedidoReparto.count({ where: { estado: "entregado", entregadoEn: { gte: hoy } } })),
  ]);
  const clientes = [...new Set(negocios.map((n) => n.nombreNegocio || n.nombreContacto).filter((x): x is string => !!x))].sort();
  const hoy = iso(new Date());

  const anotados: Anotado[] = reparto.map((p) => {
    const dia = iso(p.fecha);
    return {
      id: p.id, cliente: p.cliente || "Cliente", pedido: p.pedido, monto: Number(p.monto ?? 0), pagado: p.estadoPago === "pagado", dia, atrasado: dia < hoy,
      sector: p.sector, direccion: p.direccion, contacto: contacto(p.telefono), mapa: p.lat == null && p.mapsUrl ? p.mapsUrl : mapaDe({ lat: p.lat, lng: p.lng, direccion: p.direccion, comuna: p.sector }),
    };
  });
  // El último que llegó va arriba: es el que acaba de sonar.
  const porConfirmar = pedidos.filter((p) => p.grupo === "confirmar").reverse(), sinDia = pedidos.filter((p) => p.grupo === "sinDia"), conDia = pedidos.filter((p) => p.grupo === "dia");
  const atrasados = { web: conDia.filter((p) => p.atrasado), mano: anotados.filter((p) => p.atrasado) };
  const dias = [...new Set([...conDia.filter((p) => !p.atrasado).map((p) => p.dia!), ...anotados.filter((p) => !p.atrasado).map((p) => p.dia)])].sort();
  const total = pedidos.length + anotados.length;
  const sectoresReparto = sectores.filter((s) => s.reparto);

  // ----- Entregados (últimos 7 días) -----
  type Ent = { key: string; cliente: string; detalle: string; monto: number; cobrado: boolean; cuando: Date };
  const entregados: Ent[] = [
    ...repEntregado.map((p) => ({ key: `re-${p.id}`, cliente: p.cliente || "Cliente", detalle: p.pedido, monto: Number(p.monto ?? 0), cobrado: p.estadoPago === "pagado", cuando: p.entregadoEn ?? p.fecha })),
    ...webEntregado.map((p) => ({ key: `we-${p.id}`, cliente: p.negocio?.nombreNegocio ?? "Cliente", detalle: p.items.map((it) => `${it.cantidad}x ${it.producto.nombre}`).join(", ") || "Pedido web", monto: p.items.reduce((s, it) => s + Number(it.precioUnit) * it.cantidad, 0), cobrado: p.pagado, cuando: p.createdAt })),
  ].sort((a, b) => new Date(b.cuando).getTime() - new Date(a.cuando).getTime());
  const vendido7 = entregados.reduce((s, f) => s + f.monto, 0);
  const porCobrar7 = entregados.filter((f) => !f.cobrado).reduce((s, f) => s + f.monto, 0);

  const aviso = (texto: string, ok = true) => <p role={ok ? "status" : "alert"} className={`rounded-2xl px-4 py-3 font-bold ${ok ? "bg-[#dff4e6] text-[#125c30]" : "bg-red-50 text-red-800"}`}>{texto}</p>;
  const grupo = (titulo: string, n: number, hijos: React.ReactNode, pie?: string) => n > 0 && (
    <section key={titulo} aria-label={titulo}>
      <h2 className="mb-2 text-lg font-extrabold text-(--v-tinta)">{titulo} <span className="text-(--v-suave)">{n}</span></h2>
      {pie && <p className="-mt-1.5 mb-2 text-[15px] text-(--v-suave)">{pie}</p>}
      <ul className="space-y-3">{hijos}</ul>
    </section>
  );
  const fichas = (lista: typeof pedidos) => lista.map((p) => <Ficha key={`${p.id}-${p.estado}-${p.dia}`} p={p} hayCuenta={hayCuenta} volver={VOLVER} />);
  const aMano = (lista: Anotado[]) => lista.map((p) => <FichaAnotado key={`${p.id}-${p.dia}`} p={p} />);
  const plegable = "rounded-[18px] border border-(--v-borde) bg-(--v-carta)";
  const titulo = "flex min-h-12 cursor-pointer list-none items-center px-4 font-extrabold [&::-webkit-details-marker]:hidden";

  return (
    <div className="pedidos-vend mx-auto max-w-lg space-y-5">
      <h1 className="text-[27px] font-extrabold leading-tight text-(--v-tinta)">Pedidos online</h1>

      {venta && aviso("Venta registrada.")}
      {hecho && HECHO[hecho] && aviso(HECHO[hecho])}
      {avisados && aviso(Number(avisados) === 1 ? "Le avisamos a 1 cliente." : `Les avisamos a ${Number(avisados) || 0} clientes.`)}
      {error && aviso(ERROR_COBRO[error] ?? "No se pudo. Inténtalo de nuevo.", false)}

      {total === 0 && <p className="rounded-[18px] border-2 border-dashed border-(--v-control) p-8 text-center font-bold text-(--v-suave)">No hay pedidos por entregar.</p>}
      {grupo("Por confirmar", porConfirmar.length, fichas(porConfirmar))}
      {grupo("Falta ponerles día", sinDia.length, fichas(sinDia))}
      {grupo("Atrasados", atrasados.web.length + atrasados.mano.length, <>{fichas(atrasados.web)}{aMano(atrasados.mano)}</>, "Su día ya pasó. Márcalos entregados o cámbiales el día.")}
      {dias.map((d) => {
        const web = conDia.filter((p) => p.dia === d), mano = anotados.filter((p) => p.dia === d);
        return grupo(tituloDia(d), web.length + mano.length, <>{fichas(web)}{aMano(mano)}</>);
      })}

      {sectoresReparto.length > 0 && (
        <details className={plegable}>
          <summary className={`${titulo} text-(--v-enlace)`}>Avisarle a todo un sector qué día van</summary>
          <div className="border-t border-(--v-borde) p-2"><ResumenSectores sectores={sectoresReparto} volver={VOLVER} /></div>
        </details>
      )}

      {/* Anotar un pedido nuevo (pegar WhatsApp o dictar) */}
      <details className={plegable}>
        <summary className={`${titulo} text-(--v-enlace)`}>Anotar un pedido nuevo</summary>
        <div className="space-y-3 border-t border-(--v-borde) p-4">
          <CapturaPedido clientes={clientes} />
          <VentaDictada clientes={clientes} />
        </div>
      </details>

      {/* Entregados (últimos 7 días) */}
      <details className={plegable}>
        <summary className={`${titulo} flex-col !items-start justify-center py-2.5 text-(--v-tinta)`}>
          Entregados esta semana{entregadosHoy > 0 ? `, ${entregadosHoy} hoy` : ""}
          <span className="text-[15px] font-bold text-(--v-suave)">{fmtCLP(vendido7)}{porCobrar7 > 0 ? `, por cobrar ${fmtCLP(porCobrar7)}` : ""}</span>
        </summary>
        <div className="border-t border-(--v-borde) p-3">
          {entregados.length === 0 ? (
            <p className="py-4 text-center text-(--v-suave)">Aún no hay entregas registradas.</p>
          ) : (
            <ul className="divide-y divide-(--v-borde)">
              {entregados.slice(0, 60).map((f) => (
                <li key={f.key} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0"><p className="font-bold">{f.cliente}</p><p className="text-sm text-(--v-suave)">{f.detalle}, {fmtHora(f.cuando)}</p></div>
                  <div className="flex shrink-0 flex-col items-end gap-0.5">
                    {f.monto > 0 && <span className="font-bold tabular-nums">{fmtCLP(f.monto)}</span>}
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${f.cobrado ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-800"}`}>{f.cobrado ? "pagado" : "por cobrar"}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>
    </div>
  );
}
