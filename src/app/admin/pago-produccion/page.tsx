import Link from "next/link";
import PagoSemanalProduccion from "@/app/_shared/PagoSemanalProduccion";

export const dynamic = "force-dynamic";

/**
 * Pago semanal por producción (central): cuánto se fabricó, quién trabajó y cuánto
 * se le debe a cada uno, día a día, con la suma para pagar el viernes.
 * Mismos números que ve el turno en la app de Producción.
 */
export default async function PagoProduccionAdmin({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const { s } = await searchParams;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">💵 Pago semanal por producción</h1>
        <p className="text-sm text-slate-500">
          Lo que registró cada turno en Producción × el precio de pago. Semana de sábado a viernes; se paga el viernes.
          Para registrar el pago usa <Link href="/admin/sueldos" className="font-bold text-[#1479c4]">Pagos al equipo</Link>.
        </p>
      </div>
      <PagoSemanalProduccion semana={s} baseHref="/admin/pago-produccion" linkTarifas="/admin/sueldos" />
    </div>
  );
}
