"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_CAJA, ROLES_FULL } from "@/lib/dominio/permisos";
import { contarLocal, salaDelLocal } from "@/lib/dominio/compras-local-datos";
import { repartirTuyYo } from "@/lib/dominio/venta-local";
import { CLAVE_APUNTE, repartirConteo } from "@/lib/dominio/cuadrar-dia";
import { apuntesPendientes, productosCuadre } from "@/lib/dominio/cuadrar-dia-datos";
import { anotarFaltante } from "../falto/anotar";
import { cajasParaAgregar } from "../falto/cajas";

export type Hecho = { ok: true; aviso?: string } | { ok: false; error: string };
const mal = (error: string): Hecho => ({ ok: false, error });
const SIN_PERMISO = "Tu usuario no puede hacer esto.";
const IDS = 200;

async function atiende() {
  const u = await usuarioActual();
  return u && (ROLES_CAJA.includes(u.rol) || ROLES_FULL.includes(u.rol)) ? u : null;
}
const refrescar = (...mas: string[]) => { for (const r of ["/caja", "/caja/cuadrar", "/caja/apuntar", "/caja/cierre", ...mas]) revalidatePath(r); };
const ids = (xs: unknown) => (Array.isArray(xs) ? [...new Set(xs.filter((x): x is string => typeof x === "string" && x.length < 60))].slice(0, IDS) : []);

/* ------------------------------------ Apuntar ------------------------------------ */

export type Orden = { op: "mas"; id: string; tipo: "raya" | "nota"; productoId?: string; texto?: string; hora: string } | { op: "menos"; id: string };

/** Guarda lo tachado y las notas del teléfono, en orden. Mandarlo dos veces no lo repite. No refresca nada: es lo que se hace con apuro. */
export async function guardarApuntes(ordenes: Orden[]): Promise<Hecho> {
  const u = await atiende();
  if (!u) return mal(SIN_PERMISO);
  const ahora = Date.now();
  for (const o of (Array.isArray(ordenes) ? ordenes : []).slice(0, IDS)) {
    if (!CLAVE_APUNTE.test(String(o?.id))) continue;
    if (o.op === "menos") { await prisma.apunteCaja.updateMany({ where: { id: o.id, estado: "pendiente" }, data: { estado: "borrado", resueltoEn: new Date() } }); continue; }
    const texto = o.tipo === "nota" ? String(o.texto ?? "").trim().slice(0, 200) : "", productoId = o.tipo === "raya" ? String(o.productoId ?? "") : "";
    if (!texto && !productoId) continue;
    // La hora la pone el teléfono, porque puede llegar después si no había internet. Si es absurda, vale la de ahora.
    const h = new Date(o.hora).getTime(), hora = new Date(h > ahora - 2 * 86_400_000 && h <= ahora ? h : ahora);
    await prisma.apunteCaja.createMany({ data: [{ id: o.id, tipo: o.tipo === "nota" ? "nota" : "raya", productoId: productoId || null, texto: texto || null, hora, usuarioId: u.sub, nombre: u.nombre }], skipDuplicates: true });
  }
  return { ok: true };
}

export async function borrarApuntes(lista: string[]): Promise<Hecho> {
  if (!(await atiende())) return mal(SIN_PERMISO);
  await prisma.apunteCaja.updateMany({ where: { id: { in: ids(lista) }, estado: "pendiente" }, data: { estado: "borrado", resueltoEn: new Date() } });
  refrescar();
  return { ok: true };
}

/** Lo de otros días que ya no se puede agregar. */
export async function borrarViejos(): Promise<Hecho> {
  if (!(await atiende())) return mal(SIN_PERMISO);
  const { viejos } = await apuntesPendientes();
  await prisma.apunteCaja.updateMany({ where: { id: { in: viejos }, estado: "pendiente" }, data: { estado: "borrado", resueltoEn: new Date() } });
  refrescar();
  return { ok: true };
}

/** "Sí, es la misma": el apunte se cierra sin sumar nada. Contra otra nota, solo se borra lo repetido. */
export async function esLaMisma(lista: string[], ventaId: string | null): Promise<Hecho> {
  if (!(await atiende())) return mal(SIN_PERMISO);
  if (ventaId && !(await prisma.venta.findUnique({ where: { id: String(ventaId) }, select: { id: true } }))) return mal("Esa venta ya no está. Vuelve a entrar.");
  await prisma.apunteCaja.updateMany({ where: { id: { in: ids(lista) }, estado: "pendiente" }, data: ventaId ? { estado: "repetido", ventaId, resueltoEn: new Date() } : { estado: "borrado", resueltoEn: new Date() } });
  refrescar();
  return { ok: true };
}

/** "No, es otra": no se vuelve a preguntar por esa. */
export async function esOtra(lista: string[], otra: string): Promise<Hecho> {
  if (!(await atiende())) return mal(SIN_PERMISO);
  const con = String(otra ?? "").replace(/,/g, "").slice(0, 60);
  for (const a of await prisma.apunteCaja.findMany({ where: { id: { in: ids(lista) }, estado: "pendiente" }, select: { id: true, noEs: true } }))
    await prisma.apunteCaja.update({ where: { id: a.id }, data: { noEs: [...a.noEs.split(",").filter(Boolean), con].slice(-20).join(",") } });
  refrescar();
  return { ok: true };
}

/** Deshace "es la misma". */
export async function noEraLaMisma(lista: string[]): Promise<Hecho> {
  if (!(await atiende())) return mal(SIN_PERMISO);
  await prisma.apunteCaja.updateMany({ where: { id: { in: ids(lista) }, estado: "repetido" }, data: { estado: "pendiente", ventaId: null, resueltoEn: null } });
  refrescar();
  return { ok: true };
}

/* ------------------------------------ Ventas ------------------------------------ */

export type VentaNueva = { caja: string; clave: string; lineas: { productoId: string; cantidad: number }[]; monto: number; medio: string; hora: string | null; apuntes: string[] };

export async function agregarVenta(v: VentaNueva): Promise<Hecho> {
  const u = await atiende();
  if (!u) return mal(SIN_PERMISO);
  const van = new Map<string, number>();
  for (const l of Array.isArray(v.lineas) ? v.lineas.slice(0, 50) : []) { const n = Math.floor(Number(l?.cantidad)); if (n > 0 && n <= 100_000) van.set(String(l.productoId), (van.get(String(l.productoId)) ?? 0) + n); }
  const h = v.hora ? new Date(v.hora) : null;
  const r = await anotarFaltante({
    quien: u, caja: String(v.caja), clave: String(v.clave), monto: Math.round(Number(v.monto) || 0), medio: String(v.medio), motivo: "",
    lineas: [...van].map(([productoId, cantidad]) => ({ productoId, cantidad })), apuntes: ids(v.apuntes), ...(h && !Number.isNaN(h.getTime()) ? { hora: h } : {}),
  });
  refrescar("/caja/pos", "/caja/stock", "/caja/falto", "/admin/caja", "/admin/cuadratura", "/admin/ventas");
  return "error" in r ? mal(r.error) : { ok: true };
}

/** Marca que una venta se pagó de otra forma. La venta no cambia hasta que se confirma con la clave del dueño. */
export async function marcarPago(ventaId: string, medio: string): Promise<Hecho> {
  const u = await atiende();
  if (!u) return mal(SIN_PERMISO);
  if (!["efectivo", "debito", "transferencia"].includes(medio)) return mal("Falta cómo pagaron.");
  const cajas = await cajasParaAgregar();
  const v = await prisma.venta.findUnique({ where: { id: String(ventaId) }, select: { sesionCajaId: true, total: true, pagos: { select: { medio: true, monto: true } } } });
  if (!v || !cajas.some((c) => c.id === v.sesionCajaId)) return mal("Esa venta ya no se puede cambiar aquí.");
  if (v.pagos.length !== 1 || Number(v.pagos[0].monto) !== Number(v.total)) return mal("Esta venta tiene más de un pago. Se corrige en Ventas y comprobantes.");
  if (v.pagos[0].medio === medio) await prisma.cambioPago.deleteMany({ where: { ventaId } });
  else await prisma.cambioPago.upsert({ where: { ventaId }, update: { medio, usuarioId: u.sub, nombre: u.nombre, createdAt: new Date() }, create: { ventaId, medio, usuarioId: u.sub, nombre: u.nombre } });
  refrescar();
  return { ok: true };
}

/** El dueño confirma con su clave los pagos marcados de esa caja. Recién ahí cambian las ventas. */
export async function confirmarPagos(caja: string, pin: string): Promise<Hecho> {
  const u = await atiende();
  if (!u) return mal(SIN_PERMISO);
  const emp = await prisma.empresa.findFirst({ select: { cajaPin: true } }), clave = (emp?.cajaPin ?? "").trim();
  if (!clave) return mal("Falta crear la clave del dueño en el panel.");
  if (clave !== String(pin ?? "").trim()) return mal("Clave incorrecta.");
  if (!(await cajasParaAgregar()).some((c) => c.id === caja)) return mal("Esa caja ya no se puede cambiar.");
  const ventas = await prisma.venta.findMany({ where: { sesionCajaId: caja }, select: { id: true, pagos: { select: { id: true, medio: true } } } });
  const n = await prisma.$transaction(async (tx) => {
    let hechos = 0;
    for (const c of await tx.cambioPago.findMany({ where: { ventaId: { in: ventas.map((v) => v.id) } } })) {
      const v = ventas.find((x) => x.id === c.ventaId)!;
      if (v.pagos.length === 1) {
        await tx.pago.update({ where: { id: v.pagos[0].id }, data: { medio: c.medio } });
        await tx.auditoria.create({ data: { usuarioId: u.sub, accion: "editar", entidad: "Venta", entidadId: v.id, detalle: JSON.stringify({ campo: "medio", antes: v.pagos[0].medio, medio: c.medio, marcadoPor: c.nombre, por: u.nombre }) } });
        hechos++;
      }
      await tx.cambioPago.delete({ where: { id: c.id } });
    }
    return hechos;
  });
  refrescar("/admin", "/admin/ventas", "/admin/registro-dia", "/admin/caja");
  return { ok: true, aviso: n === 1 ? "Pago corregido." : `${n} pagos corregidos.` };
}

/* ------------------------------------- Stock ------------------------------------- */

/** Se regaló o se echó a perder: baja el stock y queda anotado, sin plata. */
export async function anotarMerma(productoId: string, cantidad: number): Promise<Hecho> {
  const u = await atiende();
  if (!u) return mal(SIN_PERMISO);
  const p = await prisma.producto.findUnique({ where: { id: String(productoId) }, select: { id: true, nombre: true } });
  if (!p || !Number.isInteger(cantidad) || cantidad <= 0 || cantidad > 10_000) return mal("Revisa la cantidad.");
  const motivo = "Se regaló o se echó a perder";
  await prisma.$transaction(async (tx) => {
    const sala = await salaDelLocal(tx);
    if (!sala) return;
    for (const l of await repartirTuyYo(tx, sala.id, [{ productoId: p.id, cantidad }])) {
      await tx.stock.upsert({ where: { productoId_ubicacionId: { productoId: l.productoId, ubicacionId: sala.id } }, update: { cantidad: { decrement: l.cantidad } }, create: { productoId: l.productoId, ubicacionId: sala.id, cantidad: -l.cantidad } });
      await tx.movimientoStock.create({ data: { productoId: l.productoId, tipo: "merma", ubicacionOrigenId: sala.id, cantidad: l.cantidad, motivo } });
    }
    await tx.movimientoBodega.create({ data: { zona: "sala", ubicacionId: sala.id, tipo: "merma", clase: "producto", refId: p.id, nombre: p.nombre, cantidad, detalle: motivo, usuarioId: u.sub, nombreUsuario: u.nombre } });
  });
  refrescar("/caja/stock", "/admin/inventario");
  return { ok: true };
}

/** Deja el stock en lo que se contó. El Tú y Yo se cuenta junto y por dentro se reparte. */
export async function guardarConteoDia(items: { id: string; cantidad: number }[]): Promise<Hecho> {
  const u = await atiende();
  if (!u) return mal(SIN_PERMISO);
  const { dentro, stockDe, productos } = await productosCuadre();
  const buenos = (Array.isArray(items) ? items : []).filter((i) => Number.isInteger(i?.cantidad) && i.cantidad >= 0 && i.cantidad <= 1_000_000 && productos.some((p) => p.id === i.id && !p.promo)).slice(0, 500);
  if (buenos.length === 0) return mal("Falta contar algo.");
  const r = await contarLocal(buenos.flatMap((i) => repartirConteo(dentro(i.id).map((id) => ({ id, cantidad: stockDe.get(id)?.cantidad ?? 0 })), i.cantidad)), u);
  refrescar("/caja/stock", "/caja/inventario", "/admin/compras-local", "/admin/inventario");
  return { ok: true, aviso: `Conteo guardado: ${buenos.length} ${buenos.length === 1 ? "producto" : "productos"}.${r.faltan || r.sobran ? ` ${[r.faltan ? `Faltaban ${r.faltan}` : "", r.sobran ? `sobraban ${r.sobran}` : ""].filter(Boolean).join(" y ")}.` : ""}` };
}
