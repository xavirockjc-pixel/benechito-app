"use client";

import { useRef, useState } from "react";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { comoSeOye, leerProducto } from "@/lib/dominio/voz-local";
import { SECCIONES_PRODUCTO, normal, seccionPorNombre } from "@/lib/dominio/secciones-local";
import { esTuyYo } from "@/lib/dominio/tuyyo-caja";
import { agregarProductoCaja } from "../actions";
import { useDictado } from "../useDictado";
import { Microfono } from "../DictarVenta";
import { comprimir } from "../comprimir";

/** Crear un producto del local. Se dicta de una vez y se llenan solos el nombre, el precio, cuántos hay y la sección. */
export default function NuevoProductoCaja({ inicial, existentes, quitados }: { inicial: { nombre: string; seccion: string }; existentes: string[]; quitados: string[] }) {
  const [nombre, setNombre] = useState(inicial.nombre);
  const [precio, setPrecio] = useState("");
  const [stock, setStock] = useState("");
  const [elegida, setElegida] = useState(inicial.seccion); // a mano o dictada; si no, se deduce del nombre
  const [fotoUrl, setFotoUrl] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const camRef = useRef<HTMLInputElement>(null), galRef = useRef<HTMLInputElement>(null);
  const seccion = elegida || seccionPorNombre(nombre) || "";
  // "Tuyo" es Tú y Yo: ya está, con su precio por cantidad. Creado aparte se cobraría siempre a un solo precio.
  const repetido = existentes.includes(normal(nombre)) || existentes.includes(comoSeOye(normal(nombre))) || (esTuyYo(nombre) && existentes.some(esTuyYo));
  const vuelve = quitados.includes(normal(nombre)); // ya existía y lo habían quitado: se devuelve tal como estaba
  const falta = vuelve ? "" : !nombre.trim() ? "Falta el nombre" : repetido ? "Ese producto ya está" : !Number(precio) ? "Falta el precio" : !seccion ? "Falta la sección" : "";

  const { disponible, oyendo, oido, error, dictar } = useDictado((texto) => {
    const p = leerProducto(texto);
    if (p.nombre) setNombre(p.nombre);
    if (p.precio != null) setPrecio(String(p.precio));
    if (p.stock != null) setStock(String(p.stock));
    // Una sección dicha manda; la que se dedujo del nombre no pisa la que ya eligieron.
    if (p.seccion && (!p.nombre || p.seccion !== seccionPorNombre(p.nombre))) setElegida(p.seccion);
  });
  const conFoto = async (input: HTMLInputElement) => {
    const f = input.files?.[0]; input.value = "";
    if (!f) return;
    setCargando(true);
    try { setFotoUrl(await comprimir(f, 600, 0.8)); } catch { /* foto ilegible: sigue sin foto */ } finally { setCargando(false); }
  };

  return (
    <form action={agregarProductoCaja} className="space-y-4">
      <input type="hidden" name="fotoUrl" value={fotoUrl ?? ""} />
      <input type="hidden" name="seccion" value={seccion} />

      {disponible && (
        <div role="status">
          <button type="button" onClick={dictar} className={`l-b !flex items-center justify-center gap-2 text-xl ${oyendo ? "!bg-red-700" : ""}`}><Microfono />{oyendo ? "Listo" : "Dictar"}</button>
          <p className={`mt-2 ${oyendo && oido ? "text-lg font-bold" : "text-slate-500"}`}>{oyendo && oido ? oido : error || "Di, por ejemplo: bebida cola 350 a mil doscientos, hay 24"}</p>
        </div>
      )}

      <div className="l-carta space-y-4">
        <label className="block font-bold">Nombre
          <input name="nombre" required maxLength={80} autoComplete="off" value={nombre} onChange={(e) => setNombre(e.target.value)} className="l-in mt-1" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="font-bold">Precio
            <input name="precio" required={!vuelve} inputMode="numeric" autoComplete="off" placeholder="Pesos" value={precio && Number(precio).toLocaleString("es-CL")} onChange={(e) => setPrecio(e.target.value.replace(/\D/g, ""))} className="l-in mt-1" />
          </label>
          <label className="font-bold">Cuántos hay
            <input name="stock" inputMode="numeric" autoComplete="off" value={stock} onChange={(e) => setStock(e.target.value.replace(/\D/g, ""))} className="l-in mt-1" />
          </label>
        </div>
        <fieldset>
          <legend className="font-bold">Sección</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {SECCIONES_PRODUCTO.map((s) => <button key={s.id} type="button" aria-pressed={seccion === s.id} onClick={() => setElegida(s.id)} className="l-op">{s.nombre}</button>)}
          </div>
        </fieldset>
        <div className="flex items-center gap-4">
          {fotoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fotoUrl} alt="Foto del producto" className="h-20 w-20 rounded-2xl object-cover" />
          )}
          <button type="button" onClick={() => camRef.current?.click()} className="l-op">{cargando ? "Cargando…" : fotoUrl ? "Otra foto" : "Sacar foto"}</button>
          <button type="button" onClick={() => galRef.current?.click()} className="py-2 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Galería</button>
          <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => conFoto(e.target)} />
          <input ref={galRef} type="file" accept="image/*" className="hidden" onChange={(e) => conFoto(e.target)} />
        </div>
        <details className="l-mas">
          <summary>Más datos</summary>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <label className="font-bold">Formato<input name="formato" maxLength={40} placeholder="350 ml" className="l-in mt-1" /></label>
            <label className="font-bold">Avisar si quedan<input name="stockMinimo" inputMode="numeric" className="l-in mt-1" /></label>
            <label className="col-span-2 font-bold">Origen
              <select name="tipo" defaultValue="reventa" className="l-in mt-1"><option value="reventa">Comprado para vender</option><option value="propio">Hecho por nosotros</option></select>
            </label>
          </div>
        </details>
      </div>

      <BotonEnviar disabled={Boolean(falta)} className="l-b text-xl">{falta || (vuelve ? "Volver a ponerlo" : "Agregar")}</BotonEnviar>
    </form>
  );
}
