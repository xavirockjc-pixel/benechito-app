"use client";

import { useActionState, useRef, useState } from "react";
import type { FotoProducto as Foto } from "@/lib/dominio/fotos-producto";
import { SECCIONES_PRODUCTO } from "@/lib/dominio/secciones-local";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { cambiarProductoCaja } from "../../actions";
import { comprimir } from "../../comprimir";

type Precio = { id: string; desde: number; precio: number };
const digitos = (t: string) => t.replace(/\D/g, "").slice(0, 8);
const conPuntos = (t: string) => t && Number(t).toLocaleString("es-CL");

export default function EditarProducto({ id, nombre, corto, formato, seccion, hay, precios, foto, propio, enPagina }: {
  id: string; nombre: string; corto: string; formato: string; seccion: string; hay: number; precios: Precio[]; foto: Foto | null; propio: boolean; enPagina: boolean;
}) {
  const [error, accion] = useActionState(cambiarProductoCaja, "");
  const [n, setN] = useState(nombre);
  const [f, setF] = useState(formato);
  const [valores, setValores] = useState<Record<string, string>>(Object.fromEntries(precios.map((p) => [p.id, String(Math.round(p.precio))])));
  const [cuantos, setCuantos] = useState(String(hay));
  const [elegida, setElegida] = useState(seccion);
  const [nueva, setNueva] = useState("");
  const [cargando, setCargando] = useState(false);
  const cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null);
  const conFoto = async (input: HTMLInputElement) => {
    const a = input.files?.[0]; input.value = "";
    if (!a) return;
    setCargando(true);
    try { setNueva(await comprimir(a, 600, 0.8)); } catch { /* foto ilegible: queda la de antes */ } finally { setCargando(false); }
  };
  // Sin precio todavía: se muestra uno para ponerlo.
  const campos: Precio[] = precios.some((p) => p.desde === 1) ? precios : [{ id: "nuevo", desde: 1, precio: 0 }, ...precios];
  const falta = !propio ? "" : !n.trim() ? "Falta el nombre" : campos.some((c) => !Number(valores[c.id])) ? "Falta el precio" : "";
  const src = nueva || foto?.src;

  return (
    <form action={accion} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="seccion" value={elegida === seccion ? "" : elegida} />
      <input type="hidden" name="foto" value={nueva} />
      <div className="flex items-center gap-4">
        <span className="grid h-28 w-28 shrink-0 place-items-center overflow-hidden rounded-3xl" style={{ background: foto?.fondo ?? "#d6ecfb" }}>
          {src
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={src} alt="" className={!nueva && foto?.recorte ? "h-[90%] w-[90%] object-contain" : "h-full w-full object-cover"} />
            : <span className="l-num text-4xl text-[#0f5e9c]">{nombre.slice(0, 1)}</span>}
        </span>
        <div className="flex flex-col items-start gap-1">
          <button type="button" onClick={() => cam.current?.click()} className="l-op">{cargando ? "Cargando…" : "Sacar foto"}</button>
          <button type="button" onClick={() => gal.current?.click()} className="py-2 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Galería</button>
          <input ref={cam} type="file" accept="image/*" capture="environment" aria-label="Sacar foto" className="hidden" onChange={(e) => conFoto(e.target)} />
          <input ref={gal} type="file" accept="image/*" aria-label="Elegir de la galería" className="hidden" onChange={(e) => conFoto(e.target)} />
        </div>
      </div>

      <div className="l-carta space-y-4">
        {propio ? (
          <>
            <label className="block font-bold">Nombre<input name="nombre" required maxLength={80} autoComplete="off" value={n} onChange={(e) => setN(e.target.value)} className="l-in mt-1" /></label>
            <div className="grid grid-cols-2 gap-3">
              {campos.map((c) => (
                <label key={c.id} className="font-bold">{c.desde === 1 ? "Precio" : `Desde ${c.desde}`}
                  <input name={`precio_${c.id}`} required inputMode="numeric" autoComplete="off" placeholder="Pesos" value={conPuntos(valores[c.id] ?? "")} onChange={(e) => { const v = digitos(e.target.value); setValores((x) => ({ ...x, [c.id]: v })); }} className="l-in mt-1" />
                </label>
              ))}
              <label className="font-bold">Formato<input name="formato" maxLength={40} autoComplete="off" placeholder="350 ml" value={f} onChange={(e) => setF(e.target.value)} className="l-in mt-1" /></label>
              <label className="font-bold">Cuántos hay
                <input inputMode="numeric" autoComplete="off" value={cuantos} onChange={(e) => setCuantos(digitos(e.target.value))} className="l-in mt-1" />
                {/* Solo viaja si lo cambiaron: así no se pisa una venta hecha mientras tanto. */}
                <input type="hidden" name="hay" value={cuantos === String(hay) ? "" : cuantos} />
              </label>
            </div>
          </>
        ) : (
          <div>
            <p className="text-lg font-bold leading-tight">{corto}</p>
            <p className="mt-1 text-slate-500">{enPagina ? "Está en la página: su nombre y su precio se cambian en el panel." : "Es de la fábrica: su nombre y su precio se cambian en el panel."}</p>
          </div>
        )}
        <fieldset>
          <legend className="font-bold">Sección</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {SECCIONES_PRODUCTO.map((s) => <button key={s.id} type="button" aria-pressed={elegida === s.id} onClick={() => setElegida(s.id)} className="l-op">{s.nombre}</button>)}
          </div>
        </fieldset>
      </div>

      {error && <p role="alert" className="rounded-2xl bg-red-100 px-4 py-3 font-bold text-red-800">{error}</p>}
      <BotonEnviar disabled={Boolean(falta) || cargando} className="l-b text-xl">{falta || "Guardar"}</BotonEnviar>
    </form>
  );
}
