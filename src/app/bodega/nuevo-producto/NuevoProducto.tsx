"use client";

import { useRef, useState } from "react";
import { Microfono } from "@/app/caja/DictarVenta";
import { comprimir } from "@/app/caja/comprimir";
import { useDictado } from "@/app/caja/useDictado";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { crearProductoBodega } from "../actions";

/** Nombre, cuántos hay y, si quieren, foto. Lo demás tiene un valor por defecto. */
export default function NuevoProducto({ inicial }: { inicial: string }) {
  const [nombre, setNombre] = useState(inicial);
  const [propio, setPropio] = useState(false);
  const [foto, setFoto] = useState("");
  const [malaFoto, setMalaFoto] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const { disponible, oyendo, oido, error, dictar } = useDictado((x) => setNombre(x.charAt(0).toUpperCase() + x.slice(1)));
  return (
    <form action={crearProductoBodega} className="space-y-4">
      <input type="hidden" name="fotoUrl" value={foto} /><input type="hidden" name="tipo" value={propio ? "propio" : "reventa"} />
      <div className="flex gap-2">
        <input name="nombre" required maxLength={80} value={oyendo ? oido : nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre" aria-label="Nombre" className="l-in min-w-0 flex-1" />
        {disponible && <button type="button" onClick={dictar} className={`flex h-12 shrink-0 items-center gap-2 rounded-[13px] px-4 font-extrabold text-white ${oyendo ? "bg-red-700" : "bg-[#1479c4]"}`}><Microfono />{oyendo ? "Listo" : "Dictar"}</button>}
      </div>
      {error && <p className="font-bold text-[#8a4a00] dark:text-[#ffc27a]">{error}</p>}
      <div className="grid grid-cols-2 gap-3">
        <label className="font-bold">¿Cuántos hay?<input name="cantidad" inputMode="numeric" placeholder="0" className="l-in mt-1" /></label>
        <label className="font-bold">Avisar cuando queden<input name="stockMinimo" inputMode="numeric" placeholder="0" className="l-in mt-1" /></label>
      </div>
      <div className="flex gap-2">
        <button type="button" aria-pressed={!propio} onClick={() => setPropio(false)} className="l-op flex-1">Comprado</button>
        <button type="button" aria-pressed={propio} onClick={() => setPropio(true)} className="l-op flex-1">Lo hacemos nosotros</button>
      </div>
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; setMalaFoto(false); try { setFoto(await comprimir(f, 600, 0.8)); } catch { setMalaFoto(true); } }} />
      {foto && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={foto} alt="La foto elegida" className="mx-auto h-40 rounded-[18px] object-cover" />
      )}
      {malaFoto && <p className="font-bold text-[#8a4a00] dark:text-[#ffc27a]">Esa foto no se pudo abrir. Prueba con otra.</p>}
      <button type="button" onClick={() => ref.current?.click()} className="l-g">{foto ? "Cambiar la foto" : "Poner foto"}</button>
      <BotonEnviar className="l-b">Agregar a bodega</BotonEnviar>
    </form>
  );
}
