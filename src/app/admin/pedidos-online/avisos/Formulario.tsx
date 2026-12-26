"use client";

import { useState, useTransition } from "react";
import { guardarNumeros, probarAviso, type Resultado } from "./actions";

const bonito = (n: string) => n.replace(/^56(9)(\d{4})(\d{4})$/, "$1 $2 $3");
const solo9 = (v: string) => v.replace(/\D/g, "").slice(-9);

/** Los números que reciben el aviso, cada uno con su prueba. */
export default function Formulario({ local, vendedor, manda }: { local: string[]; vendedor: string[]; manda: string }) {
  const [l1, setL1] = useState(bonito(local[0] ?? "")), [l2, setL2] = useState(bonito(local[1] ?? "")), [v, setV] = useState(bonito(vendedor[0] ?? ""));
  const [r, setR] = useState<Resultado | null>(null);
  const [guardando, guardar] = useTransition();
  const cambio = (f: (x: string) => void) => (x: string) => { setR(null); f(x); };

  return (
    <form action={() => guardar(async () => setR(await guardarNumeros({ local: [l1, l2], vendedor: [v] })))} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <Numero etiqueta="WhatsApp de quien prepara los pedidos" ayuda="Si cambia la persona, cambias el número aquí." valor={l1} cambiar={cambio(setL1)} manda={manda} />
      <Numero etiqueta="Otra persona que prepara (opcional)" valor={l2} cambiar={cambio(setL2)} manda={manda} />
      <Numero etiqueta="WhatsApp de quien reparte (opcional)" ayuda="Solo pedidos con reparto. Si lo dejas vacío, le llegan a quien prepara." valor={v} cambiar={cambio(setV)} manda={manda} />
      <button disabled={guardando} className="w-full rounded-xl bg-[#1479c4] py-3 text-base font-extrabold text-white active:brightness-110 disabled:opacity-60">{guardando ? "Guardando…" : "Guardar números"}</button>
      {r && <p role="status" className={`text-sm font-bold ${r.ok ? "text-green-700" : "text-red-700"}`}>{r.texto}</p>}
    </form>
  );
}

function Numero({ etiqueta, ayuda, valor, cambiar, manda }: { etiqueta: string; ayuda?: string; valor: string; cambiar: (v: string) => void; manda: string }) {
  const [r, setR] = useState<Resultado | null>(null);
  const [probando, probar] = useTransition();
  const mismo = solo9(valor).length === 9 && solo9(valor) === solo9(manda);
  return (
    <div>
      <label className="block text-sm font-bold text-slate-800">{etiqueta}
        {ayuda && <span className="block text-xs font-normal text-slate-500">{ayuda}</span>}
        <span className="mt-1 flex gap-2">
          <input value={valor} onChange={(e) => { setR(null); cambiar(e.target.value); }} type="tel" inputMode="tel" autoComplete="off" maxLength={18} placeholder="9 1234 5678"
            className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base font-semibold text-slate-900 outline-none focus:border-[#1479c4]" />
          <button type="button" disabled={probando || !valor.trim()} onClick={() => probar(async () => setR(await probarAviso(valor)))}
            className="shrink-0 rounded-lg border-2 border-[#1479c4] px-3 text-sm font-extrabold text-[#0f5f9c] disabled:border-slate-300 disabled:text-slate-400">{probando ? "Mandando…" : "Probar aviso"}</button>
        </span>
      </label>
      {mismo ? <p className="mt-1.5 text-sm font-bold text-amber-800">Este es el número que manda los avisos, así que ahí no suenan. Escribe otro.</p>
        : r && <p role="status" className={`mt-1.5 text-sm font-bold ${r.ok ? "text-green-700" : "text-red-700"}`}>{r.texto}</p>}
    </div>
  );
}
