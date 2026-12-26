"use client";

import { useState, useTransition } from "react";
import { comoPagar, type Cuenta } from "@/lib/dominio/pago-pedido";
import { guardarCuenta, type Resultado } from "./actions";

const TIPOS = ["Cuenta corriente", "Cuenta vista", "Cuenta RUT", "Cuenta de ahorro"];

/** Los datos de la cuenta y el mensaje tal como le llega al cliente. */
export default function Formulario({ inicial }: { inicial: Cuenta }) {
  const [c, setC] = useState(inicial), [r, setR] = useState<Resultado | null>(null);
  const [guardando, guardar] = useTransition();
  const campo = (k: keyof Cuenta, etiqueta: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block text-sm font-bold text-slate-800">{etiqueta}
      <input value={c[k]} onChange={(e) => { setR(null); setC({ ...c, [k]: e.target.value }); }} autoComplete="off" maxLength={80} {...extra}
        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base font-semibold text-slate-900 outline-none focus:border-[#1479c4]" />
    </label>
  );
  const mensaje = comoPagar({ medio: "transferencia", reparto: false, total: 12990, cuenta: c });
  return (
    <form onSubmit={(e) => { e.preventDefault(); guardar(async () => setR(await guardarCuenta(c))); }} className="space-y-4">
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        {campo("titular", "A nombre de")}
        {campo("rut", "RUT")}
        {campo("banco", "Banco")}
        <label className="block text-sm font-bold text-slate-800">Tipo de cuenta
          <select value={c.tipo} onChange={(e) => { setR(null); setC({ ...c, tipo: e.target.value }); }} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base font-semibold text-slate-900">
            <option value="">Elige</option>
            {TIPOS.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        {campo("numero", "Número de cuenta", { inputMode: "numeric" })}
        {campo("correo", "Correo para el comprobante (si quieres)", { type: "email" })}
      </section>
      {mensaje && (
        <section>
          <p className="text-sm font-bold text-slate-800">Así le llega al cliente</p>
          <p className="mt-1.5 whitespace-pre-line rounded-2xl rounded-tl-sm bg-[#e3f7dc] px-3.5 py-2.5 text-[15px] leading-snug text-[#12351b]">{mensaje}</p>
        </section>
      )}
      <button disabled={guardando} className="w-full rounded-xl bg-[#1479c4] py-3 text-base font-extrabold text-white active:brightness-110 disabled:opacity-60">{guardando ? "Guardando…" : "Guardar"}</button>
      {r && <p role="status" className={`text-sm font-bold ${r.ok ? "text-green-700" : "text-red-700"}`}>{r.texto}</p>}
    </form>
  );
}
