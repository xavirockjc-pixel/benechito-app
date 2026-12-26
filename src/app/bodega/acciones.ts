"use server";

import { revalidatePath } from "next/cache";
import { usuarioActual } from "@/lib/auth";
import { ROLES_BODEGA, ROLES_FULL } from "@/lib/dominio/permisos";
import {
  anotarEntrada, armarSurtido, guardarConteo, recibirProduccion, sacarDeBodega, separarPaleta, type Llegada, type Resultado, type Salida,
} from "@/lib/dominio/bodega-datos";
import { type FamiliaId } from "@/lib/dominio/bodega-familias";

const SIN_SESION: Resultado = { ok: false, error: "Vuelve a entrar con tu usuario." };

/** Solo bodega y la administración. */
async function quien() {
  const u = await usuarioActual();
  return u && (ROLES_BODEGA.includes(u.rol) || ROLES_FULL.includes(u.rol)) ? u : null;
}
/** Lo que llega de la pantalla se arma de nuevo: nunca se usa tal cual. */
const t = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const lista = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.slice(0, 300).filter((x) => x && typeof x === "object") : []);
const salidas = (v: unknown): Salida[] => lista(v).map((i) => ({ clase: i.clase === "s" ? "s" : "p", id: t(i.id, 120), cantidad: Number(i.cantidad) || 0 }));

export async function recibir(items: Llegada[]): Promise<Resultado> {
  const u = await quien();
  if (!u) return SIN_SESION;
  const r = await recibirProduccion(lista(items).map((i) => ({ key: t(i.key, 80), unidades: Number(i.unidades) || 0, familia: i.familia === "leche" || i.familia === "agua" ? i.familia : null })), u);
  if (r.ok) { revalidatePath("/bodega", "layout"); revalidatePath("/produccion"); }
  return r;
}

export async function armar(familia: FamiliaId, bolsas: number, usos: { id: string; unidades: number }[]): Promise<Resultado> {
  const u = await quien();
  if (!u) return SIN_SESION;
  const r = await armarSurtido(familia, Number(bolsas) || 0, lista(usos).map((i) => ({ id: t(i.id, 120), unidades: Number(i.unidades) || 0 })), u);
  if (r.ok) revalidatePath("/bodega", "layout");
  return r;
}

export async function sacar(items: Salida[], motivo: string, destino: string, igual: boolean): Promise<Resultado & { faltan?: string[] }> {
  const u = await quien();
  if (!u) return SIN_SESION;
  const r = await sacarDeBodega(salidas(items), t(motivo, 20), t(destino, 80), igual === true, u);
  if (r.ok) { revalidatePath("/bodega", "layout"); if (motivo === "local") revalidatePath("/caja/llego"); }
  return r;
}

export async function entrar(items: Salida[], nota: string): Promise<Resultado> {
  const u = await quien();
  if (!u) return SIN_SESION;
  const r = await anotarEntrada(salidas(items), t(nota, 120), u);
  if (r.ok) revalidatePath("/bodega", "layout");
  return r;
}

export async function contar(items: { clase: "p" | "s"; id: string; hay: number }[], nota: string) {
  const u = await quien();
  if (!u) return { r: SIN_SESION, n: 0, distintos: 0 };
  const res = await guardarConteo(lista(items).map((i) => ({ clase: i.clase === "s" ? "s" : "p", id: t(i.id, 120), hay: typeof i.hay === "number" ? i.hay : -1 })), t(nota, 200), u);
  if (res.r.ok) revalidatePath("/bodega", "layout");
  return res;
}

export async function separar(saborId: string, familia: FamiliaId): Promise<Resultado> {
  if (!(await quien())) return SIN_SESION;
  const r = await separarPaleta(t(saborId, 80), familia);
  if (r.ok) revalidatePath("/bodega", "layout");
  return r;
}
