import { redirect } from "next/navigation";

/** El conteo del local ahora vive en Stock (/caja/stock). Se deja por los accesos guardados. */
export default function CierreStockLocal() {
  redirect("/caja/stock?contar=hoy");
}
