// Bodega: marca los sabores que hay, las promos y box activas y el precio por elegir sabor.
// Es la misma pestaña que tiene el local (/caja/sabores): la usa quien arma los pedidos.
import PanelSaboresTienda from "@/app/_shared/PanelSaboresTienda";

export const dynamic = "force-dynamic";

export default function SaboresBodegaPage() {
  return <PanelSaboresTienda volver={{ href: "/bodega", label: "Volver a bodega" }} pedidosHref="/bodega/pedidos" acento="#b45309" />;
}
