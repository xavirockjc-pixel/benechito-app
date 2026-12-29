"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_CAJA, ROLES_FULL } from "@/lib/dominio/permisos";
import { CATALOGO_LOCAL, escalerasCaja } from "@/lib/dominio/catalogo-caja";
import { nombreCorto } from "@/lib/dominio/compras-local-datos";
import { crearDocumentoVenta } from "@/lib/facturacion";
import { descontarVenta, repartirTuyYo, salidasDeStock } from "@/lib/dominio/venta-local";
import { SKUS_TUYYO, TUYYO } from "@/lib/dominio/tuyyo-caja";
import { CLAVE_VENTA } from "@/lib/dominio/venta-en-curso";
import { cajasParaAgregar } from "./cajas";

/** Los productos que mandó la pantalla, cada uno una vez. */
function leerLineas(json: string): { productoId: string; cantidad: number }[] {
  let xs: unknown = [];
  try { xs = JSON.parse(json || "[]"); } catch { /* sin productos */ }
  const van = new Map<string, number>();
  for (const x of Array.isArray(xs) ? xs.slice(0, 50) : []) {
    const id = String(x?.productoId ?? ""), n = Math.min(100_000, Math.max(0, Math.floor(Number(x?.cantidad) || 0)));
    if (id) van.set(id, (van.get(id) ?? 0) + n);
  }
  return [...van].map(([productoId, cantidad]) => ({ productoId, cantidad }));
}
/** Parte lo cobrado entre los productos según su precio de lista. Siempre suma justo el monto. */
function repartir(monto: number, pesos: number[]): number[] {
  const suma = pesos.reduce((s, p) => s + p, 0);
  let queda = monto;
  return pesos.map((p, i) => { const parte = i === pesos.length - 1 ? queda : Math.min(queda, Math.round(suma > 0 ? (monto * p) / suma : monto / pesos.length)); queda -= parte; return parte; });
}

/**
 * Anota una venta que no se alcanzó a pasar por la Caja: cuánto fue, cómo pagaron y de qué era (uno o
 * varios productos, o un motivo). Cuenta en las ventas y en el cuadre de esa caja, también si ya está cerrada.
 * Devuelve qué falta corregir, o vuelve con la venta anotada.
 */
export async function agregarFaltante(_antes: string, formData: FormData): Promise<string> {
  const u = await usuarioActual();
  if (!u || !(ROLES_CAJA.includes(u.rol) || ROLES_FULL.includes(u.rol))) return "Tu usuario no puede anotar ventas.";
  const texto = (k: string) => String(formData.get(k) ?? "").trim(), numero = (k: string) => Number(texto(k).replace(/\D/g, "")) || 0;
  const monto = numero("monto"), medio = texto("medio"), motivo = texto("motivo").slice(0, 80);
  if (monto <= 0 || monto > 100_000_000) return "Falta el monto.";
  if (!["efectivo", "debito", "transferencia"].includes(medio)) return "Falta cómo pagaron.";

  const caja = (await cajasParaAgregar()).find((c) => c.id === texto("caja"));
  if (!caja) return "Esa caja ya no se puede cambiar. Vuelve a entrar.";
  const pedidas = leerLineas(texto("lineas"));
  const [prods, precios] = pedidas.length === 0 ? [[], []] : await Promise.all([
    prisma.producto.findMany({ where: { AND: [CATALOGO_LOCAL, { id: { in: pedidas.map((l) => l.productoId) } }] } }),
    prisma.precioProducto.findMany({ where: { productoId: { in: pedidas.map((l) => l.productoId) } }, include: { lista: { select: { canal: true } } } }),
  ]);
  if (prods.length < pedidas.length) return "Uno de esos productos ya no está. Quítalo y elige otro.";
  if (prods.length === 0 && !motivo) return "Falta el producto o el motivo.";

  const clave = CLAVE_VENTA.test(texto("clave")) ? texto("clave") : undefined;
  const volver = (id: string) => `/caja/falto?caja=${caja.id}&listo=${id}`;
  if (clave && (await prisma.venta.findUnique({ where: { id: clave }, select: { id: true } }))) redirect(volver(clave));

  // En una caja ya cerrada queda con la hora del cierre: así cuenta en ese día y en ese cuadre.
  const fecha = caja.cierre ? new Date(Math.max(caja.apertura.getTime(), caja.cierre.getTime() - 1000)) : new Date();
  // Sin saber cuántos, no se inventa: la venta queda por su monto y el stock no se mueve.
  const escaleraDe = escalerasCaja(precios);
  const lineas = pedidas.map(({ productoId, cantidad }) => {
    const p = prods.find((x) => x.id === productoId)!, escalera = escaleraDe(p), n = cantidad || 1;
    return { productoId, cantidad, nombre: SKUS_TUYYO.includes(p.sku ?? "") ? TUYYO : p.seccion === "promo" ? p.nombre : nombreCorto(p.nombre, p.formato), peso: ((escalera.filter((e) => n >= e.desde).at(-1) ?? escalera[0])?.precio ?? 0) * n };
  });
  const partes = repartir(monto, lineas.map((l) => l.peso));
  const nombre = lineas.length > 0 ? lineas.map((l) => l.nombre).join(", ") : motivo;
  const cliente = (await prisma.negocio.findFirst({ where: { nombreNegocio: "Consumidor Final" } })) ??
    (await prisma.negocio.create({ data: { nombreContacto: "Consumidor Final", nombreNegocio: "Consumidor Final", whatsapp: "", comuna: "", tipoCliente: "consumidor", estado: "punto_activo", origen: "pos" } }));

  const venta = await prisma.$transaction(async (tx) => {
    const v = await tx.venta.create({
      data: {
        ...(clave ? { id: clave } : {}),
        negocioId: cliente.id, ubicacionId: caja.ubicacionId, sesionCajaId: caja.id, fecha,
        total: monto, estadoPago: "pagado", documento: "boleta", canal: "local", etiqueta: "faltaba",
        pagos: { create: { medio, monto, fecha } },
        items: { create: lineas.length === 0 ? { nombre, cantidad: 1, precioUnit: monto } : lineas.map((l, i) => (l.cantidad > 0
          ? { productoId: l.productoId, nombre: l.nombre, cantidad: l.cantidad, precioUnit: Math.round((partes[i] / l.cantidad) * 100) / 100 }
          : { nombre: `${l.nombre} (sin contar cuántos)`, cantidad: 1, precioUnit: partes[i] })) },
      },
    });
    const contadas = lineas.filter((l) => l.cantidad > 0);
    if (contadas.length > 0) {
      // Lo que se contó después de esa venta ya la trae descontada: no se baja dos veces.
      const salen = await salidasDeStock(tx, await repartirTuyYo(tx, caja.ubicacionId, contadas.map((l) => ({ productoId: l.productoId, cantidad: l.cantidad }))));
      const contados = await tx.stock.findMany({ where: { ubicacionId: caja.ubicacionId, productoId: { in: salen.map((s) => s.productoId) }, contadoEn: { gt: fecha } }, select: { productoId: true } });
      const bajan = salen.filter((s) => !contados.some((c) => c.productoId === s.productoId));
      if (bajan.length > 0) await descontarVenta(tx, { ventaId: v.id, ubicacionId: caja.ubicacionId, lineas: bajan, fecha });
    }
    await tx.auditoria.create({ data: { usuarioId: u.sub, accion: "agregar_faltante", entidad: "Venta", entidadId: v.id, detalle: JSON.stringify({ monto, medio, de: nombre, cantidades: lineas.map((l) => l.cantidad || null), motivo: motivo || null, cajaCerrada: Boolean(caja.cierre), por: u.nombre }) } });
    return v;
  });
  await crearDocumentoVenta({ ventaId: venta.id, negocioId: cliente.id, tipo: "boleta", total: monto });

  for (const r of ["/caja", "/caja/pos", "/caja/stock", "/admin/caja", "/admin/cuadratura", "/admin/ventas"]) revalidatePath(r);
  redirect(volver(venta.id));
}
