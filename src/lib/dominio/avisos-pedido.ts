import { prisma } from "@/lib/prisma";
import { site } from "@/lib/config";
import { enviarWhatsApp, normalizarTelefono, numeroConectado } from "@/lib/whatsapp";

/**
 * Aviso por WhatsApp al equipo apenas entra un pedido de la página. Es opcional: a quien
 * prepara le avisa la Caja abierta. Los números se escriben en Pedidos online > Avisos;
 * si están vacíos no se manda nada. El aviso al dueño va aparte, en aviso-dueno.ts.
 * Ojo: si el aviso va al mismo número que lo manda, queda como mensaje propio y NO suena.
 */

const lista = (v?: string | null) => [...new Set((v ?? "").split(",").map((x) => normalizarTelefono(x)).filter(Boolean))];

/** Celular chileno listo para guardar (569XXXXXXXX), o null si está mal escrito. */
export function celular(v: string): string | null {
  const n = normalizarTelefono(v);
  return /^569\d{8}$/.test(n) ? n : null;
}
export const terminaEn = (n: string) => `…${n.slice(-4)}`;

export async function leerNumeros() {
  const a = await prisma.ajusteAvisos.findUnique({ where: { id: "unico" } });
  return { local: lista(a?.local), vendedor: lista(a?.vendedor), dueno: a?.dueno ?? "" };
}

/** A quién le llega apenas entra. Reparto: el vendedor (el de Avisos o el puesto en EasyPanel) y, si no hay, el local. */
export async function destinosPedido(paraVendedor: boolean): Promise<string[]> {
  const n = await leerNumeros();
  if (!paraVendedor) return n.local;
  return [n.vendedor, lista(process.env.NOTIF_VENDEDOR_WHATSAPP), n.local].find((x) => x.length > 0) ?? [];
}

/** El número que manda los WhatsApp. `seguro` = lo dijo el servidor de WhatsApp; si no, es el de la empresa. */
export async function numeroQueManda(): Promise<{ numero: string; seguro: boolean; enLinea: boolean | null }> {
  const c = await numeroConectado();
  return { numero: c?.numero || normalizarTelefono(site.whatsapp), seguro: Boolean(c?.numero), enLinea: c ? c.enLinea : null };
}

/** Por qué no salió, en palabras simples. */
export function porque(motivo: string): string {
  if (motivo === "sin_configurar") return "falta conectar el WhatsApp en el servidor";
  if (motivo === "sin_whatsapp") return "ese número no tiene WhatsApp";
  if (motivo === "desconectado") return "el WhatsApp que manda está desconectado";
  if (motivo === "tiempo") return "el servidor de WhatsApp no respondió a tiempo";
  if (motivo === "error_red") return "el servidor de WhatsApp no respondió";
  if (motivo === "http_401" || motivo === "http_403") return "la clave del WhatsApp del servidor no sirve";
  if (motivo === "http_404") return "no se encontró el WhatsApp conectado en el servidor";
  if (motivo === "sin_telefono") return "falta el número";
  return `el servidor de WhatsApp lo rechazó (${motivo.replace("http_", "error ")})`;
}

/** Manda el aviso de un pedido y deja anotado en el pedido qué pasó. No lanza. */
export async function avisarPedido(pedidoId: string, paraVendedor: boolean, mensaje: string): Promise<void> {
  let estado: string | null = "fallo", detalle: string | null = "no se pudo mandar";
  try {
    const numeros = await destinosPedido(paraVendedor);
    if (numeros.length === 0) {
      await prisma.pedido.update({ where: { id: pedidoId }, data: { avisoEstado: null } });
      return;
    }
    const manda = await numeroQueManda();
    const r = await Promise.all(numeros.map(async (n) => ({ n, ...(await enviarWhatsApp({ telefono: n, mensaje })) })));
    const otros = r.filter((x) => x.n !== manda.numero);
    const bien = otros.filter((x) => x.ok), mal = r.filter((x) => !x.ok);
    detalle = mal.length ? mal.map((x) => `${terminaEn(x.n)}: ${porque(x.motivo)}`).join("; ") : null;
    estado = bien.length ? (mal.length ? "parcial" : "enviado") : otros.length === 0 && r.some((x) => x.ok) ? "mismo" : "fallo";
  } catch (e) {
    console.error("[aviso pedido]", e);
  }
  await prisma.pedido.update({ where: { id: pedidoId }, data: { avisoEstado: estado, avisoDetalle: detalle?.slice(0, 300) ?? null, avisoEn: new Date() } }).catch(() => {});
}

/** Mensaje de prueba, solo a ese número. */
export async function probarNumero(numero: string, paraDueno = false): Promise<{ ok: boolean; texto: string }> {
  const n = celular(numero);
  if (!n) return { ok: false, texto: "Escribe el celular completo, por ejemplo 9 1234 5678." };
  const manda = await numeroQueManda();
  if (n === manda.numero) return { ok: false, texto: "Ese es el número que manda los avisos, así que ahí no suenan. Escribe otro." };
  const r = await enviarWhatsApp({ telefono: n, mensaje: paraDueno ? "⏰ Prueba de Benechito: así te va a llegar el aviso cuando nadie tome un pedido de la página." : "🔔 Prueba de Benechito: así va a llegar el aviso cuando entre un pedido de la página." });
  return r.ok ? { ok: true, texto: "Salió. Mira si sonó en ese teléfono." } : { ok: false, texto: `No salió: ${porque(r.motivo)}.` };
}

/** Lo que se muestra en el pedido. null = no corresponde mostrar nada. */
export function textoAviso(p: { avisoEstado: string | null; avisoDetalle: string | null; avisoEn: Date | null; createdAt: Date }): { ok: boolean; texto: string } | null {
  const hora = p.avisoEn?.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
  switch (p.avisoEstado) {
    case "enviado": return { ok: true, texto: `Aviso por WhatsApp enviado a las ${hora}` };
    case "parcial": return { ok: false, texto: `El aviso por WhatsApp salió, pero no a todos. ${p.avisoDetalle ?? ""}` };
    case "mismo": return { ok: false, texto: "El aviso por WhatsApp llegó al mismo número que lo manda, y ahí no suena." };
    case "fallo": return { ok: false, texto: `El aviso por WhatsApp no salió. ${p.avisoDetalle ?? ""}` };
    // Se cortó a medias (por ejemplo, se reinició el servidor).
    case "enviando": return Date.now() - p.createdAt.getTime() > 120_000 ? { ok: false, texto: "No se sabe si salió el aviso por WhatsApp." } : null;
    default: return null;
  }
}
