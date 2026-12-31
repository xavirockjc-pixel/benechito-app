import { NextResponse, type NextRequest } from "next/server";
import { CABECERA, claveSirve, resumenParaAfuera } from "@/lib/dominio/conexion-pedidos";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/pedidos/abiertos con la cabecera x-clave-pedidos: los pedidos abiertos y qué le falta a cada uno.
 * Solo lee. La clave va en la cabecera y no en la dirección, para que no quede en los registros.
 */
export async function GET(req: NextRequest) {
  const cabeceras = { "cache-control": "no-store" };
  if (!(await claveSirve(req.headers.get(CABECERA)))) return NextResponse.json({ ok: false }, { status: 401, headers: cabeceras });
  return NextResponse.json(await resumenParaAfuera(), { headers: cabeceras });
}
