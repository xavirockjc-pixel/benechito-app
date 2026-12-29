"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BOLSA, PACK_POSTRE, enBolsas, enTexto, type FamiliaId } from "@/lib/dominio/bodega-familias";
import type { Pendiente } from "@/lib/dominio/bodega-datos";
import { recibir } from "../acciones";
import { Alerta, Foto, n0 } from "../Piezas";

const deBolsas = (f: Pendiente) => f.clase === "fam" || f.clase === "unico";
type Cuenta = { bolsas: number; sueltos: number };

/**
 * Lo que anotó Producción, para contarlo al recibir. El Tú y Yo y las paletas se cuentan por bolsas en
 * total: qué sabor es cada una se dice después, al ordenarlas.
 */
export default function LlegoProduccion({ filas }: { filas: Pendiente[] }) {
  const router = useRouter();
  const [cuentas, setCuentas] = useState<Record<string, Cuenta>>(() => Object.fromEntries(filas.map((f) => {
    if (!deBolsas(f)) return [f.key, { bolsas: 0, sueltos: f.unidades }];
    const { bolsas, resto } = enBolsas(f.unidades);
    return [f.key, { bolsas, sueltos: f.clase === "fam" ? resto : 0 }];
  })));
  const [falta, setFalta] = useState<Record<string, boolean>>({}); // true = lo que falta viene después
  const [familia, setFamilia] = useState<Record<string, FamiliaId>>({});
  const [error, setError] = useState("");
  const [guardando, empezar] = useTransition();
  const total = (f: Pendiente) => cuentas[f.key].bolsas * BOLSA + cuentas[f.key].sueltos;
  const dif = (f: Pendiente) => total(f) - f.unidades;
  const sinFamilia = filas.find((f) => f.clase === "fam" && !f.familia && !familia[f.key]), sinDecir = filas.find((f) => dif(f) < 0 && falta[f.key] === undefined);
  const poner = (f: Pendiente, k: keyof Cuenta, v: string) => setCuentas((c) => ({ ...c, [f.key]: { ...c[f.key], [k]: Math.min(Number(v.replace(/\D/g, "")) || 0, 100_000) } }));
  const guardar = () => empezar(async () => {
    setError("");
    const r = await recibir(filas.map((f) => ({ key: f.key, unidades: total(f), vistas: f.unidades, todo: !(dif(f) < 0 && falta[f.key]), familia: familia[f.key] ?? null })));
    if (r.ok) { router.push("/bodega/recibir?ok=1"); router.refresh(); window.scrollTo({ top: 0 }); } else setError(r.error);
  });

  const Campo = (f: Pendiente, k: keyof Cuenta, nombre: string) => (
    <label className="text-center text-[13px] text-slate-500">
      <input type="text" inputMode="numeric" aria-label={`${nombre} de ${f.nombre}`} value={n0(cuentas[f.key][k])} onFocus={(e) => e.target.select()} onChange={(e) => poner(f, k, e.target.value)} className="l-in l-num !w-[84px] !px-1 text-center !text-xl" />
      <br />{nombre.toLowerCase()}
    </label>
  );
  return (
    <div className="mt-1">
      <p className="text-slate-500">Cuenta lo que llegó y cambia lo que no calce.</p>
      <ul className="mt-4 space-y-3">
        {filas.map((f) => {
          const d = dif(f);
          return (
            <li key={f.key} className="l-carta">
              <div className="flex items-start gap-3">
                <Foto nombre={f.fotoNombre} url={f.fotoUrl ?? null} />
                <span className="min-w-0 flex-1 leading-tight">
                  <b className="text-lg">{f.nombre}</b><br />
                  <span className="text-sm text-slate-500">Producción anotó {n0(f.unidades)}{deBolsas(f) ? ` helados, ${enTexto(f.unidades)}` : f.clase === "postre" ? `, ${n0(Math.floor(f.unidades / PACK_POSTRE))} packs${f.unidades % PACK_POSTRE ? ` y ${f.unidades % PACK_POSTRE} sueltos` : ""}` : ""}</span>
                </span>
              </div>
              {f.sabores.length > 0 && <p className="mt-2 text-[15px] text-slate-500">Hicieron {f.sabores.join(", ").toLowerCase()}. Cuántos salieron de cada uno se ve al ordenar.</p>}
              {f.clase === "fam" && !f.familia && (
                <div className="mt-3 flex items-center gap-2"><span className="font-bold">¿De qué son?</span>
                  {(["leche", "agua"] as const).map((x) => <button key={x} type="button" aria-pressed={familia[f.key] === x} onClick={() => setFamilia((s) => ({ ...s, [f.key]: x }))} className="l-op capitalize">{x}</button>)}
                </div>
              )}
              <div className="mt-3 flex items-start gap-3">
                {deBolsas(f) && Campo(f, "bolsas", "Bolsas")}
                {f.clase !== "unico" && Campo(f, "sueltos", deBolsas(f) ? "Sueltos" : "Unidades")}
                <span className={`min-w-0 flex-1 pt-3 text-right font-bold ${d ? "text-[#8a4a00] dark:text-[#ffc27a]" : "text-[#125c30] dark:text-green-300"}`}>{d < 0 ? `${n0(-d)} menos` : d > 0 ? `${n0(d)} más` : "Calza"}</span>
              </div>
              {d < 0 && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button type="button" aria-pressed={falta[f.key] === false} onClick={() => setFalta((s) => ({ ...s, [f.key]: false }))} className="l-op">Es todo</button>
                  <button type="button" aria-pressed={falta[f.key] === true} onClick={() => setFalta((s) => ({ ...s, [f.key]: true }))} className="l-op">Falta traer más</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {error && <div className="mt-4"><Alerta>{error}</Alerta></div>}
      <button type="button" disabled={guardando || Boolean(sinFamilia) || Boolean(sinDecir)} onClick={guardar} className="l-b mt-5">
        {guardando ? "Guardando…" : sinFamilia ? "Elige si son de leche o de agua" : sinDecir ? `¿Falta traer más de ${sinDecir.nombre}?` : filas.every((f) => dif(f) === 0) ? "Llegó todo" : "Guardar lo que llegó"}
      </button>
    </div>
  );
}
