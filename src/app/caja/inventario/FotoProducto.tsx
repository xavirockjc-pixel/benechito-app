"use client";

import { useState, useTransition } from "react";
import type { FotoProducto as Foto } from "@/lib/dominio/fotos-producto";
import { fotoProductoCaja } from "../actions";
import { comprimir } from "../comprimir";

/** La foto del producto: al tocarla se saca o se elige otra, y se guarda sola. */
export default function FotoProducto({ id, nombre, foto }: { id: string; nombre: string; foto: Foto | null }) {
  const [nueva, setNueva] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [guardando, empezar] = useTransition();
  const elegir = async (input: HTMLInputElement) => {
    const f = input.files?.[0]; input.value = "";
    if (!f) return;
    setError(false);
    try {
      const url = await comprimir(f, 600, 0.8);
      setNueva(url);
      empezar(async () => { if (!(await fotoProductoCaja(id, url).catch(() => false))) { setNueva(null); setError(true); } });
    } catch { setError(true); }
  };
  const src = nueva ?? foto?.src;
  return (
    <label className="relative block h-16 w-16 shrink-0 cursor-pointer" title="Cambiar la foto">
      <span className="grid h-full w-full place-items-center overflow-hidden rounded-2xl" style={{ background: foto?.fondo ?? "#d6ecfb" }}>
        {src
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={src} alt="" loading="lazy" className={!nueva && foto?.recorte ? "h-[90%] w-[90%] object-contain" : "h-full w-full object-cover"} />
          : <span className="l-num text-2xl text-[#0f5e9c]">{nombre.slice(0, 1)}</span>}
        {guardando && <span className="absolute inset-0 grid place-items-center rounded-2xl bg-white/80 text-xs font-bold text-[#13293d]">Guardando</span>}
      </span>
      <span className="absolute -bottom-1 -right-1 grid h-7 w-7 place-items-center rounded-full bg-[#1479c4] text-white ring-2 ring-white">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" aria-hidden><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.4" /></svg>
      </span>
      <input type="file" accept="image/*" aria-label={`Foto de ${nombre}`} className="sr-only" onChange={(e) => elegir(e.target)} />
      {error && <span role="alert" className="absolute left-0 top-full z-10 w-40 pt-1 text-sm font-bold text-red-700">No se guardó. Prueba otra.</span>}
    </label>
  );
}
