"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BOLSA, PACK_POSTRE, type FamiliaId } from "@/lib/dominio/bodega-familias";
import type { Pendiente } from "@/lib/dominio/bodega-datos";
import { recibir } from "../acciones";
import { Alerta, Foto, n0 } from "../Piezas";

const enBolsas = (f: Pendiente) => f.destino === "surtido" || f.destino === "unico";
const GRUPOS = [
  { titulo: "Bolsas surtidas y tradicional", de: enBolsas },
  { titulo: "Por sabor", de: (f: Pendiente) => f.clase === "sab" && !enBolsas(f) },
  { titulo: "Postres y otros", de: (f: Pendiente) => f.clase !== "sab" },
];

/** Cada fila parte con lo que anotó Producción; la persona cuenta y cambia lo que no calce. */
export default function LlegoProduccion({ filas }: { filas: Pendiente[] }) {
  const router = useRouter();
  const inicial = (f: Pendiente) => (enBolsas(f) ? Math.floor(f.unidades / BOLSA) : f.unidades);
  const [cant, setCant] = useState<Record<string, number>>(() => Object.fromEntries(filas.map((f) => [f.key, inicial(f)])));
  const [familia, setFamilia] = useState<Record<string, FamiliaId>>({});
  const [error, setError] = useState("");
  const [guardando, empezar] = useTransition();
  const cambio = filas.some((f) => cant[f.key] !== inicial(f)), falta = filas.find((f) => f.destino === "elegir" && !familia[f.key] && cant[f.key] > 0);
  const guardar = () => empezar(async () => {
    setError("");
    const r = await recibir(filas.map((f) => ({ key: f.key, unidades: cant[f.key] * (enBolsas(f) ? BOLSA : 1), familia: familia[f.key] ?? null })).filter((x) => x.unidades > 0));
    if (r.ok) { router.push("/bodega/recibir?ok=1"); router.refresh(); window.scrollTo({ top: 0 }); } else setError(r.error);
  });
  const poner = (f: Pendiente, v: string) => setCant((c) => ({ ...c, [f.key]: Math.min(Number(v.replace(/\D/g, "")) || 0, enBolsas(f) ? Math.floor(f.unidades / BOLSA) : f.unidades) }));
  const pista = (f: Pendiente) => {
    const n = cant[f.key];
    if (enBolsas(f)) return `${n0(f.unidades)} helados${f.unidades % BOLSA ? `, ${f.unidades % BOLSA} quedan para la próxima bolsa` : ""}`;
    if (f.destino === "postre") return [`${n0(Math.floor(n / PACK_POSTRE))} packs de 16`, n % PACK_POSTRE ? `${n % PACK_POSTRE} sueltos` : ""].filter(Boolean).join(" y ");
    if (f.clase === "sab" && f.familia) return `${{ tuyyo: "Tú y Yo", leche: "Paleta de leche", agua: "Paleta de agua" }[f.familia]}${n >= BOLSA ? `, ${n0(Math.floor(n / BOLSA))} bolsas` : ""}`;
    return "";
  };

  return (
    <div className="mt-1">
      <p className="text-slate-500">Cuenta y cambia lo que no calce. Lo que no recibas sigue pendiente.</p>
      {GRUPOS.map((g) => {
        const lista = filas.filter(g.de);
        return lista.length > 0 && (
          <section key={g.titulo} className="mt-5">
            <h2 className="mb-2 text-xl">{g.titulo}</h2>
            <ul className="l-carta divide-y divide-slate-200 py-1">
              {lista.map((f) => (
                <li key={f.key} className="py-3">
                  <div className="flex items-center gap-3">
                    <Foto nombre={f.fotoNombre} />
                    <span className="min-w-0 flex-1 leading-tight"><b>{f.nombre}</b>{pista(f) && <><br /><span className="text-sm text-slate-500">{pista(f)}</span></>}</span>
                    <label className="shrink-0 text-center text-[13px] text-slate-500">
                      <input type="text" inputMode="numeric" aria-label={`Cuánto llegó de ${f.nombre}`} value={n0(cant[f.key])} onFocus={(e) => e.target.select()} onChange={(e) => poner(f, e.target.value)} className="l-in l-num !w-[88px] !px-1 text-center !text-xl" />
                      <br />{enBolsas(f) ? "bolsas" : f.clase === "sab" ? "helados" : "unidades"}
                    </label>
                  </div>
                  {f.destino === "elegir" && (
                    <div className="mt-2 flex items-center gap-2"><span className="font-bold">¿De qué es?</span>
                      {(["leche", "agua"] as const).map((x) => <button key={x} type="button" aria-pressed={familia[f.key] === x} onClick={() => setFamilia((s) => ({ ...s, [f.key]: x }))} className="l-op capitalize">{x}</button>)}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {error && <div className="mt-4"><Alerta>{error}</Alerta></div>}
      <button type="button" disabled={guardando || Boolean(falta) || !filas.some((f) => cant[f.key] > 0)} onClick={guardar} className="l-b mt-5">{guardando ? "Guardando…" : falta ? `Elige leche o agua en ${falta.nombre}` : cambio ? "Guardar lo que llegó" : "Llegó todo"}</button>
    </div>
  );
}
