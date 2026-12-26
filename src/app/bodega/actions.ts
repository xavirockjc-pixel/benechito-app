"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { borrarCookieSesion, usuarioActual } from "@/lib/auth";

/** Cierra la sesión. */
export async function logout() {
  await borrarCookieSesion();
  redirect("/login");
}

/**
 * Empezar nuevo día / nuevo cómputo: mueve el inicio del período a ahora.
 * Lo anterior queda oculto del conteo del día (NO se borra), y se recuenta desde cero.
 */
export async function empezarNuevoDia() {
  const emp = await prisma.empresa.findFirst({ select: { id: true } });
  if (emp) await prisma.empresa.update({ where: { id: emp.id }, data: { periodoDesde: new Date() } });
  revalidatePath("/bodega");
  revalidatePath("/produccion");
  revalidatePath("/admin");
}

/** Ubicación de una zona operativa: "bodega" o "sala" (local). */
async function ubicacionDeZona(zona: string): Promise<string | null> {
  const tipo = zona === "sala" ? "sala" : "bodega";
  const u = (await prisma.ubicacion.findFirst({ where: { tipo } })) ?? (await prisma.ubicacion.findFirst({ where: { tipo: "bodega" } }));
  return u?.id ?? null;
}

type ItemMov = { id: string; delta: number; nombre?: string }; // id = "prod:<id>" | "sab:<id>"

/**
 * Aplica movimientos de stock en una zona (bodega o local/sala). delta>0 = entra
 * (producción/recepción), delta<0 = sale (merma/ajuste). Productos (Stock) y
 * sabores (StockSabor). Nunca deja el stock por debajo de 0. Deja registro diario.
 */
export async function moverStockBodega(formData: FormData) {
  const zona = String(formData.get("zona") ?? "bodega").trim() === "sala" ? "sala" : "bodega";
  let items: ItemMov[] = [];
  try {
    items = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    return;
  }
  items = items.filter((i) => typeof i.id === "string" && Number.isFinite(i.delta) && i.delta !== 0);
  if (items.length === 0) return;

  const ubic = await ubicacionDeZona(zona);
  if (!ubic) return;

  const u = await usuarioActual();

  const registrar = (clase: "producto" | "sabor", refId: string, nombre: string, aplicado: number) =>
    prisma.movimientoBodega.create({
      data: {
        zona,
        ubicacionId: ubic,
        tipo: aplicado > 0 ? "entrada" : "merma",
        // Entrada por voz/mano del bodeguero → "manual"; si es salida, es merma.
        motivo: aplicado > 0 ? "manual" : "merma",
        clase,
        refId,
        nombre,
        cantidad: Math.abs(aplicado),
        usuarioId: u?.sub ?? null,
        nombreUsuario: u?.nombre ?? null,
      },
    });

  for (const it of items) {
    const [kind, realId] = it.id.split(":");
    if (!realId) continue;
    const nombre = it.nombre?.trim() || realId;

    if (kind === "prod") {
      const actual = await prisma.stock.findUnique({ where: { productoId_ubicacionId: { productoId: realId, ubicacionId: ubic } } });
      const disponible = actual?.cantidad ?? 0;
      const nueva = Math.max(0, disponible + it.delta);
      const aplicado = nueva - disponible;
      if (aplicado === 0) continue;
      await prisma.stock.upsert({
        where: { productoId_ubicacionId: { productoId: realId, ubicacionId: ubic } },
        update: { cantidad: nueva },
        create: { productoId: realId, ubicacionId: ubic, cantidad: nueva },
      });
      await prisma.movimientoStock.create({
        data: {
          productoId: realId,
          tipo: aplicado > 0 ? (zona === "sala" ? "ingreso" : "produccion") : "merma",
          ubicacionDestinoId: aplicado > 0 ? ubic : null,
          ubicacionOrigenId: aplicado < 0 ? ubic : null,
          cantidad: Math.abs(aplicado),
          referencia: zona === "sala" ? "local-app" : "bodega-app",
        },
      });
      await registrar("producto", realId, nombre, aplicado);
    } else if (kind === "sab") {
      const actual = await prisma.stockSabor.findUnique({ where: { saborId_ubicacionId: { saborId: realId, ubicacionId: ubic } } });
      const disponible = actual?.cantidad ?? 0;
      const nueva = Math.max(0, disponible + it.delta);
      const aplicado = nueva - disponible;
      if (aplicado === 0) continue;
      await prisma.stockSabor.upsert({
        where: { saborId_ubicacionId: { saborId: realId, ubicacionId: ubic } },
        update: { cantidad: nueva },
        create: { saborId: realId, ubicacionId: ubic, cantidad: nueva },
      });
      await registrar("sabor", realId, nombre, aplicado);
    }
  }

  revalidatePath(zona === "sala" ? "/caja/distribucion" : "/bodega");
  redirect(zona === "sala" ? "/caja/distribucion?ok=1" : "/bodega?ok=1");
}

/**
 * Corrige/pone el stock REAL directo (conteo), sin pasar por ventas ni entradas.
 * Se escribe cuántos hay de verdad y el sistema lo deja en ese número. SIEMPRE
 * guarda el ajuste (diferencia) como movimiento, para después comparar contra lo
 * que se vendió. Excepción hasta tener un orden fijo de entradas/salidas.
 * zona = "bodega" | "sala". items = [{ id:"prod:<id>"|"sab:<id>", cantidad:<real> }]
 */
export async function fijarStockConteo(formData: FormData) {
  const zona = String(formData.get("zona") ?? "bodega").trim() === "sala" ? "sala" : "bodega";
  let items: { id: string; cantidad: number }[] = [];
  try {
    items = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    return;
  }
  items = items.filter((i) => typeof i.id === "string" && Number.isFinite(i.cantidad) && i.cantidad >= 0);
  if (items.length === 0) return;

  // Nota del porqué de la rectificación (dónde quedó, qué faltó ingresar, quién sacó…).
  const nota = String(formData.get("nota") ?? "").trim().slice(0, 200);

  const ubic = await ubicacionDeZona(zona);
  if (!ubic) return;
  const u = await usuarioActual();

  for (const it of items) {
    const [kind, realId] = it.id.split(":");
    if (!realId) continue;
    const nueva = Math.max(0, Math.floor(it.cantidad));

    if (kind === "prod") {
      const actual = await prisma.stock.findUnique({ where: { productoId_ubicacionId: { productoId: realId, ubicacionId: ubic } } });
      const disponible = actual?.cantidad ?? 0;
      const delta = nueva - disponible;
      if (delta === 0) continue;
      await prisma.stock.upsert({
        where: { productoId_ubicacionId: { productoId: realId, ubicacionId: ubic } },
        update: { cantidad: nueva, contadoEn: new Date() },
        create: { productoId: realId, ubicacionId: ubic, cantidad: nueva, contadoEn: new Date() },
      });
      const prod = await prisma.producto.findUnique({ where: { id: realId }, select: { nombre: true } });
      await prisma.movimientoStock.create({
        data: {
          productoId: realId, tipo: "ajuste",
          ubicacionDestinoId: delta > 0 ? ubic : null,
          ubicacionOrigenId: delta < 0 ? ubic : null,
          cantidad: Math.abs(delta), referencia: `conteo-${zona}`,
        },
      });
      await prisma.movimientoBodega.create({
        data: {
          zona, ubicacionId: ubic, tipo: "ajuste", clase: "producto", refId: realId,
          nombre: prod?.nombre ?? realId, detalle: `Quedó en ${nueva}${nota ? ` · ${nota}` : ""}`, cantidad: Math.abs(delta),
          usuarioId: u?.sub ?? null, nombreUsuario: u?.nombre ?? null,
        },
      });
    } else if (kind === "sab") {
      const actual = await prisma.stockSabor.findUnique({ where: { saborId_ubicacionId: { saborId: realId, ubicacionId: ubic } } });
      const disponible = actual?.cantidad ?? 0;
      const delta = nueva - disponible;
      if (delta === 0) continue;
      await prisma.stockSabor.upsert({
        where: { saborId_ubicacionId: { saborId: realId, ubicacionId: ubic } },
        update: { cantidad: nueva },
        create: { saborId: realId, ubicacionId: ubic, cantidad: nueva },
      });
      const sab = await prisma.sabor.findUnique({ where: { id: realId }, select: { nombre: true } });
      await prisma.movimientoBodega.create({
        data: {
          zona, ubicacionId: ubic, tipo: "ajuste", clase: "sabor", refId: realId,
          nombre: sab?.nombre ?? realId, detalle: `Quedó en ${nueva}${nota ? ` · ${nota}` : ""}`, cantidad: Math.abs(delta),
          usuarioId: u?.sub ?? null, nombreUsuario: u?.nombre ?? null,
        },
      });
    }
  }

  if (zona === "sala") {
    revalidatePath("/caja/inventario");
    revalidatePath("/caja");
    redirect("/caja/inventario?ok=1");
  }
  revalidatePath("/bodega");
  redirect("/bodega?ok=1");
}

/**
 * Crea un producto de distribución (reventa) desde el local, indicando tipo y sabor,
 * y opcionalmente recibe una cantidad inicial en la sala. Nombre = "Tipo Sabor Formato".
 */
/**
 * Crea un producto NUEVO desde la app Bodega (con foto y voz) e ingresa su stock
 * inicial a la bodega. Registra el movimiento para el registro del día.
 */
export async function crearProductoBodega(formData: FormData) {
  const nombre = String(formData.get("nombre") ?? "").trim();
  const linea = String(formData.get("linea") ?? "").trim() || "reventa";
  const formato = String(formData.get("formato") ?? "").trim() || null;
  const tipo = String(formData.get("tipo") ?? "") === "propio" ? "propio" : "reventa";
  const fotoUrl = String(formData.get("fotoUrl") ?? "").trim() || null;
  const cantidad = Math.max(0, Math.floor(Number(String(formData.get("cantidad") ?? "0").replace(/\D/g, "")) || 0));
  const stockMinimo = Math.max(0, Math.floor(Number(String(formData.get("stockMinimo") ?? "0").replace(/\D/g, "")) || 0));
  if (!nombre) return;

  // Evita duplicar por nombre.
  let producto = await prisma.producto.findFirst({ where: { nombre } });
  if (!producto) {
    producto = await prisma.producto.create({
      data: { nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1), linea, formato, tipo, seccion: tipo === "reventa" ? "distribucion" : "propio", activo: true, fotoUrl, stockMinimo },
    });
  }

  const bodega = await ubicacionDeZona("bodega");
  if (bodega && cantidad > 0) {
    const u = await usuarioActual();
    await prisma.stock.upsert({
      where: { productoId_ubicacionId: { productoId: producto.id, ubicacionId: bodega } },
      update: { cantidad: { increment: cantidad } },
      create: { productoId: producto.id, ubicacionId: bodega, cantidad },
    });
    await prisma.movimientoStock.create({
      data: { productoId: producto.id, tipo: "ingreso", ubicacionDestinoId: bodega, cantidad, referencia: "bodega-app" },
    });
    await prisma.movimientoBodega.create({
      data: { zona: "bodega", ubicacionId: bodega, tipo: "entrada", motivo: "manual", clase: "producto", refId: producto.id, nombre, cantidad, usuarioId: u?.sub ?? null, nombreUsuario: u?.nombre ?? null },
    });
  }

  revalidatePath("/bodega");
  redirect("/bodega/stock?ok=nuevo");
}

/** Registra dinero recibido en bodega/fábrica (venta directa): monto + de quién. */
export async function registrarDineroBodega(formData: FormData) {
  const monto = Math.max(0, Math.floor(Number(String(formData.get("monto") ?? "").replace(/[^\d]/g, "")) || 0));
  if (monto <= 0) return;
  const concepto = String(formData.get("concepto") ?? "").trim() || null;
  const contraparte = String(formData.get("contraparte") ?? "").trim() || null;
  const u = await usuarioActual();
  await prisma.dineroBodega.create({
    data: { monto, concepto, contraparte, usuarioId: u?.sub ?? null, nombreUsuario: u?.nombre ?? null },
  });
  revalidatePath("/bodega");
  redirect("/bodega?ok=1");
}

/** Cierra la caja de dinero de fábrica del día: marca lo pendiente como cerrado. */
export async function cerrarDineroBodega() {
  await prisma.dineroBodega.updateMany({ where: { cerrado: false }, data: { cerrado: true, cerradoEn: new Date() } });
  revalidatePath("/bodega");
  redirect("/bodega?ok=1");
}

export async function crearProductoDistribucion(formData: FormData) {
  const tipo = String(formData.get("tipoProducto") ?? "").trim(); // ej: Bebida, Snack
  const sabor = String(formData.get("saborProducto") ?? "").trim(); // ej: Coca, Naranja
  const formato = String(formData.get("formato") ?? "").trim(); // ej: 350ml
  const cantidad = Number(String(formData.get("cantidad") ?? "0").trim());
  if (!tipo && !sabor) return;

  const nombre = [tipo, sabor, formato].filter(Boolean).join(" ").trim();
  if (!nombre) return;

  // Evita duplicados por nombre.
  let producto = await prisma.producto.findFirst({ where: { nombre } });
  if (!producto) {
    producto = await prisma.producto.create({
      data: {
        nombre,
        linea: "reventa",
        categoria: tipo || "Distribución",
        formato: formato || null,
        tipo: "reventa",
        soloLocal: true,
        activo: true,
      },
    });
  }

  if (Number.isFinite(cantidad) && cantidad > 0) {
    const sala = await ubicacionDeZona("sala");
    if (sala) {
      const u = await usuarioActual();
      await prisma.stock.upsert({
        where: { productoId_ubicacionId: { productoId: producto.id, ubicacionId: sala } },
        update: { cantidad: { increment: cantidad } },
        create: { productoId: producto.id, ubicacionId: sala, cantidad },
      });
      await prisma.movimientoStock.create({
        data: { productoId: producto.id, tipo: "ingreso", ubicacionDestinoId: sala, cantidad, referencia: "local-app" },
      });
      await prisma.movimientoBodega.create({
        data: {
          zona: "sala", ubicacionId: sala, tipo: "entrada", motivo: "manual", clase: "producto",
          refId: producto.id, nombre, cantidad,
          usuarioId: u?.sub ?? null, nombreUsuario: u?.nombre ?? null,
        },
      });
    }
  }

  revalidatePath("/caja/distribucion");
  redirect("/caja/distribucion?ok=1");
}
