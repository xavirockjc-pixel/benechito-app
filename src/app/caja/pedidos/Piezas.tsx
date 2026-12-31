import BotonEnviar from "@/app/_shared/BotonEnviar";
import { fotoDeCaja, fotoProducto } from "@/lib/dominio/fotos-producto";
import { diaCorto, llegoEl } from "@/lib/dominio/dias-pedido";
import type { EstadoStock } from "@/lib/dominio/stock-pedidos";
import type { PromoParaArmar } from "@/lib/dominio/promos-vendedor";
import { promoArmada } from "./actions";

const TRAZOS = {
  local: "M4 10l1.500-6h13L20 10M5 10v10h14V10M4 10h16M10 20v-6h4v6",
  auto: "M2 6h12v11H2zM14 10h4l4 4v3h-8zM5 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0M15.500 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  dia: "M4 6h16v15H4zM4 11h16M8 3v5M16 3v5",
};
/** Una línea con su dibujo: cómo se entrega o qué día. */
export function Linea({ icono, ojo = false, children }: { icono: keyof typeof TRAZOS; ojo?: boolean; children: React.ReactNode }) {
  return (
    <p className={`mt-1.5 flex items-center gap-2 font-bold ${ojo ? "text-[#8a4a00] dark:text-[#ffc27a]" : ""}`}>
      <svg viewBox="0 0 24 24" aria-hidden className="h-5 w-5 shrink-0 text-[#1479c4]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={TRAZOS[icono]} /></svg>
      <span>{children}</span>
    </p>
  );
}

export function EtiquetaStock({ s }: { s: EstadoStock }) {
  const c = s.id === "hay" ? "bg-[#dff4e6] text-[#125c30]" : s.id === "falta" ? "bg-[#ffe2bd] text-[#6b3a00]" : "bg-slate-100 text-slate-600";
  return <span className={`shrink-0 rounded-lg px-2 py-0.5 text-sm font-extrabold ${c}`}>{s.texto}</span>;
}

export function FotoItem({ p }: { p: { id: string; nombre: string; fotoUrl: string | null; fotoCaja: string | null } }) {
  const foto = fotoProducto(p.nombre, fotoDeCaja(p));
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl" style={{ background: foto?.fondo ?? "#d6ecfb" }}>
      {foto
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={foto.src} alt="" className={foto.recorte ? "h-[90%] w-[90%] object-contain" : "h-full w-full object-cover"} />
        : <span className="l-num text-lg text-[#0f5e9c]">{p.nombre.slice(0, 1)}</span>}
    </span>
  );
}

/** Una promo que arma el local y lleva el vendedor. Sin teléfono ni cobro: eso lo ve el vendedor. */
export default function ArmarPromo({ p }: { p: PromoParaArmar }) {
  return (
    <li className="l-carta">
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 text-xl leading-tight">{p.nombre}</h2>
        <span className="shrink-0 whitespace-nowrap rounded-full bg-[#e2f1fc] px-3 py-1 text-sm font-extrabold text-[#0d4f84]">{p.dia ? `Para el ${diaCorto(p.dia)}` : "Sin día"}</span>
      </div>
      <p className="text-slate-500">Llegó {llegoEl(p.llego)}</p>
      <Linea icono="auto">Lo lleva el vendedor{p.comuna ? ` a ${p.comuna}` : ""}</Linea>
      <ul className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
        {p.promos.map((it) => (
          <li key={it.id} className="flex items-center gap-3 py-2">
            <FotoItem p={it.producto} />
            <b className="l-num min-w-7 shrink-0 text-2xl">{it.cantidad}</b>
            <span className="min-w-0 flex-1 leading-tight"><span className="block font-bold">{it.producto.nombre}</span>{it.sabor && <span className="text-sm text-[#8a4a00] dark:text-[#ffc27a]">{it.sabor}</span>}{!p.armada && it.stock.detalle && <span className="block text-sm text-slate-500">{it.stock.detalle}</span>}</span>
            <EtiquetaStock s={p.armada ? { id: "hay", texto: "Armada", falta: 0 } : it.stock} />
          </li>
        ))}
      </ul>
      {(p.armada || p.resto.length > 0) && (
        <p className="mt-2 text-slate-500">
          {p.armada && "Falta que el vendedor pase a buscarla. "}
          {p.resto.length > 0 && `Este pedido también lleva ${p.resto.map((r) => `${r.cantidad} ${r.nombre}`).join(", ")}: eso lo pone el vendedor.`}
        </p>
      )}
      <form action={promoArmada} className={p.armada ? "" : "mt-3"}>
        <input type="hidden" name="pedidoId" value={p.id} />
        {p.armada
          ? <><input type="hidden" name="deshacer" value="si" /><BotonEnviar className="min-h-11 py-2 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Todavía no está armada</BotonEnviar></>
          : <BotonEnviar className="l-b">Ya está armada</BotonEnviar>}
      </form>
    </li>
  );
}
