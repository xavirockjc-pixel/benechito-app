import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { resumenCajaLocal } from "./caja-local-resumen";
import { CUADRE_ACTIVO, leerMaquina, notaMaquina } from "./cuadre-caja";

// Caja del local (SesionCaja): cierre con "queda en caja" y apertura que parte de ahí.
// Funciones de servidor compartidas por la caja normal (/caja) y el POS (/caja/pos).

/** Ubicación de la sala (donde vive la caja). */
async function salaId(): Promise<string | null> {
  const s = (await prisma.ubicacion.findFirst({ where: { tipo: "sala" } })) ??
    (await prisma.ubicacion.findFirst());
  return s?.id ?? null;
}

/**
 * Lo que quedó en el cajón al último cierre: con eso parte la caja siguiente.
 * Cierres antiguos no guardaban "queda en caja": ahí se usa lo contado.
 */
export async function quedoUltimoCierre() {
  const sala = await salaId();
  if (!sala) return null;
  const s = await prisma.sesionCaja.findFirst({
    where: { ubicacionId: sala, estado: "cerrada" },
    orderBy: { fechaCierre: "desc" },
    select: { efectivoQueda: true, efectivoContado: true, fechaCierre: true },
  });
  if (!s) return null;
  const monto = s.efectivoQueda ?? s.efectivoContado;
  if (monto == null) return null;
  return { monto: Number(monto), exacto: s.efectivoQueda != null, fecha: s.fechaCierre };
}

/**
 * Datos del cierre que vienen del formulario: efectivo contado, apartado, lo que se
 * DEJA en el cajón para el día siguiente (si no se escribe, queda todo lo contado)
 * y notas. Devuelve null si el contado no es un número válido.
 */
export async function datosCierre(formData: FormData) {
  // Pesos chilenos sin decimales: se ignoran puntos de miles y cualquier otro signo.
  const contadoTxt = String(formData.get("efectivoContado") ?? "").trim().replace(/[^\d]/g, "");
  if (contadoTxt === "") return null;
  const contado = Number(contadoTxt);
  if (!Number.isFinite(contado) || contado < 0) return null;
  // Dinero guardado APARTE del cajón (no es parte de lo que debe quedar en caja).
  const apartadoRaw = Number(String(formData.get("efectivoApartado") ?? "").trim().replace(/[^\d]/g, ""));
  const apartado = Number.isFinite(apartadoRaw) && apartadoRaw > 0 ? apartadoRaw : null;
  const quedaTxt = String(formData.get("efectivoQueda") ?? "").trim().replace(/[^\d]/g, "");
  const quedaRaw = quedaTxt === "" ? contado : Number(quedaTxt);
  // No se puede dejar más de lo que hay en el cajón.
  const queda = Math.max(0, Math.min(Number.isFinite(quedaRaw) ? quedaRaw : contado, contado));
  const notas = String(formData.get("notas") ?? "").trim();
  return { contado, apartado, queda, notas };
}

/** Guarda el cierre de una sesión abierta (una sola vez; un segundo toque no pisa el primero). */
export async function guardarCierreSesion(sesion: { id: string; notas: string | null }, formData: FormData) {
  const d = await datosCierre(formData);
  if (!d) return false;
  // Total de la máquina de tarjetas (cuadre automático): va en las notas del cierre.
  const maquina = CUADRE_ACTIVO ? leerMaquina(formData) : null;
  const notas = [sesion.notas, d.notas, maquina != null ? notaMaquina(maquina) : null].filter(Boolean).join(" · ") || null;
  const r = await prisma.sesionCaja.updateMany({
    where: { id: sesion.id, estado: "abierta" },
    data: {
      estado: "cerrada",
      efectivoContado: d.contado,
      efectivoApartado: d.apartado,
      efectivoQueda: d.queda,
      desgloseCierre: String(formData.get("efectivoContado_desglose") ?? "").trim() || null,
      fechaCierre: new Date(),
      notas,
    },
  });
  revalidatePath("/caja");
  revalidatePath("/caja/pos");
  revalidatePath("/admin/caja");
  revalidatePath("/admin/cuadratura");
  return r.count > 0;
}

/**
 * ¿Se está cerrando sin contar el efectivo? (contado y apartado en 0 cuando debería
 * haber plata en el cajón). Así pasó el 19-12: la caja quedó con "faltan" todo el día.
 */
export async function cierreSinContar(sesion: { id: string; fondoInicial: unknown; fechaApertura: Date }, formData: FormData) {
  const d = await datosCierre(formData);
  if (!d) return true;
  if (d.contado > 0 || (d.apartado ?? 0) > 0) return false;
  const [ventas, movimientos] = await Promise.all([
    prisma.venta.findMany({ where: { sesionCajaId: sesion.id }, include: { pagos: true } }),
    prisma.movimientoCaja.findMany({ where: { sesionCajaId: sesion.id } }),
  ]);
  return resumenCajaLocal(sesion, ventas, movimientos).esperado > 0;
}

/** La última caja cerrada del local, con sus ventas y movimientos (para mostrar su resumen). */
export async function ultimaSesionCerrada() {
  const sala = await salaId();
  if (!sala) return null;
  const sesion = await prisma.sesionCaja.findFirst({
    where: { ubicacionId: sala, estado: "cerrada" },
    orderBy: { fechaCierre: "desc" },
  });
  if (!sesion) return null;
  const [ventas, movimientos] = await Promise.all([
    prisma.venta.findMany({ where: { sesionCajaId: sesion.id }, include: { pagos: true } }),
    prisma.movimientoCaja.findMany({ where: { sesionCajaId: sesion.id } }),
  ]);
  return { sesion, ventas, movimientos };
}
