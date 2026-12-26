"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL } from "@/lib/dominio/permisos";
import type { Cuenta } from "@/lib/dominio/pago-pedido";

export type Resultado = { ok: boolean; texto: string };

const rutValido = (v: string) => {
  const m = v.replace(/[.\s-]/g, "").toUpperCase().match(/^(\d{7,8})([\dK])$/);
  if (!m) return null;
  let suma = 0, f = 2;
  for (const c of [...m[1]].reverse()) { suma += Number(c) * f; f = f === 7 ? 2 : f + 1; }
  const dv = 11 - (suma % 11), esperado = dv === 11 ? "0" : dv === 10 ? "K" : String(dv);
  return esperado === m[2] ? `${Number(m[1]).toLocaleString("es-CL")}-${m[2]}` : null;
};

/** Guarda la cuenta a la que transfieren los clientes. Solo el dueño, y queda quién la cambió. */
export async function guardarCuenta(c: Cuenta): Promise<Resultado> {
  const u = await usuarioActual();
  if (!u || !ROLES_FULL.includes(u.rol)) redirect("/admin");
  const l = (v: unknown, n = 80) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const rut = rutValido(l(c.rut, 20)), numero = l(c.numero, 30).replace(/[^\d-]/g, ""), correo = l(c.correo);
  const data = { titular: l(c.titular), banco: l(c.banco), tipo: l(c.tipo, 40), numero, correo, cambiadaPor: u.nombre };
  if (!data.titular || !data.banco || !data.tipo || !numero) return { ok: false, texto: "Falta un dato. El correo es el único que puede quedar vacío." };
  if (!rut) return { ok: false, texto: "Revisa el RUT: el dígito final no calza." };
  if (correo && !/^\S+@\S+\.\S+$/.test(correo)) return { ok: false, texto: "Revisa el correo." };
  await prisma.cuentaTransferencia.upsert({ where: { id: "unico" }, create: { ...data, rut }, update: { ...data, rut } });
  revalidatePath("/admin/pedidos-online/cuenta");
  revalidatePath("/caja/pedidos");
  return { ok: true, texto: "Guardada." };
}
