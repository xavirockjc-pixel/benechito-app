import BotonEnviar from "@/app/_shared/BotonEnviar";
import PagoPedido from "@/app/_shared/PagoPedido";
import ElegirDia from "@/app/_shared/ElegirDia";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { fechaEnPalabras } from "@/lib/dominio/reparto-zona";
import type { PedidoVendedor } from "@/lib/dominio/pedidos-vendedor";
import { resolverPedidoWeb } from "../actions";

const TRAZOS = {
  auto: <><path d="M2 6h12v11H2zM14 10h4l4 4v3h-8z" /><circle cx="7" cy="18" r="2" /><circle cx="17.500" cy="18" r="2" /></>,
  dia: <path d="M4 6h16v15H4zM4 11h16M8 3v5M16 3v5" />,
  tel: <path d="M5 3h4l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2" />,
  mapa: <><path d="M12 21s7-6.300 7-11.500A7 7 0 0 0 5 9.500C5 14.700 12 21 12 21z" /><circle cx="12" cy="9.500" r="2.500" /></>,
  chat: <path d="M4 5h16v11H10l-5 4v-4H4z" />,
};
export const Icono = ({ de }: { de: keyof typeof TRAZOS }) => (
  <svg viewBox="0 0 24 24" aria-hidden className="h-5 w-5 shrink-0 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round">{TRAZOS[de]}</svg>
);

export const carta = "rounded-[18px] border bg-(--v-carta) p-3.5 text-(--v-tinta)";
const enlace = "inline-flex min-h-11 items-center gap-1.5 font-extrabold text-(--v-enlace) underline";
export const bien = "bg-[#dff4e6] text-[#125c30]", ojo = "bg-[#ffe2bd] text-[#6b3a00]", gris = "bg-[#f1e8d8] text-[#42566a]";
const plegado = "cursor-pointer list-none [&::-webkit-details-marker]:hidden";

/** Llamar, escribirle y llegar. Si no dejó dónde queda, un mensaje listo para pedírselo. */
export function Contacto({ c, mapa, nombre }: { c: PedidoVendedor["contacto"]; mapa: string | null; nombre: string }) {
  const pedir = `Hola${nombre ? ` ${nombre}` : ""}, te escribimos de Benechito. ¿Nos mandas tu ubicación para llevarte el pedido?`;
  return (
    <div className="mt-1.5 flex flex-wrap gap-x-4">
      {c ? <><a href={c.llamar} className={enlace}><Icono de="tel" />{c.texto}</a><a href={c.wa} target="_blank" rel="noopener" className={enlace}><Icono de="chat" />Escribir</a></> : <span className="inline-flex min-h-11 items-center font-bold text-(--v-ojo)">No dejó teléfono</span>}
      {mapa ? <a href={mapa} target="_blank" rel="noopener" className={enlace}><Icono de="mapa" />Mapa</a>
        : c ? <a href={`${c.wa}?text=${encodeURIComponent(pedir)}`} target="_blank" rel="noopener" className={enlace}><Icono de="mapa" />Pedirle la ubicación</a>
        : <span className="inline-flex min-h-11 items-center font-bold text-(--v-ojo)">No dejó dirección</span>}
    </div>
  );
}

function Hay({ it, armada }: { it: PedidoVendedor["items"][number]; armada: boolean | null }) {
  const [texto, color] = it.promo ? (armada ? ["Armada", bien] : ["Falta armar", ojo]) : !it.stock || it.stock.id === "sin" ? ["Sin contar", gris] : [it.stock.texto, it.stock.id === "falta" ? ojo : bien];
  return <span className={`shrink-0 rounded-[9px] px-2 py-0.5 text-sm font-extrabold ${color}`}>{texto}</span>;
}

/** Un pedido de la página con reparto: cuándo llegó, qué lleva, si hay, cómo ubicarlo y qué día va. */
export default function Ficha({ p, hayCuenta, volver }: { p: PedidoVendedor; hayCuenta: boolean; volver: string }) {
  const nuevo = p.grupo === "confirmar";
  const elegir = <ElegirDia pedidoId={p.id} reparto confirma={nuevo} opciones={p.fechas} nombre={p.nombre} sector={p.sector} lugar="" tel={p.contacto !== null} volver={volver} titulo={nuevo ? "Confirmar y elegir día" : p.grupo === "dia" ? "Cambiar día" : "Elegir día"} />;
  const lleno = "min-h-12 w-full rounded-[14px] bg-[#1479c4] px-3 font-extrabold text-white";
  return (
    <li className={`${carta} ${nuevo ? "border-2 border-[#f28a1e]" : "border-(--v-borde)"}`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 break-words text-xl font-extrabold leading-tight">{p.cliente}</h3>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-extrabold ${p.estado === "solicitud" || p.atrasado ? ojo : bien}`}>{p.atrasado ? "Atrasado" : nuevo ? "Por confirmar" : "Confirmado"}</span>
      </div>
      <p className="text-[15px] text-(--v-suave)">Llegó {p.llego}</p>
      <p className="mt-1.5 flex items-center gap-2 font-bold"><span className="text-[#1479c4]"><Icono de="auto" /></span>{p.comuna ? `Reparto en ${p.comuna}` : "Reparto, sin comuna"}</p>
      {p.direccion && <p className="pl-7 text-[15px] text-(--v-suave)">{p.direccion}</p>}
      {p.grupo !== "dia" && (
        <p className={`mt-1 flex items-center gap-2 font-bold ${p.dia ? "" : "text-(--v-ojo)"}`}><span className="text-[#1479c4]"><Icono de="dia" /></span>{p.eligiendo ? "El cliente está eligiendo el día" : !p.dia ? "Todavía sin día" : p.avisado ? `Se le dijo que el ${fechaEnPalabras(p.dia)}` : `Le acomoda el ${fechaEnPalabras(p.dia)}`}</p>
      )}

      <ul className="mt-2.5 border-t border-(--v-borde)">
        {p.items.map((it) => (
          <li key={it.id} className="flex items-center gap-2.5 border-b border-(--v-borde) py-2">
            <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[11px]" style={{ background: it.foto?.fondo ?? "#d6ecfb" }}>
              {it.foto
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={it.foto.src} alt="" className={it.foto.recorte ? "h-[90%] w-[90%] object-contain" : "h-full w-full object-cover"} />
                : <b className="text-lg text-[#0f5e9c]">{it.nombre.slice(0, 1)}</b>}
            </span>
            <b className="min-w-7 font-display text-[21px] tabular-nums">{it.cantidad.toLocaleString("es-CL")}</b>
            <span className="min-w-0 flex-1 font-bold leading-tight">{it.nombre}{it.sabor && <span className="block text-sm text-(--v-ojo)">{it.sabor}</span>}</span>
            <Hay it={it} armada={p.armada} />
          </li>
        ))}
      </ul>
      {p.armada !== null && <p className="mt-2 text-[15px] text-(--v-suave)">{p.armada ? "La promoción está lista en el local." : nuevo ? "El local la arma cuando confirmas el pedido." : "La está armando el local. Aquí dice Armada cuando esté lista."}</p>}

      <div className="mt-2 flex items-baseline justify-between gap-3">
        {p.pago.pagado ? <b className={`rounded-full px-2.5 py-0.5 text-sm ${bien}`}>Pagado</b> : <span className="text-(--v-suave)">Total por cobrar</span>}
        <b className="font-display text-xl tabular-nums">{fmtCLP(p.total)}</b>
      </div>
      {p.nota && <p className="mt-1 font-bold">Dice: {p.nota}</p>}
      {p.factura && <p className="mt-1 font-bold text-(--v-ojo)">Pide factura</p>}
      <PagoPedido p={p.pago} volver={volver} hayCuenta={hayCuenta} conTelefono={p.contacto !== null} />
      {p.avisoCliente && <p className={`mt-1.5 text-sm font-bold ${p.avisoCliente.ok ? "text-(--v-bien)" : "text-(--v-ojo)"}`}>{p.avisoCliente.texto}</p>}
      {p.grupo === "dia" && !p.avisado && p.contacto && <p className="mt-1.5 text-sm font-bold text-(--v-ojo)">Falta avisarle el día.</p>}
      {p.grupo === "dia" && p.avisado && p.avisado !== p.dia && <p className="mt-1.5 text-sm font-bold text-(--v-ojo)">Se le había dicho el {fechaEnPalabras(p.avisado)}: avísale el cambio.</p>}
      {nuevo && p.avisoEquipo && !p.avisoEquipo.ok && <p className="mt-1.5 text-sm font-bold text-(--v-ojo)">{p.avisoEquipo.texto}</p>}

      <Contacto c={p.contacto} mapa={p.mapa} nombre={p.nombre} />

      {p.grupo !== "dia" ? (
        <div className="principal mt-1.5">
          {elegir}
          {/* Sin días fijos o sin WhatsApp el cliente no puede elegir: se acepta y el día se ve después. */}
          {nuevo && !p.dia && (p.fechas.length === 0 || !p.contacto) && (
            <form action={resolverPedidoWeb}>
              <input type="hidden" name="id" value={p.id} /><input type="hidden" name="accion" value="aceptar" />
              <BotonEnviar enviando="Aceptando…" className="min-h-11 w-full px-3 font-bold text-(--v-enlace) underline">Aceptarlo todavía sin día</BotonEnviar>
            </form>
          )}
        </div>
      ) : (
        <div className="cambiar mt-1.5 flex flex-wrap gap-2">
          <form action={resolverPedidoWeb} className="flex-1">
            <input type="hidden" name="id" value={p.id} /><input type="hidden" name="accion" value="entregado" />
            <BotonEnviar enviando="Guardando…" className={lleno}>Entregado</BotonEnviar>
          </form>
          {elegir}
        </div>
      )}
      <details>
        <summary className={`${plegado} flex min-h-11 items-center text-[15px] font-bold text-(--v-suave)`}>Quitar de la lista</summary>
        <form action={resolverPedidoWeb}>
          <input type="hidden" name="id" value={p.id} /><input type="hidden" name="accion" value="quitar" />
          <p className="text-[15px] text-(--v-suave)">No le avisa al cliente.</p>
          <BotonEnviar enviando="Quitando…" className="mt-1 min-h-12 w-full rounded-[14px] bg-rose-50 px-3 font-extrabold text-rose-700 ring-1 ring-rose-200">Quitar este pedido</BotonEnviar>
        </form>
      </details>
    </li>
  );
}
