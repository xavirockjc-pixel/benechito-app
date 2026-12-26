import { redirect } from "next/navigation";

/** El cierre pasó a ser Contar. Se deja la dirección por si quedó guardada en un teléfono. */
export default function CierreBodega() { redirect("/bodega/contar"); }
