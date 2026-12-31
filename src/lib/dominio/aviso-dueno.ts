import { prisma } from "@/lib/prisma";
import { enviarWhatsApp } from "@/lib/whatsapp";
import { totalPedido } from "@/lib/dominio/cobro-pedido";
import { porque } from "@/lib/dominio/avisos-pedido";
import { MINUTOS_DEMORA, vaAtrasado } from "@/lib/dominio/demora-pedido";

/**
 * WhatsApp al dueño cuando un pedido de la página lleva 5 minutos y nadie lo
 * aceptó ni lo empezó. Lo revisa el servidor cada minuto: no depende de que la Caja
 * esté abierta. Queda anotado en el pedido, así que sale una sola vez aunque se reinicie.
 */
const SIN_TOMAR = ["solicitud"];
const INTENTOS = 3;

export async function avisarDemoras(ahora = new Date()): Promise<number> {
  const a = await prisma.ajusteAvisos.findUnique({ where: { id: "unico" } });
  if (!a?.dueno || !a.duenoDesde) return 0;
  // Si el servidor se apagó justo mientras mandaba, no se sabe si salió: queda anotado y no se repite.
  await prisma.pedido.updateMany({ where: { demoraEstado: "enviando", demoraEn: { lt: new Date(ahora.getTime() - 10 * 60_000) } }, data: { demoraEstado: "duda" } });
  const candidatos = await prisma.pedido.findMany({
    where: {
      canal: "online", estado: { in: SIN_TOMAR },
      // También los de reparto, que confirma el vendedor. De esos, los viejos no: antes no se avisaban y saldrían todos juntos.
      AND: [{ OR: [{ destino: null }, { destino: { not: "reparto" } }, { createdAt: { gte: new Date(ahora.getTime() - 2 * 86_400_000) } }] }],
      // Solo los que entraron después de activar el aviso: los viejos no se avisan.
      createdAt: { gte: a.duenoDesde },
      // Sin avisar, o que no salió: se prueba de nuevo a los 5 minutos, tres veces como mucho.
      OR: [{ demoraEstado: null }, { demoraEstado: "fallo", demoraIntentos: { lt: INTENTOS }, demoraEn: { lte: new Date(ahora.getTime() - 5 * 60_000) } }],
    },
    orderBy: { createdAt: "asc" }, take: 50,
    include: { negocio: { select: { nombreNegocio: true } }, items: { include: { producto: { select: { nombre: true } } } } },
  });
  // Se aparta cada pedido antes de mandar: si lo tomaron recién, o si ya lo está avisando otro proceso, no va.
  const pedidos = [];
  for (const p of candidatos.filter((x) => vaAtrasado(x, ahora))) {
    const r = await prisma.pedido.updateMany({
      where: { id: p.id, estado: { in: SIN_TOMAR }, demoraEstado: p.demoraEstado, demoraIntentos: p.demoraIntentos },
      data: { demoraEstado: "enviando", demoraEn: ahora, demoraIntentos: { increment: 1 } },
    });
    if (r.count === 1) pedidos.push(p);
  }
  if (pedidos.length === 0) return 0;

  const detalle = pedidos.map((p) => {
    const items = p.items.map((i) => `• ${i.cantidad} ${i.producto.nombre}${i.sabor ? ` (${i.sabor})` : ""}`).join("\n");
    const hora = p.createdAt.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false });
    const dia = p.createdAt.toDateString() === ahora.toDateString() ? "" : ` el ${p.createdAt.toLocaleDateString("es-CL", { weekday: "long" })}`;
    return `*${p.negocio.nombreNegocio}*, ${p.destino === "reparto" ? `reparto${p.comuna ? ` en ${p.comuna}` : ""}` : "retira en el local"}, entró${dia} a las ${hora}\n${items}\nTotal $${totalPedido(p.items).toLocaleString("es-CL")}${p.pagado ? ", pagado" : ""}`;
  });
  const mensaje = `⏰ ${pedidos.length === 1 ? "Nadie ha tomado este pedido" : `Nadie ha tomado estos ${pedidos.length} pedidos`} de la página:\n\n${detalle.join("\n\n")}\n\nFalta confirmarlo${pedidos.length > 1 ? "s" : ""} en ${[pedidos.some((p) => p.destino !== "reparto") ? "Pedidos de la Caja" : "", pedidos.some((p) => p.destino === "reparto") ? "Pedidos online del vendedor" : ""].filter(Boolean).join(" y en ")}.`;
  const r = await enviarWhatsApp({ telefono: a.dueno, mensaje });
  await prisma.pedido.updateMany({
    where: { id: { in: pedidos.map((p) => p.id) } },
    // Si WhatsApp no contestó a tiempo puede que igual haya salido: no se repite.
    data: { demoraEstado: r.ok ? "enviado" : r.motivo === "tiempo" ? "duda" : "fallo", demoraDetalle: r.ok ? null : porque(r.motivo).slice(0, 300) },
  });
  return pedidos.length;
}

/** Lo que ve el dueño en el pedido. */
export function textoDemora(p: { demoraEstado: string | null; demoraDetalle: string | null; demoraEn: Date | null }): { ok: boolean; texto: string } | null {
  const hora = p.demoraEn?.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false });
  if (p.demoraEstado === "enviado") return { ok: true, texto: `A los ${MINUTOS_DEMORA} minutos nadie lo había tomado. Te avisé a las ${hora}.` };
  if (p.demoraEstado === "fallo") return { ok: false, texto: `Nadie lo tomó a tiempo y el aviso a tu WhatsApp no salió: ${p.demoraDetalle ?? "no se pudo mandar"}.` };
  if (p.demoraEstado === "duda") return { ok: false, texto: "Nadie lo tomó a tiempo. No se sabe si te llegó el aviso." };
  return null;
}
