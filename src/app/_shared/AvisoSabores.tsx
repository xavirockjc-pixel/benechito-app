// Recordatorio diario de sabores: mientras nadie haya marcado hoy "Listo, revisé
// los sabores", aparece arriba en la caja y en bodega. Así no entran pedidos web
// de sabores que no hay (en la tienda todo sale disponible hasta que se marca).
import Link from "next/link";
import { prisma } from "@/lib/prisma";

const ZONA = "America/Santiago";
const diaChile = (d: Date) => d.toLocaleDateString("es-CL", { timeZone: ZONA });

export default async function AvisoSabores({ href, corto = false }: { href: string; corto?: boolean }) {
  const empresa = await prisma.empresa.findFirst({ select: { saboresRevisadosEn: true } });
  const revisadoHoy = !!empresa?.saboresRevisadosEn && diaChile(empresa.saboresRevisadosEn) === diaChile(new Date());
  if (revisadoHoy) return null;
  if (corto) return (
    <Link href={href} className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-[#ffe2bd] px-4 py-3 text-[15px] font-bold text-[#5a3000]">
      Falta marcar los sabores de hoy<span className="shrink-0 font-extrabold underline">Marcar</span>
    </Link>
  );
  return (
    <Link
      href={href}
      className="flex items-center justify-between gap-3 border-b border-amber-300 bg-amber-100 px-4 py-2.5 text-sm text-amber-900 active:bg-amber-200"
    >
      <span>⏰ <b>Falta marcar los sabores disponibles de hoy.</b> Marca lo que no hay, para que no lo pidan en la tienda.</span>
      <span className="shrink-0 rounded-full bg-amber-500 px-3 py-1 text-xs font-extrabold text-white">Revisar →</span>
    </Link>
  );
}
