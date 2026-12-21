import { NextRequest, NextResponse } from "next/server";
import { enviarWhatsApp } from "@/lib/whatsapp";
import { estadoTurnosHoy, textoAvisoTurno, textoResumenDia, destinosEquipo, destinosDueno } from "@/lib/dominio/registro-diario";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Avisos del registro diario de producción (los llama n8n a la hora de cada turno).
 *
 *   GET /api/produccion/avisos?token=XXXX&tipo=turno&turno=1
 *     → si el 1er turno de hoy NO ha anotado nada, arma el aviso al equipo.
 *   GET /api/produccion/avisos?token=XXXX&tipo=resumen
 *     → resumen de la tarde para el dueño (fabricado, pago y stock).
 *
 * Sin `enviar=1` solo MUESTRA el texto (para revisarlo). Con `enviar=1` lo manda por
 * WhatsApp desde el número Benechito. Siempre pide PRODUCCION_TOKEN (variable del
 * servidor, que NO va escrita en GitHub): sin token no se ve ni sale nada.
 */
export async function GET(req: NextRequest) {
  const need = process.env.PRODUCCION_TOKEN;
  const got = req.nextUrl.searchParams.get("token") || req.headers.get("x-report-token") || "";
  // Siempre con token: el resumen trae nombres y pagos del equipo.
  if (!need || got !== need) return NextResponse.json({ ok: false, error: "token" }, { status: 401 });

  const tipo = req.nextUrl.searchParams.get("tipo") ?? "resumen";
  const enviar = req.nextUrl.searchParams.get("enviar") === "1";

  let texto = "";
  let destinos: string[] = [];
  if (tipo === "turno") {
    const turno = req.nextUrl.searchParams.get("turno") ?? "";
    const estado = (await estadoTurnosHoy()).find((t) => t.turno === turno);
    if (!estado) return NextResponse.json({ ok: false, error: "turno debe ser 1, 2 o 3" }, { status: 400 });
    if (estado.unidades > 0) return NextResponse.json({ ok: true, enviado: false, motivo: "el turno ya anotó", estado });
    texto = textoAvisoTurno(turno);
    destinos = destinosEquipo();
  } else if (tipo === "resumen") {
    texto = (await textoResumenDia()).texto;
    destinos = destinosDueno();
  } else {
    return NextResponse.json({ ok: false, error: "tipo debe ser turno o resumen" }, { status: 400 });
  }

  if (!enviar) return NextResponse.json({ ok: true, enviado: false, destinos: destinos.length, texto });
  if (destinos.length === 0) return NextResponse.json({ ok: false, enviado: false, motivo: "sin números configurados", texto });

  const resultados = [];
  for (const telefono of destinos) resultados.push(await enviarWhatsApp({ telefono, mensaje: texto }));
  return NextResponse.json({ ok: resultados.every((r) => r.ok), enviado: true, resultados: resultados.map((r) => r.motivo) });
}
