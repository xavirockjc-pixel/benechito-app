import Link from "next/link";
import { turnoCajaVecinaHoy } from "@/lib/dominio/caja-vecina-hoy";
import CierreCajaVecinaForm from "./CierreCajaVecinaForm";

export const dynamic = "force-dynamic";

export default async function CierreCajaVecinaPage({ searchParams }: { searchParams?: Promise<{ error?: string }> }) {
  const sp = (await searchParams) ?? {};
  const { abiertaAhora, abiertaDesdeAntes, apertura, resumen: r } = await turnoCajaVecinaHoy();
  const desdeTxt = apertura ? new Date(apertura.fecha).toLocaleDateString("es-CL", { weekday: "long", day: "2-digit", month: "long" }) : "";

  return (
    <div className="mx-auto max-w-md">
      <Link href="/caja/vecina" className="text-sm font-semibold text-[#1479c4]">← Volver a Caja Vecina</Link>
      <h1 className="mt-1 text-xl font-extrabold text-slate-900">🔒 Cerrar Caja Vecina</h1>
      <p className="mb-4 text-sm text-slate-500">Escribe el efectivo que hay y el cupo que muestra la máquina.</p>

      {!abiertaAhora ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
          ✅ La Caja Vecina ya está cerrada. <Link href="/caja/vecina" className="font-semibold text-[#1479c4]">Volver</Link>
        </p>
      ) : (
        <>
          {sp.error === "montos" && (
            <p className="mb-3 rounded-xl border border-red-300 bg-red-50 p-3 text-[13px] font-semibold text-red-700">Faltó escribir el efectivo o el cupo. Escribe los dos para cerrar.</p>
          )}
          {abiertaDesdeAntes && (
            <p className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-[13px] font-semibold text-amber-800">
              Esta caja quedó abierta desde el {desdeTxt}.
            </p>
          )}
          <CierreCajaVecinaForm
            efectivoInicial={r.efectivoInicial} cupoInicial={r.cupoInicial}
            agregadoAntes={r.agregado} sacadoAntes={r.sacado}
          />
        </>
      )}
    </div>
  );
}
