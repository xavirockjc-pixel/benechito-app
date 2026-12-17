import { prisma } from "@/lib/prisma";

// Sin letras que se confunden al dictarlas (I/1, O/0).
const ALFA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Código nuevo, fácil de dictar por WhatsApp: DIST-XXXXXX. */
export function nuevoCodigoDistribuidor(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  let s = "";
  for (const b of bytes) s += ALFA[b % ALFA.length];
  return `DIST-${s}`;
}

/** Normaliza lo que escribe el cliente: mayúsculas, sin espacios, con o sin "DIST-". */
export function normCodigoDistribuidor(c: unknown): string {
  const s = String(c ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!s) return "";
  return `DIST-${s.startsWith("DIST") ? s.slice(4) : s}`;
}

/** Negocio dueño del código (o null si no existe o fue apagado). */
export async function distribuidorPorCodigo(c: unknown) {
  const cod = normCodigoDistribuidor(c);
  if (cod.length !== 11) return null;
  return prisma.negocio.findUnique({
    where: { codigoDistribuidor: cod },
    select: { id: true, nombreNegocio: true, whatsapp: true },
  });
}
