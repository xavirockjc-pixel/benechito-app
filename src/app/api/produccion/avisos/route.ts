import { NextRequest, NextResponse } from "next/server";
import { textoAvisoDiario, destinosAviso, horaAvisoDiario, avisoDiarioYaEnviado } from "@/lib/dominio/registro-diario";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Vista previa del aviso diario de producción (NO envía nada).
 *   GET /api/produccion/avisos?token=XXXX
 * Muestra lo que saldría hoy a la hora del aviso: "falta actualizar la producción"
 * si nadie ha anotado, o el resumen de lo que se hizo. El envío lo hace solo el programador
 * (src/instrumentation.ts) a la hora de PRODUCCION_AVISO_HORA.
 * Siempre pide PRODUCCION_TOKEN (variable del servidor, NO escrita en GitHub),
 * porque el resumen trae nombres y pagos del equipo.
 */
export async function GET(req: NextRequest) {
  const need = process.env.PRODUCCION_TOKEN;
  const got = req.nextUrl.searchParams.get("token") || req.headers.get("x-report-token") || "";
  if (!need || got !== need) return NextResponse.json({ ok: false, error: "token" }, { status: 401 });

  const { texto, unidades } = await textoAvisoDiario();
  return NextResponse.json({
    ok: true,
    hora: horaAvisoDiario() ?? "apagado",
    yaEnviadoHoy: await avisoDiarioYaEnviado(),
    numeros: destinosAviso().length,
    unidades,
    texto,
  });
}
