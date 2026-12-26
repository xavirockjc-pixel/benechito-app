import { ESTADOS_CERRADOS } from "@/lib/dominio/pedidos";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_CAJA, ROLES_FULL } from "@/lib/dominio/permisos";

export const dynamic = "force-dynamic";

/**
 * Pedidos del local para la alarma de la Caja: cuántos hay pendientes y CUÁLES nadie
 * ha empezado. Se comparan uno a uno (no solo la cantidad): así suena también cuando
 * entra un pedido mientras se entrega otro.
 */
export async function GET() {
  const rol = (await usuarioActual())?.rol ?? "";
  if (!ROLES_CAJA.includes(rol) && !ROLES_FULL.includes(rol)) return NextResponse.json({ error: "sesion" }, { status: 401 });
  const pedidos = await prisma.pedido.findMany({
    // Mismo filtro que la lista de Pedidos del local: el reparto de ruta es del vendedor.
    where: { estado: { notIn: ESTADOS_CERRADOS }, OR: [{ destino: { not: "reparto" } }, { destino: null }] },
    select: { id: true, estado: true },
  });
  return NextResponse.json(
    { pendientes: pedidos.length, nuevos: pedidos.filter((p) => p.estado === "solicitud").map((p) => p.id) },
    { headers: { "cache-control": "no-store" } },
  );
}
