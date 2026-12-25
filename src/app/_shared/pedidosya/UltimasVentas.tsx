import { ultimasVentas } from "@/lib/dominio/pedidosya-datos";
import { PYA_CSS } from "./estilos";

const fecha = (d: Date) => new Date(d).toLocaleDateString("es-CL", { weekday: "short", day: "2-digit", month: "short" });

/** Lista corta de lo último anotado, para la caja: sin comisiones ni pagos. */
export default async function UltimasVentas() {
  const ventas = await ultimasVentas(8);
  if (ventas.length === 0) return null;
  return (
    <div className="pya" style={{ marginTop: 20 }}>
      <style dangerouslySetInnerHTML={{ __html: PYA_CSS }} />
      <p className="pya-lbl">Últimas anotadas</p>
      {ventas.map((v) => (
        <div key={v.ventaId} className="pya-prod">
          <span className="pya-nom">{v.detalle || "Venta"}<small>{fecha(v.fecha)}{v.numero ? ` · N° ${v.numero}` : ""}</small></span>
          <b>{v.total.toLocaleString("es-CL")}</b>
        </div>
      ))}
    </div>
  );
}
