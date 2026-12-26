import { redirect } from "next/navigation";

/** Las fotos se ponen ahora en Productos, junto con agregar y quitar. */
export default function FotosProductosPage() {
  redirect("/caja/inventario");
}
