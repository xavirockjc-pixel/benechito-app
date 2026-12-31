import { fmtCLP } from "@/lib/dominio/pedidos";
import { borrarPedidoReparto, editarPedidoReparto, entregarPedidoReparto, pagoPedidoReparto } from "../actions";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { Contacto, Icono, bien, carta, ojo } from "./Ficha";
import type { PedidoVendedor } from "@/lib/dominio/pedidos-vendedor";

export type Anotado = { id: string; cliente: string; pedido: string; monto: number; pagado: boolean; dia: string; atrasado: boolean; sector: string | null; direccion: string | null; contacto: PedidoVendedor["contacto"]; mapa: string | null };

const campo = "min-h-11 w-full rounded-xl border-2 border-(--v-control) bg-(--v-carta) px-3 text-base";

/** Un pedido anotado a mano o desde WhatsApp. Lo que lleva viene escrito, así que no se compara con el stock. */
export default function FichaAnotado({ p }: { p: Anotado }) {
  return (
    <li className={`${carta} border-(--v-borde)`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 break-words text-xl font-extrabold leading-tight">{p.cliente}</h3>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-extrabold ${p.atrasado ? ojo : bien}`}>{p.atrasado ? "Atrasado" : "Agendado"}</span>
      </div>
      <p className="text-[15px] text-(--v-suave)">Anotado por WhatsApp o a mano</p>
      {p.sector && <p className="mt-1.5 flex items-center gap-2 font-bold"><span className="text-[#1479c4]"><Icono de="auto" /></span>Reparto en {p.sector}</p>}
      {p.direccion && <p className="pl-7 text-[15px] text-(--v-suave)">{p.direccion}</p>}
      <p className="mt-2.5 border-y border-(--v-borde) py-2.5 font-bold">{p.pedido}</p>
      <div className="mt-1 flex items-center justify-between gap-3">
        <form action={pagoPedidoReparto}>
          <input type="hidden" name="id" value={p.id} /><input type="hidden" name="estadoPago" value={p.pagado ? "por_cobrar" : "pagado"} />
          <BotonEnviar enviando="…" className="min-h-11 text-left font-bold text-(--v-enlace) underline">{p.pagado ? "Pagado. Cambiar" : "Por cobrar. Marcar pagado"}</BotonEnviar>
        </form>
        {p.monto > 0 && <b className="font-display text-xl tabular-nums">{fmtCLP(p.monto)}</b>}
      </div>
      <Contacto c={p.contacto} mapa={p.mapa} nombre="" />
      <form action={entregarPedidoReparto} className="mt-1.5">
        <input type="hidden" name="id" value={p.id} />
        <BotonEnviar enviando="Guardando…" className="min-h-12 w-full rounded-[14px] bg-[#1479c4] px-3 font-extrabold text-white">Entregado</BotonEnviar>
      </form>
      <details>
        <summary className="flex min-h-11 cursor-pointer list-none items-center text-[15px] font-bold text-(--v-suave) [&::-webkit-details-marker]:hidden">Editar, cambiar día o quitar</summary>
        <form action={editarPedidoReparto} className="space-y-2">
          <input type="hidden" name="id" value={p.id} />
          <input name="cliente" defaultValue={p.cliente} aria-label="Cliente" placeholder="Cliente" className={campo} />
          <input name="pedido" defaultValue={p.pedido} aria-label="Qué lleva" placeholder="Qué lleva" className={campo} />
          <div className="flex gap-2">
            <input name="monto" inputMode="numeric" defaultValue={p.monto || ""} aria-label="Monto" placeholder="Monto" className={`${campo} !w-28`} />
            <input type="date" name="fecha" defaultValue={p.dia} aria-label="Día" className={`${campo} min-w-0 flex-1`} />
          </div>
          <select name="estadoPago" defaultValue={p.pagado ? "pagado" : "por_cobrar"} aria-label="Pago" className={campo}>
            <option value="por_cobrar">Por cobrar (queda debiendo)</option><option value="pagado">Pagado</option>
          </select>
          <BotonEnviar enviando="Guardando…" className="min-h-12 w-full rounded-[14px] bg-[#1479c4] px-3 font-extrabold text-white">Guardar cambios</BotonEnviar>
        </form>
        <form action={borrarPedidoReparto} className="mt-2">
          <input type="hidden" name="id" value={p.id} />
          <BotonEnviar enviando="Quitando…" className="min-h-12 w-full rounded-[14px] bg-rose-50 px-3 font-extrabold text-rose-700 ring-1 ring-rose-200">Quitar este pedido</BotonEnviar>
        </form>
      </details>
    </li>
  );
}
