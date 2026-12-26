"use client";

import { useFormStatus } from "react-dom";

/** Un sabor: un toque lo marca agotado o lo vuelve a poner. */
export default function BotonSabor({ nombre, hay }: { nombre: string; hay: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button aria-pressed={hay} aria-label={`${nombre}: ${hay ? "hay" : "agotado"}`} disabled={pending}
      className={`flex h-full min-h-[52px] w-full flex-col items-center justify-center rounded-xl px-1.5 py-1.5 text-center text-[13px] font-bold leading-tight transition active:scale-95 ${hay ? "bg-green-100 text-green-900" : "bg-slate-200 text-slate-600"} ${pending ? "opacity-50" : ""}`}>
      <span className={hay ? "" : "line-through"}>{nombre}</span>
      <span aria-hidden className={hay ? "text-green-700" : "text-[11px] font-extrabold text-red-700"}>{hay ? "✓" : "Agotado"}</span>
    </button>
  );
}
