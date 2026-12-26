"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_CAJA, ROLES_FULL } from "@/lib/dominio/permisos";
import { CATALOGO_LOCAL } from "@/lib/dominio/catalogo-caja";
import { nombreCorto } from "@/lib/dominio/compras-local-datos";
import { crearDocumentoVenta } from "@/lib/facturacion";
import { descontarVenta, salidasDeStock } from "@/lib/dominio/venta-local";
import { CLAVE_VENTA } from "@/lib/dominio/venta-en-curso";
import { cajasParaAgregar } from "./cajas";

/**
 * Anota una venta que no se alcanzó a pasar por la Caja: cuánto fue, cómo pagaron y de qué era (un
 * producto o un motivo). Cuenta en las ventas y en el cuadre de esa caja, también si ya está cerrada.
 * Devuelve qué falta corregir, o vuelve con la venta anotada.
 */
export async function agregarFaltante(_antes: string, formData: FormData): Promise<string> {
  const u = await usuarioActual();
  if (!u || !(ROLES_CAJA.includes(u.rol) || ROLES_FULL.includes(u.rol))) return "Tu usuario no puede anotar ventas.";
  const texto = (k: string) => String(formData.get(k) ?? "").trim(), numero = (k: string) => Number(texto(k).replace(/\D/g, "")) || 0;
  const monto = numero("monto"), medio = texto("medio"), motivo = texto("motivo").slice(0, 80), cantidad = Math.min(100_000, numero("cantidad"));
  if (monto <= 0 || monto > 100_000_000) return "Falta el monto.";
  if (!["efectivo", "debito", "transferencia"].includes(medio)) return "Falta cómo pagaron.";

  const caja = (await cajasParaAgregar()).find((c) => c.id === texto("caja"));
  if (!caja) return "Esa caja ya no se puede cambiar. Vuelve a entrar.";
  const productoId = texto("productoId");
  const p = productoId ? await prisma.producto.findFirst({ where: { AND: [CATALOGO_LOCAL, { id: productoId }] } }) : null;
  if (productoId && !p) return "Ese producto ya no está. Elige otro.";
  if (!p && !motivo) return "Falta el producto o el motivo.";

  const clave = CLAVE_VENTA.test(texto("clave")) ? texto("clave") : undefined;
  const volver = (id: string) => `/caja/falto?caja=${caja.id}&listo=${id}`;
  if (clave && (await prisma.venta.findUnique({ where: { id: clave }, select: { id: true } }))) redirect(volver(clave));

  // En una caja ya cerrada queda con la hora del cierre: así cuenta en ese día y en ese cuadre.
  const fecha = caja.cierre ? new Date(Math.max(caja.apertura.getTime(), caja.cierre.getTime() - 1000)) : new Date();
  // Sin saber cuántos, no se inventa: la venta queda por su monto y el stock no se mueve.
  const cuantos = p ? cantidad : 0;
  const nombre = p ? (p.seccion === "promo" ? p.nombre : nombreCorto(p.nombre, p.formato)) : motivo;
  const cliente = (await prisma.negocio.findFirst({ where: { nombreNegocio: "Consumidor Final" } })) ??
    (await prisma.negocio.create({ data: { nombreContacto: "Consumidor Final", nombreNegocio: "Consumidor Final", whatsapp: "", comuna: "", tipoCliente: "consumidor", estado: "punto_activo", origen: "pos" } }));

  const venta = await prisma.$transaction(async (tx) => {
    const v = await tx.venta.create({
      data: {
        ...(clave ? { id: clave } : {}),
        negocioId: cliente.id, ubicacionId: caja.ubicacionId, sesionCajaId: caja.id, fecha,
        total: monto, estadoPago: "pagado", documento: "boleta", canal: "local", etiqueta: "faltaba",
        pagos: { create: { medio, monto, fecha } },
        items: { create: cuantos > 0
          ? { productoId: p!.id, nombre, cantidad: cuantos, precioUnit: Math.round((monto / cuantos) * 100) / 100 }
          : { nombre: p ? `${nombre} (sin contar cuántos)` : nombre, cantidad: 1, precioUnit: monto } },
      },
    });
    if (p && cuantos > 0) {
      // Lo que se contó después de esa venta ya la trae descontada: no se baja dos veces.
      const salen = await salidasDeStock(tx, [{ productoId: p.id, cantidad: cuantos }]);
      const contados = await tx.stock.findMany({ where: { ubicacionId: caja.ubicacionId, productoId: { in: salen.map((s) => s.productoId) }, contadoEn: { gt: fecha } }, select: { productoId: true } });
      const lineas = salen.filter((s) => !contados.some((c) => c.productoId === s.productoId));
      if (lineas.length > 0) await descontarVenta(tx, { ventaId: v.id, ubicacionId: caja.ubicacionId, lineas, fecha });
    }
    await tx.auditoria.create({ data: { usuarioId: u.sub, accion: "agregar_faltante", entidad: "Venta", entidadId: v.id, detalle: JSON.stringify({ monto, medio, de: nombre, cantidad: cuantos || null, motivo: motivo || null, cajaCerrada: Boolean(caja.cierre), por: u.nombre }) } });
    return v;
  });
  await crearDocumentoVenta({ ventaId: venta.id, negocioId: cliente.id, tipo: "boleta", total: monto });

  for (const r of ["/caja", "/caja/pos", "/caja/stock", "/admin/caja", "/admin/cuadratura", "/admin/ventas"]) revalidatePath(r);
  redirect(volver(venta.id));
}
