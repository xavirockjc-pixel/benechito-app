"use client";

import { useState, useTransition } from "react";
import { guardarNumeros, probarAviso, type Resultado } from "./actions";

const bonito = (n: string) => n.replace(/^56(9)(\d{4})(\d{4})$/, "$1 $2 $3");
const solo9 = (v: string) => v.replace(/\D/g, "").slice(-9);

/** Los números que reciben avisos, cada uno con su prueba. El del dueño es el principal. */
export default function Formulario({ dueno, local, vendedor, manda, minutos }: { dueno: string; local: string[]; vendedor: string[]; manda: string; minutos: number }) {
  const [d, setD] = useState(bonito(dueno)), [l1, setL1] = useState(bonito(local[0] ?? "")), [l2, setL2] = useState(bonito(local[1] ?? "")), [v, setV] = useState(bonito(vendedor[0] ?? ""));
  const [r, setR] = useState<Resultado | null>(null);
  const [guardando, guardar] = useTransition();
  const cambio = (f: (x: string) => void) => (x: string) => { setR(null); f(x); };

  return (
    <form action={() => guardar(async () => setR(await guardarNumeros({ dueno: d, local: [l1, l2], vendedor: [v] })))} className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <Numero grande etiqueta="Tu WhatsApp" ayuda={`Te llega si en ${minutos} minutos nadie toma un pedido.`} valor={d} cambiar={cambio(setD)} manda={manda} paraDueno />
      </section>
      <details className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" open={Boolean(local[0] || vendedor[0])}>
        <summary className="cursor-pointer font-bold text-slate-800">Avisar también apenas entra un pedido</summary>
        <div className="mt-3 space-y-4">
          <Numero etiqueta="WhatsApp de quien prepara" valor={l1} cambiar={cambio(setL1)} manda={manda} />
          <Numero etiqueta="Otra persona que prepara" valor={l2} cambiar={cambio(setL2)} manda={manda} />
          <Numero etiqueta="WhatsApp de quien reparte" ayuda="Solo pedidos con reparto." valor={v} cambiar={cambio(setV)} manda={manda} />
        </div>
      </details>
      <button disabled={guardando} className="w-full rounded-xl bg-[#1479c4] py-3 text-base font-extrabold text-white active:brightness-110 disabled:opacity-60">{guardando ? "Guardando…" : "Guardar"}</button>
      {r && <p role="status" className={`text-sm font-bold ${r.ok ? "text-green-700" : "text-red-700"}`}>{r.texto}</p>}
    </form>
  );
}

function Numero({ etiqueta, ayuda, valor, cambiar, manda, grande = false, paraDueno = false }: { etiqueta: string; ayuda?: string; valor: string; cambiar: (v: string) => void; manda: string; grande?: boolean; paraDueno?: boolean }) {
  const [r, setR] = useState<Resultado | null>(null);
  const [probando, probar] = useTransition();
  const mismo = solo9(valor).length === 9 && solo9(valor) === solo9(manda);
  return (
    <div>
      <label className={`block font-bold text-slate-800 ${grande ? "text-lg" : "text-sm"}`}>{etiqueta}
        {ayuda && <span className="block text-sm font-normal text-slate-500">{ayuda}</span>}
        <span className="mt-1 flex gap-2">
          <input value={valor} onChange={(e) => { setR(null); cambiar(e.target.value); }} type="tel" inputMode="tel" autoComplete="off" maxLength={18} placeholder="9 1234 5678"
            className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base font-semibold text-slate-900 outline-none focus:border-[#1479c4]" />
          <button type="button" disabled={probando || !valor.trim()} onClick={() => probar(async () => setR(await probarAviso(valor, paraDueno)))}
            className="shrink-0 rounded-lg border-2 border-[#1479c4] px-3 text-sm font-extrabold text-[#0f5f9c] disabled:border-slate-300 disabled:text-slate-400">{probando ? "Mandando…" : "Probar aviso"}</button>
        </span>
      </label>
      {mismo ? <p className="mt-1.5 text-sm font-bold text-amber-800">Este es el WhatsApp de la empresa, el que manda los avisos. Ahí no suena: escribe otro número.</p>
        : r && <p role="status" className={`mt-1.5 text-sm font-bold ${r.ok ? "text-green-700" : "text-red-700"}`}>{r.texto}</p>}
    </div>
  );
}
