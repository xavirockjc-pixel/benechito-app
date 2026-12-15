import Link from "next/link";
import { turnoCajaVecinaHoy } from "@/lib/dominio/caja-vecina-hoy";
import CierreCajaVecinaForm from "./CierreCajaVecinaForm";

export const dynamic = "force-dynamic";

export default async function CierreCajaVecinaPage() {
  // El turno abierto (desde la última apertura, aunque sea de un día anterior).
  const { abiertaAhora, abiertaDesdeAntes, apertura, resumen: r } = await turnoCajaVecinaHoy();
  const desdeTxt = apertura ? new Date(apertura.fecha).toLocaleDateString("es-CL", { weekday: "long", day: "2-digit", month: "long" }) : "";

  return (
    <div className="mx-auto max-w-md">
      <Link href="/caja/vecina" className="text-sm font-semibold text-[#0f7a44]">← Volver a Caja Vecina</Link>
      <h1 className="mt-1 text-xl font-extrabold text-slate-900">🔒 Cerrar Caja Vecina</h1>
      <p className="mb-4 text-sm text-slate-500">Cuenta el efectivo, lee el cupo de la máquina y compáralo con lo que debería haber.</p>

      {!abiertaAhora ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
          🔒 La Caja Vecina no está abierta. <Link href="/caja/vecina" className="font-semibold text-[#0f7a44]">Volver</Link>
        </p>
      ) : (
        <>
          {abiertaDesdeAntes && (
            <p className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-[13px] font-semibold text-amber-800">
              Esta caja quedó abierta desde el {desdeTxt}. Al cerrarla se cuentan todos los movimientos desde ese día.
            </p>
          )}
          <CierreCajaVecinaForm
            efectivoInicial={r.efectivoInicial} cupoInicial={r.cupoInicial}
            giros={r.giros} depositos={r.depositos} pagos={r.pagos} comision={r.comision}
            agregado={r.agregado} sacado={r.sacado}
            efectivoEsperado={r.efectivoEsperado} cupoEsperado={r.cupoEsperado}
          />
        </>
      )}
    </div>
  );
}
