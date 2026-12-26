"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { buscarProductos } from "@/lib/dominio/voz-local";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { guardarPromo } from "./actions";

type Prod = { id: string; nombre: string; seccion: string; precio: number };
type Trae = { id: string; und: number };

/** Qué trae y a cuánto sale todo junto: "2 postres de litro por 3.000". Con 1 es un producto rebajado. */
export default function PromoForm({ productos, promo }: { productos: Prod[]; promo?: { id: string; nombre: string; precio: number; trae: Trae[] } }) {
  const [error, enviar] = useActionState(guardarPromo, "");
  const [trae, setTrae] = useState<Trae[]>(promo?.trae ?? []), [busca, setBusca] = useState("");
  const [precio, setPrecio] = useState(promo ? String(promo.precio) : ""), [nombre, setNombre] = useState(promo?.nombre ?? "");
  const de = new Map(productos.map((p) => [p.id, p]));
  const hallados = busca.trim() ? buscarProductos(busca, productos).filter((p) => !trae.some((t) => t.id === p.id)).slice(0, 6) : [];
  const mover = (id: string, n: number) => setTrae((xs) => xs.flatMap((t) => (t.id !== id ? [t] : t.und + n > 0 ? [{ id, und: t.und + n }] : [])));
  const solo = trae.map((t) => `${t.und} ${de.get(t.id)?.nombre ?? ""}`).join(" + "), suelto = trae.reduce((s, t) => s + t.und * (de.get(t.id)?.precio ?? 0), 0);
  const falta = trae.length === 0 ? "Falta el producto" : !precio ? "Falta el precio" : "";

  return (
    <form action={enviar} className={`space-y-4 ${promo ? "l-carta" : "mt-3"}`} onKeyDown={(e) => { if (e.key === "Enter" && e.target instanceof HTMLInputElement) { e.preventDefault(); e.target.blur(); } }}>
      {promo && <h2 className="text-xl">Cambiar promo</h2>}
      <input type="hidden" name="id" value={promo?.id ?? ""} /><input type="hidden" name="trae" value={JSON.stringify(trae)} /><input type="hidden" name="precio" value={precio} />
      {trae.map((t) => (
        <div key={t.id} className="flex items-center gap-2">
          <span className="min-w-0 flex-1 font-bold leading-tight">{de.get(t.id)?.nombre ?? "Producto apagado"}</span>
          <button type="button" aria-label={`Uno menos de ${de.get(t.id)?.nombre}`} onClick={() => mover(t.id, -1)} className="l-op w-12 !px-0 text-xl">−</button>
          <b className="l-num w-10 text-center text-2xl">{t.und}</b>
          <button type="button" aria-label={`Uno más de ${de.get(t.id)?.nombre}`} onClick={() => mover(t.id, 1)} className="l-op w-12 !px-0 text-xl">+</button>
        </div>
      ))}
      <div>
        <label className="block font-bold">{trae.length === 0 ? "Producto" : "¿Trae otro producto?"}<input value={busca} onChange={(e) => setBusca(e.target.value)} autoComplete="off" placeholder="Escribe: postre, paleta…" className="l-in mt-1" /></label>
        {hallados.map((p) => <button key={p.id} type="button" onClick={() => { setTrae((xs) => [...xs, { id: p.id, und: xs.length === 0 ? 2 : 1 }]); setBusca(""); }} className="l-op mt-2 flex w-full items-center justify-between gap-3 text-left"><span>{p.nombre}</span><span className="shrink-0 text-slate-500">{p.precio > 0 ? fmtCLP(p.precio) : ""}</span></button>)}
        {busca.trim() && hallados.length === 0 && <p className="mt-2">No está. <Link href={`/caja/nuevo-producto?nombre=${encodeURIComponent(busca.trim())}`} className="font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Agregarlo primero</Link></p>}
      </div>
      <label className="block font-bold">Precio de todo junto<input inputMode="numeric" value={precio ? Number(precio).toLocaleString("es-CL") : ""} onChange={(e) => setPrecio(e.target.value.replace(/\D/g, "").slice(0, 8))} autoComplete="off" placeholder="3.000" className="l-in l-num mt-1 !text-3xl" /></label>
      {suelto > 0 && Number(precio) > 0 && <p className="text-slate-500">{suelto > Number(precio) ? `Sueltos cuestan ${fmtCLP(suelto)}: rebajas ${fmtCLP(suelto - Number(precio))}.` : `Ojo: sueltos cuestan ${fmtCLP(suelto)}, no es más barato.`}</p>}
      <label className="block font-bold">Nombre<input name="nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} autoComplete="off" placeholder={solo ? `Promo ${solo}` : "Se pone solo"} className="l-in mt-1" /></label>
      {error && <p role="alert" className="rounded-2xl bg-red-100 px-4 py-3 font-bold text-red-800">{error}</p>}
      <BotonEnviar disabled={Boolean(falta)} className="l-b text-xl">{falta || "Guardar promo"}</BotonEnviar>
      {promo && <Link href="/caja/promos" className="block py-1 text-center font-bold text-slate-500 underline">Cancelar</Link>}
    </form>
  );
}
