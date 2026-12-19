// Local: marca los sabores que hay hoy, las promos y box activas y el precio por elegir sabor.
// Es la misma pestaña que tiene bodega (/bodega/sabores): la usa quien arma los pedidos.
import PanelSaboresTienda from "@/app/_shared/PanelSaboresTienda";

export const dynamic = "force-dynamic";

export default function SaboresCajaPage() {
  return <PanelSaboresTienda volver={{ href: "/caja", label: "Volver a la caja" }} pedidosHref="/caja/pedidos" acento="#1479c4" />;
}
