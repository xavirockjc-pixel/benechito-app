"use server";

// Acciones de la Caja POS (versión ligera para dispositivos TUU/SUNMI con Chrome viejo).
// NO reimplementa la lógica de negocio: reutiliza las MISMAS acciones de la caja normal
// (mismo backend, base de datos, stock, precios y registro de ventas). Sólo agrega la
// revalidación de la ruta /caja/pos y mantiene al cajero dentro del POS al cerrar.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { abrirCaja, venderCaja, sesionParaCerrar } from "../actions";
import { abrirCajaVecina, registrarMovCajaVecina, cerrarCajaVecinaPOS, cerrarCajaVecinaJunto } from "../vecina/actions";
import { guardarCierreSesion, cierreSinContar } from "@/lib/dominio/caja-local";

/** Abre la caja (reutiliza la acción original) y refresca el POS. */
export async function abrirCajaPOS(formData: FormData) {
  await abrirCaja(formData);
  revalidatePath("/caja/pos");
  redirect("/caja/pos");
}

/** Registra una venta de mostrador (reutiliza la acción original) y refresca el POS. */
export async function venderCajaPOS(formData: FormData) {
  // venderCaja vuelve al POS con el aviso "✓ Venta guardada" (volver=/caja/pos).
  const fallo = await venderCaja(formData);
  revalidatePath("/caja/pos");
  redirect(fallo ? `/caja/pos?fallo=${fallo}` : "/caja/pos");
}

/**
 * Cierra la caja guardando el efectivo contado y lo que queda en el cajón. Es la
 * misma lógica de la caja normal, pero vuelve al POS (/caja/pos), que muestra el
 * resumen del cierre y la apertura del día siguiente con lo que quedó.
 */
export async function cerrarCajaPOS(formData: FormData) {
  // Cierra exactamente la caja que se mostraba en el POS (campo oculto sesionId).
  const sesion = await sesionParaCerrar(formData);
  if (sesion) {
    // No se cierra con el efectivo en 0 si debería haber plata (no se contó).
    if (await cierreSinContar(sesion, formData)) redirect("/caja/pos?error=sin_contar");
    // Caja Vecina en el mismo paso, cada una con su plata (si se llenaron sus campos).
    await cerrarCajaVecinaJunto(formData);
    await guardarCierreSesion(sesion, formData);
  }
  revalidatePath("/caja/pos");
  redirect("/caja/pos");
}

/* ============================ AGREGAR PRODUCTO (POS) ============================ */
/**
 * Alta de producto desde el POS de la TUU. Misma lógica que `agregarProductoCaja`
 * (crea producto + precio en lista Sala + stock inicial en Sala con su movimiento),
 * pero sin voz/cámara y volviendo a /caja/pos/nuevo con aviso de éxito.
 */
export async function agregarProductoPOS(formData: FormData) {
  const nombre = String(formData.get("nombre") ?? "").trim();
  const linea = String(formData.get("linea") ?? "").trim();
  if (!nombre || !linea) {
    redirect("/caja/pos/nuevo?err=1");
  }

  const tipo = String(formData.get("tipo") ?? "") === "propio" ? "propio" : "reventa";
  const formato = String(formData.get("formato") ?? "").trim() || null;
  const fotoUrl = String(formData.get("fotoUrl") ?? "").trim() || null;
  const precio = Math.max(0, Math.floor(Number(String(formData.get("precio") ?? "0").replace(/\D/g, "")) || 0));
  const stockIni = Math.max(0, Math.floor(Number(String(formData.get("stock") ?? "0").replace(/\D/g, "")) || 0));
  const stockMinimo = Math.max(0, Math.floor(Number(String(formData.get("stockMinimo") ?? "0").replace(/\D/g, "")) || 0));

  const prod = await prisma.producto.create({
    data: {
      nombre, linea, formato, tipo,
      seccion: tipo === "reventa" ? "distribucion" : "propio",
      // Lo que se crea desde el POS es del LOCAL: no aparece en bodega ni en el camión.
      soloLocal: true,
      fotoUrl, activo: true, stockMinimo,
    },
  });

  const salaLista =
    (await prisma.listaPrecio.findFirst({ where: { canal: "sala" } })) ??
    (await prisma.listaPrecio.findFirst({ where: { activo: true } }));
  if (salaLista && precio > 0) {
    await prisma.precioProducto.create({ data: { productoId: prod.id, listaId: salaLista.id, cantidadMinima: 1, precio } });
  }

  const salaUbic =
    (await prisma.ubicacion.findFirst({ where: { tipo: "sala" } })) ??
    (await prisma.ubicacion.findFirst());
  if (salaUbic && stockIni > 0) {
    await prisma.stock.create({ data: { productoId: prod.id, ubicacionId: salaUbic.id, cantidad: stockIni } });
    await prisma.movimientoStock.create({ data: { productoId: prod.id, tipo: "ingreso", ubicacionDestinoId: salaUbic.id, cantidad: stockIni } });
  }

  revalidatePath("/caja/pos");
  revalidatePath("/caja/pos/nuevo");
  revalidatePath("/caja");
  revalidatePath("/admin/productos");
  redirect("/caja/pos/nuevo?ok=" + encodeURIComponent(nombre));
}

/* ============================ CAJA VECINA (POS) ============================ */
/** Abre la Caja Vecina (reutiliza la acción original) y vuelve al POS. */
export async function abrirVecinaPOS(formData: FormData) {
  await abrirCajaVecina(formData);
  revalidatePath("/caja/pos/vecina");
  redirect("/caja/pos/vecina");
}

/** Registra un movimiento de Caja Vecina (reutiliza la acción original) y vuelve al POS. */
export async function movVecinaPOS(formData: FormData) {
  await registrarMovCajaVecina(formData);
  revalidatePath("/caja/pos/vecina");
  redirect("/caja/pos/vecina");
}

/** Cierra la Caja Vecina del día y vuelve a la Caja Vecina del POS. */
export async function cerrarVecinaPOS(formData: FormData) {
  await cerrarCajaVecinaPOS(formData);
}
