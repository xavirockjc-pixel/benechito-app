import "server-only";
import { prisma } from "@/lib/prisma";
import { CATALOGO_LOCAL, escalerasCaja } from "@/lib/dominio/catalogo-caja";
import { nombreCorto } from "@/lib/dominio/compras-local-datos";
import { crearDocumentoVenta } from "@/lib/facturacion";
import { descontarVenta, repartirTuyYo, salidasDeStock } from "@/lib/dominio/venta-local";
import { SKUS_TUYYO, TUYYO } from "@/lib/dominio/tuyyo-caja";
import { CLAVE_VENTA } from "@/lib/dominio/venta-en-curso";
import { cajasParaAgregar } from "./cajas";

class YaAgregado extends Error {}
export type Faltante = {
  quien: { sub: string; nombre: string }; caja: string; clave: string; monto: number; medio: string; motivo: string;
  lineas: { productoId: string; cantidad: number }[];
  /** A qué hora fue, si se sabe. */
  hora?: Date;
  /** Lo apuntado al vuelo que queda agregado con esta venta. */
  apuntes: string[];
};

/** Parte lo cobrado entre los productos según su precio de lista. Siempre suma justo el monto. */
function repartir(monto: number, pesos: number[]): number[] {
  const suma = pesos.reduce((s, p) => s + p, 0);
  let queda = monto;
  return pesos.map((p, i) => { const parte = i === pesos.length - 1 ? queda : Math.min(queda, Math.round(suma > 0 ? (monto * p) / suma : monto / pesos.length)); queda -= parte; return parte; });
}

/**
 * Deja anotada una venta que no pasó por la Caja: con su plata, su stock y su documento. Lo usan "Agregar lo que
 * faltó" y "Cuadrar el día". La misma clave mandada dos veces es una sola venta.
 */
export async function anotarFaltante(o: Faltante): Promise<{ id: string; caja: string } | { error: string }> {
  const u = o.quien, { monto, medio, motivo } = o;
  if (!Number.isInteger(monto) || monto <= 0 || monto > 100_000_000) return { error: "Falta el monto." };
  if (!["efectivo", "debito", "transferencia"].includes(medio)) return { error: "Falta cómo pagaron." };

  const caja = (await cajasParaAgregar()).find((c) => c.id === o.caja);
  if (!caja) return { error: "Esa caja ya no se puede cambiar. Vuelve a entrar." };
  const pedidas = o.lineas;
  const [prods, precios] = pedidas.length === 0 ? [[], []] : await Promise.all([
    prisma.producto.findMany({ where: { AND: [CATALOGO_LOCAL, { id: { in: pedidas.map((l) => l.productoId) } }] } }),
    prisma.precioProducto.findMany({ where: { productoId: { in: pedidas.map((l) => l.productoId) } }, include: { lista: { select: { canal: true } } } }),
  ]);
  if (prods.length < pedidas.length) return { error: "Uno de esos productos ya no está. Quítalo y elige otro." };
  if (prods.length === 0 && !motivo) return { error: "Falta el producto o el motivo." };

  const clave = CLAVE_VENTA.test(o.clave) ? o.clave : undefined;
  if (clave && (await prisma.venta.findUnique({ where: { id: clave }, select: { id: true } }))) return { id: clave, caja: caja.id };

  // En una caja ya cerrada queda con la hora del cierre: así cuenta en ese día y en ese cuadre. Si se sabe a qué hora
  // fue, queda con esa, siempre dentro del turno.
  const tope = caja.cierre ? caja.cierre.getTime() - 1000 : Date.now();
  const fecha = new Date(Math.max(caja.apertura.getTime(), Math.min(tope, o.hora?.getTime() ?? tope)));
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
    // Lo apuntado se pasa una sola vez: si otro teléfono ya lo agregó, no se anota de nuevo.
    if (o.apuntes.length > 0) {
      const n = await tx.apunteCaja.updateMany({ where: { id: { in: o.apuntes }, estado: "pendiente" }, data: { estado: "agregado", resueltoEn: new Date() } });
      if (n.count !== o.apuntes.length) throw new YaAgregado();
    }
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
    if (o.apuntes.length > 0) await tx.apunteCaja.updateMany({ where: { id: { in: o.apuntes } }, data: { ventaId: v.id } });
    const contadas = lineas.filter((l) => l.cantidad > 0);
    if (contadas.length > 0) {
      // Lo que se contó después de esa venta ya la trae descontada: no se baja dos veces.
      const salen = await salidasDeStock(tx, await repartirTuyYo(tx, caja.ubicacionId, contadas.map((l) => ({ productoId: l.productoId, cantidad: l.cantidad }))));
      const contados = await tx.stock.findMany({ where: { ubicacionId: caja.ubicacionId, productoId: { in: salen.map((s) => s.productoId) }, contadoEn: { gt: fecha } }, select: { productoId: true } });
      const bajan = salen.filter((s) => !contados.some((c) => c.productoId === s.productoId));
      if (bajan.length > 0) await descontarVenta(tx, { ventaId: v.id, ubicacionId: caja.ubicacionId, lineas: bajan, fecha });
    }
    await tx.auditoria.create({ data: { usuarioId: u.sub, accion: "agregar_faltante", entidad: "Venta", entidadId: v.id, detalle: JSON.stringify({ monto, medio, de: nombre, cantidades: lineas.map((l) => l.cantidad || null), motivo: motivo || null, cajaCerrada: Boolean(caja.cierre), apuntes: o.apuntes.length || undefined, por: u.nombre }) } });
    return v;
  }).catch((e: unknown) => { if (e instanceof YaAgregado) return null; throw e; });
  if (!venta) return { error: "Eso ya se había agregado. Revisa las ventas." };
  await crearDocumentoVenta({ ventaId: venta.id, negocioId: cliente.id, tipo: "boleta", total: monto });

  return { id: venta.id, caja: caja.id };
}
