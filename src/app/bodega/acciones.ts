"use server";

import { revalidatePath } from "next/cache";
import { usuarioActual } from "@/lib/auth";
import { ROLES_BODEGA, ROLES_FULL } from "@/lib/dominio/permisos";
import {
  anotarEntrada, cerrarOrden, guardarConteo, moverApartado, ordenarBolsas, recibirProduccion, sacarDeBodega, separarPaleta,
  type Llegada, type Monton, type Resultado, type Salida,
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
  const r = await recibirProduccion(lista(items).map((i) => ({ key: t(i.key, 80), unidades: typeof i.unidades === "number" ? i.unidades : -1, vistas: Number(i.vistas) || 0, todo: i.todo === true, familia: i.familia === "leche" || i.familia === "agua" ? i.familia : null })), u);
  if (r.ok) { revalidatePath("/bodega", "layout"); revalidatePath("/produccion"); }
  return r;
}

export async function ordenar(familia: FamiliaId, sabores: { id: string; bolsas: number }[], surtidas: number, reserva: boolean, igual: boolean): Promise<Resultado & { sobran?: number }> {
  const u = await quien();
  if (!u) return SIN_SESION;
  const r = await ordenarBolsas(familia, lista(sabores).map((i) => ({ id: t(i.id, 120), bolsas: Number(i.bolsas) || 0 })), Number(surtidas) || 0, reserva === true, igual === true, u);
  if (r.ok) revalidatePath("/bodega", "layout");
  return r;
}

export async function cerrar(familia: FamiliaId): Promise<Resultado> {
  const u = await quien();
  if (!u) return SIN_SESION;
  const r = await cerrarOrden(familia, u);
  if (r.ok) revalidatePath("/bodega", "layout");
  return r;
}

const MONTONES: Monton[] = ["sellada", "reserva", "orden"];
export async function mover(saborId: string, de: Monton, a: Monton, bolsas: number): Promise<Resultado> {
  const u = await quien();
  if (!u) return SIN_SESION;
  if (!MONTONES.includes(de) || !MONTONES.includes(a)) return { ok: false, error: "Elige a dónde pasa." };
  const r = await moverApartado(t(saborId, 80), de, a, Number(bolsas) || 0, u);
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

export async function contar(items: { clase: "p" | "s"; id: string; hay: number }[], nota: string, inventario = false) {
  const u = await quien();
  if (!u) return { r: SIN_SESION, n: 0, distintos: 0 };
  const res = await guardarConteo(lista(items).map((i) => ({ clase: i.clase === "s" ? "s" : "p", id: t(i.id, 120), hay: typeof i.hay === "number" ? i.hay : -1 })), t(nota, 200), inventario === true, u);
  if (res.r.ok) { revalidatePath("/bodega", "layout"); if (inventario) revalidatePath("/admin/cuadre-bodega"); }
  return res;
}

export async function separar(saborId: string, familia: FamiliaId): Promise<Resultado> {
  if (!(await quien())) return SIN_SESION;
  const r = await separarPaleta(t(saborId, 80), familia);
  if (r.ok) revalidatePath("/bodega", "layout");
  return r;
}
