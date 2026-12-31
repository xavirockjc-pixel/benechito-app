import { NextResponse } from "next/server";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL, ROLES_TERRENO } from "@/lib/dominio/permisos";
import { pedidosSinConfirmar } from "@/lib/dominio/pedidos-vendedor";

export const dynamic = "force-dynamic";

/** Pedidos con reparto para la alarma del vendedor: cuántos hay y cuáles nadie ha confirmado. */
export async function GET() {
  const rol = (await usuarioActual())?.rol ?? "";
  if (![...ROLES_TERRENO, ...ROLES_FULL].includes(rol)) return NextResponse.json({ error: "sesion" }, { status: 401 });
  return NextResponse.json(await pedidosSinConfirmar(), { headers: { "cache-control": "no-store" } });
}
