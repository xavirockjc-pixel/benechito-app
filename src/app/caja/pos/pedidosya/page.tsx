import { POS_CSS } from "../estilos";
import FormVenta from "@/app/_shared/pedidosya/FormVenta";
import UltimasVentas from "@/app/_shared/pedidosya/UltimasVentas";

// Venta de PedidosYa desde la máquina del local (Chrome viejo): mismo formulario que la caja.
export const dynamic = "force-dynamic";

export default async function PedidosYaPOS({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="posx-root">
      <style dangerouslySetInnerHTML={{ __html: POS_CSS }} />
      <header className="posx-head">
        <a href="/caja/pos" className="posx-head-back">←</a>
        <div className="posx-head-brand"><span className="posx-title">🛵 Venta de PedidosYa</span></div>
      </header>
      <nav className="posx-nav">
        <a href="/caja/pos">🛒 Vender</a>
        <a href="/caja/pos/ventas">🧾 Ventas del día</a>
        <a href="/caja/pos/pedidosya" className="posx-nav-on">🛵 PedidosYa</a>
        <a href="/caja/pos/nuevo">➕ Producto</a>
        <a href="/caja/pos/vecina">🏧 Caja Vecina</a>
      </nav>
      <div className="posx-sub">
        <div className="posx-sub-inner">
          <FormVenta volver="/caja/pos/pedidosya" ok={sp.ok === "1"} error={sp.error} />
          <UltimasVentas />
        </div>
      </div>
    </div>
  );
}
