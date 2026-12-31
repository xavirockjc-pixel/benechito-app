import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";
import { pedidosCentral, repartosAnotados } from "./central-pedidos";
import { horaDe, llegoEl } from "./dias-pedido";
import { iso } from "./reparto-zona";

/**
 * Leer los pedidos abiertos desde afuera, para revisarlos y recordar lo que falta. Está cerrado mientras
 * nadie cree una clave en el panel, y la clave se muestra una sola vez: aquí queda solo su huella.
 */
export const CABECERA = "x-clave-pedidos";
const huella = (c: string) => createHash("sha256").update(c).digest("hex");

export async function crearClave(por: string): Promise<string> {
  const clave = randomBytes(32).toString("base64url"), data = { huella: huella(clave), creadaPor: por, creadaEn: new Date(), leidaEn: null };
  await prisma.conexionPedidos.upsert({ where: { id: "unico" }, create: data, update: data });
  return clave;
}
export const apagarConexion = () => prisma.conexionPedidos.deleteMany({ where: { id: "unico" } });
export const leerConexion = () => prisma.conexionPedidos.findUnique({ where: { id: "unico" }, select: { creadaEn: true, creadaPor: true, leidaEn: true } });

export async function claveSirve(clave: string | null): Promise<boolean> {
  const c = clave ? await prisma.conexionPedidos.findUnique({ where: { id: "unico" } }) : null;
  if (!c || !clave) return false;
  const a = Buffer.from(huella(clave), "hex"), b = Buffer.from(c.huella, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  await prisma.conexionPedidos.update({ where: { id: "unico" }, data: { leidaEn: new Date() } }).catch(() => {});
  return true;
}

/** El texto anotado a mano puede traer un teléfono o un mapa pegado: eso no sale. */
const sinDatos = (t: string) => t.replace(/https?:\/\/\S+/gi, "").replace(/\+?\d[\d\s().-]{6,}\d/g, "").replace(/-?\d+\.\d{4,}/g, "").replace(/\s+/g, " ").trim().slice(0, 200);

/** Nombre, qué pidió, día y qué falta. Sin teléfono, dirección, mapa, notas ni montos. */
export async function resumenParaAfuera() {
  const [pedidos, anotados] = await Promise.all([pedidosCentral(), repartosAnotados()]);
  return {
    ok: true, ahora: `${iso(new Date())} ${horaDe(new Date())}`,
    pedidos: pedidos.map((p) => ({
      id: p.id, nombre: p.nombre, seccion: p.seccion, estado: p.estado, llego: llegoEl(p.createdAt), entrega: p.reparto ? `Reparto${p.sector ? ` en ${p.sector}` : ""}` : "Retira en el local",
      dia: p.fechaAgenda ? iso(p.fechaAgenda) : null, hora: p.fechaAgenda && !p.reparto ? horaDe(p.fechaAgenda) : null, pidio: p.pide, falta: p.faltas,
    })),
    anotados: anotados.map((r) => ({ id: r.id, nombre: r.cliente ?? "Cliente", entrega: `Reparto${r.sector ? ` en ${r.sector}` : ""}`, dia: iso(r.fecha), pidio: sinDatos(r.pedido) })),
  };
}
