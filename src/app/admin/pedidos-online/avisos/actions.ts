"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL } from "@/lib/dominio/permisos";
import { celular, probarNumero } from "@/lib/dominio/avisos-pedido";

async function dueno() {
  const u = await usuarioActual();
  if (!u || !ROLES_FULL.includes(u.rol)) redirect("/admin");
}
export type Resultado = { ok: boolean; texto: string };

/** Guarda a qué números llega el aviso. Vacío = se usa lo que haya en el servidor. */
export async function guardarNumeros(n: { local: string[]; vendedor: string[] }): Promise<Resultado> {
  await dueno();
  const limpiar = (xs: string[]) => {
    const llenos = xs.slice(0, 3).map((x) => String(x).trim()).filter(Boolean);
    const buenos = llenos.map(celular);
    return buenos.every((x): x is string => x !== null) ? [...new Set(buenos)].join(",") : null;
  };
  const local = limpiar(n.local), vendedor = limpiar(n.vendedor);
  if (local === null || vendedor === null) return { ok: false, texto: "Hay un celular incompleto. Escríbelo así: 9 1234 5678." };
  await prisma.ajusteAvisos.upsert({ where: { id: "unico" }, create: { local, vendedor }, update: { local, vendedor } });
  revalidatePath("/admin/pedidos-online/avisos");
  return { ok: true, texto: "Guardado. Aprieta Probar aviso para ver si suena." };
}

/** Manda un mensaje de prueba solo a ese número. */
export async function probarAviso(numero: string): Promise<Resultado> {
  await dueno();
  return probarNumero(String(numero));
}
