import FormVenta from "@/app/_shared/pedidosya/FormVenta";
import UltimasVentas from "@/app/_shared/pedidosya/UltimasVentas";

export const dynamic = "force-dynamic";

/** Caja: anotar lo que se vendió en PedidosYa. No entra al cajón (ellos pagan después). */
export default async function PedidosYaCaja({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-xl font-extrabold text-slate-900">🛵 Venta de PedidosYa</h1>
      <p className="mb-3 text-sm text-slate-500">Anota cada pedido que sale por PedidosYa. Descuenta el stock y no se suma al efectivo de la caja.</p>
      <FormVenta volver="/caja/pedidosya" ok={sp.ok === "1"} error={sp.error} />
      <UltimasVentas />
    </div>
  );
}
