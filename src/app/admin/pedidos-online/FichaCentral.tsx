import Link from "next/link";
import { estadoPedidoLabel, ESTADOS_PEDIDO, fmtCLP } from "@/lib/dominio/pedidos";
import { bucketPedido } from "@/lib/dominio/pedidosOnline";
import { cambiarEstadoPedido, derivarRepartoPedido } from "@/app/admin/pedidos/actions";
import { textoDemora } from "@/lib/dominio/aviso-dueno";
import { textoAviso } from "@/lib/dominio/avisos-pedido";
import { textoCliente } from "@/lib/dominio/estado-pedido";
import { primerNombre } from "@/lib/dominio/cierre-pedido";
import { diaCorto, horaDe, llegoEl, opcionesDia, telefonoBonito } from "@/lib/dominio/dias-pedido";
import type { PedidoCentral } from "@/lib/dominio/central-pedidos";
import DerivarReparto from "@/app/_shared/DerivarReparto";
import ElegirDia from "@/app/_shared/ElegirDia";
import PagoPedido from "@/app/_shared/PagoPedido";
import { site } from "@/lib/config";

export const LUGAR = site.salaVentas.replace(/^Sala de ventas:\s*/i, "");
/** "Retira el sábado 2, 12:00" o "Reparto en Lota, sin día" */
export const entregaEnPalabras = (p: PedidoCentral) => p.reparto
  ? `Reparto${p.sector ? ` en ${p.sector}` : ""}, ${p.fechaAgenda ? diaCorto(p.fechaAgenda) : "sin día"}`
  : p.fechaAgenda ? `Retira el ${diaCorto(p.fechaAgenda)}, ${horaDe(p.fechaAgenda)}` : "Retira en el local";

/** Un pedido en la central: de un vistazo qué es y qué le falta. Al tocarlo, sus datos y botones. */
export default function FichaCentral({ p, cuenta, volver }: { p: PedidoCentral; cuenta: boolean; volver: string }) {
  const tel = p.negocio?.whatsapp?.replace(/\D/g, "") ?? "", b = bucketPedido(p.tipoEntrega, p.negocio?.tipoCliente), i = (ESTADOS_PEDIDO as readonly string[]).indexOf(p.estado);
  const mapa = p.negocio?.latitud != null && p.negocio?.longitud != null ? `https://www.google.com/maps?q=${p.negocio.latitud},${p.negocio.longitud}` : "";
  const sig = i >= 0 && i < ESTADOS_PEDIDO.length - 1 ? ESTADOS_PEDIDO[i + 1] : null, falta = p.faltas.filter((f) => f.tipo !== "confirmar");
  const avisos = [textoAviso(p), textoDemora(p), textoCliente(p)].filter((x) => x != null);
  const direccion = [p.negocio?.direccion, p.negocio?.comuna].filter((x) => x && x !== "—").join(", ");
  const quien = `${p.nombre}${p.negocio?.whatsapp ? ` · ${p.negocio.whatsapp}` : ""}`, lleva = p.items.map((it) => `${it.cantidad}x ${it.producto.nombre}`).join(", ");
  // Mensaje para la moto, y los datos listos para pedir una externa.
  const waMoto = `https://wa.me/?text=${encodeURIComponent([`🛵 Delivery Benechito`, `👤 ${quien}`, direccion && `🏠 ${direccion}`, mapa && `📍 ${mapa}`, p.fechaAgenda && `📅 ${diaCorto(p.fechaAgenda)} ${horaDe(p.fechaAgenda)}`, `📦 ${lleva}`, p.pagadoYa ? "💰 Pagado" : `⏳ Cobrar ${fmtCLP(p.total)}`].filter(Boolean).join("\n"))}`;
  const envio = [`RETIRO (local): ${site.direccion}`, `ENTREGAR A: ${quien}`, direccion && `Dirección: ${direccion}`, mapa && `Ubicación: ${mapa}`, `Pedido: ${lleva}`].filter(Boolean).join("\n");
  const enlace = "py-2 font-bold text-[#0f5f9c] underline";
  return (
    <li id={`p-${p.id}`} className="py-3 first:pt-0 last:pb-0">
      <details className="group">
        <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
          <span className="flex items-start justify-between gap-2">
            <b className="text-lg leading-tight text-slate-900">{p.nombre}</b>
            <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-extrabold ${p.nuevo ? "bg-[#ffe2bd] text-[#6b3a00]" : "bg-[#dff4e6] text-[#125c30]"}`}>{p.nuevo ? "Por confirmar" : estadoPedidoLabel[p.estado] ?? p.estado}</span>
          </span>
          <span className="mt-0.5 block font-bold text-slate-800">{p.pide.join(", ")}</span>
          <span className="block text-[15px] text-slate-500">{entregaEnPalabras(p)}</span>
          <span className="block text-[15px] text-slate-500">Llegó {llegoEl(p.createdAt)}</span>
          {falta.length > 0 ? <b className="block text-[15px] text-[#8a4a00]">{falta.map((f) => f.texto).join(". ")}</b> : !p.nuevo && <b className="block text-[15px] text-[#125c30]">{p.listo ? (p.reparto ? "Listo para entregar" : "Listo, falta que lo retiren") : "Todo en orden"}</b>}
        </summary>
        <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
          <div className="flex items-baseline justify-between"><span className="text-slate-500">{p.pagadoYa ? "Pagado" : "Total"}</span><b className="text-xl tabular-nums text-slate-900">{fmtCLP(p.total)}</b></div>
          {p.items.some((it) => it.sabor) && <p className="text-sm text-slate-600">{p.items.filter((it) => it.sabor).map((it) => `${it.producto.nombre}: ${it.sabor}`).join(". ")}</p>}
          {avisos.map((a) => <p key={a.texto} className={`text-sm font-semibold ${a.ok ? "text-slate-500" : "text-[#8a4a00]"}`}>{a.texto}{!a.ok && <> <Link href="/admin/pedidos-online/avisos" className="underline">Revisar avisos</Link></>}</p>)}
          <PagoPedido p={{ ...p, pagado: p.pagadoYa }} volver="/admin/pedidos-online" hayCuenta={cuenta} conTelefono={Boolean(tel)} />
          <div className="flex flex-wrap gap-x-5">
            {tel && <a href={`tel:+${tel}`} className={`${enlace} tabular-nums`}>{telefonoBonito(tel)}</a>}
            {tel && <a href={`https://wa.me/${tel}`} target="_blank" rel="noopener" className={enlace}>Escribirle</a>}
            {mapa && <a href={mapa} target="_blank" rel="noopener" className={enlace}>Ver mapa</a>}
            {b === "delivery_moto" && <a href={waMoto} target="_blank" rel="noopener" className={enlace}>Mandar a la moto</a>}
            {p.negocio && <Link href={`/admin/negocios/${p.negocio.id}`} className={enlace}>Ficha</Link>}
          </div>
          {!p.listo && !p.venta && <ElegirDia pedidoId={p.id} reparto={p.reparto} opciones={opcionesDia(p.reparto, p.comuna || p.negocio?.comuna)} nombre={primerNombre(p.negocio)} sector={p.sector} lugar={LUGAR} tel={Boolean(tel)} volver={volver} confirma={p.nuevo} titulo={p.fechaAgenda ? "Otro día" : "Elegir día"} />}
          {p.listo && p.seccion === "local"
            // Los del local se cobran al entregar: así quedan en la caja del día.
            ? <Link href="/caja/pedidos" className="flex min-h-12 items-center justify-center rounded-2xl bg-[#1479c4] px-3 font-extrabold text-white">{p.pagadoYa ? "Entregar en la caja" : "Cobrar y entregar en la caja"}</Link>
            // Sin día todavía: se confirma al ponerle el día.
            : sig && !(p.nuevo && p.sinDia) && (
              <form action={cambiarEstadoPedido}>
                <input type="hidden" name="pedidoId" value={p.id} /><input type="hidden" name="estado" value={sig} />
                <button className="min-h-12 w-full rounded-2xl bg-[#1479c4] px-3 font-extrabold text-white">{p.nuevo ? "Confirmar" : p.estado === "confirmado" ? "Empezar a preparar" : p.estado === "preparacion" ? "Marcar listo" : "Entregado"}</button>
              </form>
            )}
          {(b === "delivery_moto" || b === "otra_zona") && <DerivarReparto id={p.id} repartoPor={p.repartoPor} courier={p.courier} costoReparto={p.costoReparto != null ? Number(p.costoReparto) : null} envio={envio} mapsUrl={mapa || undefined} accion={derivarRepartoPedido} />}
        </div>
      </details>
    </li>
  );
}
