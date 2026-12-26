"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL } from "@/lib/dominio/permisos";
import { celular, numeroQueManda, probarNumero } from "@/lib/dominio/avisos-pedido";

async function dueno() {
  const u = await usuarioActual();
  if (!u || !ROLES_FULL.includes(u.rol)) redirect("/admin");
}
export type Resultado = { ok: boolean; texto: string };

/** Guarda a qué números llegan los avisos. Vacío = no se manda. */
export async function guardarNumeros(n: { dueno: string; local: string[]; vendedor: string[] }): Promise<Resultado> {
  await dueno();
  const limpiar = (xs: string[]) => {
    const llenos = xs.slice(0, 3).map((x) => String(x).trim()).filter(Boolean);
    const buenos = llenos.map(celular);
    return buenos.every((x): x is string => x !== null) ? [...new Set(buenos)].join(",") : null;
  };
  const miNumero = limpiar([n.dueno]), local = limpiar(n.local), vendedor = limpiar(n.vendedor);
  if (miNumero === null || local === null || vendedor === null) return { ok: false, texto: "Hay un celular incompleto. Escríbelo así: 9 1234 5678." };
  if (miNumero && miNumero === (await numeroQueManda()).numero) return { ok: false, texto: "Ese es el WhatsApp de la empresa, el que manda los avisos, y ahí no suena. Escribe otro número." };
  // Vale desde que se activa: los pedidos que ya estaban no se avisan. Cambiar el número no lo reinicia.
  const antes = await prisma.ajusteAvisos.findUnique({ where: { id: "unico" } });
  const duenoDesde = !miNumero ? null : antes?.dueno && antes.duenoDesde ? antes.duenoDesde : new Date();
  const data = { dueno: miNumero, duenoDesde, local, vendedor };
  await prisma.ajusteAvisos.upsert({ where: { id: "unico" }, create: data, update: data });
  revalidatePath("/admin/pedidos-online/avisos");
  return { ok: true, texto: "Guardado." };
}

/** Manda un mensaje de prueba solo a ese número. */
export async function probarAviso(numero: string, paraDueno: boolean): Promise<Resultado> {
  await dueno();
  return probarNumero(String(numero), paraDueno === true);
}
