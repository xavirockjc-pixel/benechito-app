import { NextResponse } from "next/server";
import { usuarioActual } from "@/lib/auth";
import { ROLES_CAJA, ROLES_FULL } from "@/lib/dominio/permisos";
import { pendientesDelLocal } from "@/lib/dominio/promos-vendedor";

export const dynamic = "force-dynamic";

/**
 * Pedidos del local para la alarma de la Caja: cuántos hay pendientes y CUÁLES nadie
 * ha empezado. Se comparan uno a uno (no solo la cantidad): así suena también cuando
 * entra un pedido mientras se entrega otro. Las promos por armar para el vendedor también suenan.
 */
export async function GET() {
  const rol = (await usuarioActual())?.rol ?? "";
  if (!ROLES_CAJA.includes(rol) && !ROLES_FULL.includes(rol)) return NextResponse.json({ error: "sesion" }, { status: 401 });
  return NextResponse.json(await pendientesDelLocal(), { headers: { "cache-control": "no-store" } });
}
