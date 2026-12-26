"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { TIPOS_CV, difTexto } from "@/lib/dominio/caja-vecina";
import { turnoCajaVecinaHoy } from "@/lib/dominio/caja-vecina-hoy";

const val = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const numero = (s: string) => Number(s.replace(/[^\d]/g, ""));
const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");

function refrescar() {
  revalidatePath("/caja/vecina");
  revalidatePath("/caja/pos/vecina");
  revalidatePath("/caja");
  revalidatePath("/caja/cierre");
  revalidatePath("/admin/caja-vecina");
  revalidatePath("/admin/cuadratura");
}

/** Registra un movimiento de Caja Vecina (separado de las ventas). */
export async function registrarMovCajaVecina(formData: FormData) {
  const tipoRaw = val(formData, "tipo");
  const tipo = (TIPOS_CV as readonly string[]).includes(tipoRaw) ? tipoRaw : "ajuste";
  // Apertura y cierre tienen su propio botón; aquí solo movimientos del turno.
  if (tipo === "apertura" || tipo === "cierre") return;
  // Solo se registra con la Caja Vecina abierta y sin cerrar (así el cierre no se descuadra).
  const turno = await turnoCajaVecinaHoy();
  if (!turno.abiertaAhora) return;
  const monto = numero(val(formData, "monto"));
  if (!Number.isFinite(monto) || monto <= 0) return;
  const foto = val(formData, "foto");
  const u = await usuarioActual();
  await prisma.movimientoCajaVecina.create({
    data: {
      tipo, monto,
      detalle: val(formData, "detalle") || null,
      foto: foto.startsWith("data:image") ? foto : null,
      usuarioId: u?.sub ?? null, nombreUsuario: u?.nombre ?? null,
    },
  });
  refrescar();
}

/**
 * Agregar o sacar efectivo de la Caja Vecina mientras está abierta (aparte de los
 * giros y depósitos, que ya no se anotan). Queda como "ajuste" (agregar) o "retiro"
 * (sacar) y entra al cuadre del cierre: efectivo + cupo debe dar lo de la apertura,
 * más lo agregado y menos lo sacado.
 */
export async function ajustarEfectivoCV(formData: FormData) {
  const volver = val(formData, "volver") === "/caja/pos/vecina" ? "/caja/pos/vecina" : "/caja/vecina";
  const accion = val(formData, "accion");
  const tipo = accion === "sacar" ? "retiro" : accion === "agregar" ? "ajuste" : null;
  const monto = numero(val(formData, "monto"));
  const turno = await turnoCajaVecinaHoy();
  if (tipo && turno.abiertaAhora && Number.isFinite(monto) && monto > 0) {
    const u = await usuarioActual();
    await prisma.movimientoCajaVecina.create({
      data: {
        tipo, monto,
        detalle: val(formData, "detalle") || null,
        usuarioId: u?.sub ?? null, nombreUsuario: u?.nombre ?? null,
      },
    });
    refrescar();
  }
  redirect(volver);
}

/** Borra un "agregar" o "sacar efectivo" mal escrito (solo con la caja abierta). */
export async function anularAjusteCV(formData: FormData) {
  const volver = val(formData, "volver") === "/caja/pos/vecina" ? "/caja/pos/vecina" : "/caja/vecina";
  const id = val(formData, "id");
  const turno = await turnoCajaVecinaHoy();
  const mov = turno.abiertaAhora ? turno.movs.find((m) => m.id === id) : null;
  if (mov && (mov.tipo === "ajuste" || mov.tipo === "retiro")) {
    await prisma.movimientoCajaVecina.delete({ where: { id } });
    refrescar();
  }
  redirect(volver);
}

/**
 * Abre la Caja Vecina: efectivo disponible + cupo de la máquina. La pantalla trae
 * escrito lo que quedó al último cierre, para confirmarlo; si se abre con otros
 * montos, queda anotada la diferencia.
 */
export async function abrirCajaVecina(formData: FormData) {
  const efectivoTxt = val(formData, "efectivo");
  const cupoTxt = val(formData, "saldoMaquina");
  if (!efectivoTxt && !cupoTxt) return;
  const efectivo = numero(efectivoTxt) || 0;
  const saldoMaquina = numero(cupoTxt) || 0;
  // No abrir dos veces. Uno de otro día no estorba: ya quedó cerrado solo.
  const turno = await turnoCajaVecinaHoy();
  if (turno.abiertaAhora) return;
  const notas: string[] = [];
  const desglose = val(formData, "efectivo_desglose");
  if (desglose) notas.push(`Billetes/monedas: ${desglose}`);
  const q = turno.quedo;
  if (q?.sinContar) {
    // No se contó al cerrar: vale el total, porque los giros pasan plata del efectivo al cupo.
    const debia = (q.efectivo ?? 0) + (q.cupo ?? 0), hay = efectivo + saldoMaquina;
    notas.push(`El cierre anterior fue sin contar: debía haber ${CLP(debia)} y se abrió con ${CLP(hay)}. ${difTexto(hay, debia)}`);
  }
  if (q && !q.sinContar && q.efectivo != null && q.efectivo !== efectivo) notas.push(`Al cierre anterior quedó efectivo ${CLP(q.efectivo)}; se abrió con ${CLP(efectivo)}`);
  if (q && !q.sinContar && q.cupo != null && q.cupo !== saldoMaquina) notas.push(`Al cierre anterior quedó cupo ${CLP(q.cupo)}; se abrió con ${CLP(saldoMaquina)}`);
  const fotoRaw = val(formData, "foto");
  const u = await usuarioActual();
  await prisma.movimientoCajaVecina.create({
    data: {
      tipo: "apertura",
      monto: efectivo,
      saldoMaquina,
      detalle: notas.length ? notas.join(" · ") : null,
      foto: fotoRaw.startsWith("data:image") ? fotoRaw : null,
      usuarioId: u?.sub ?? null, nombreUsuario: u?.nombre ?? null,
    },
  });
  refrescar();
}

/**
 * Guarda el cierre del turno abierto: efectivo disponible y cupo de la máquina, y si
 * durante el día se agregó o sacó efectivo de afuera. Devuelve false si no había
 * turno abierto (ya se cerró): así un segundo toque no crea otro cierre.
 */
async function guardarCierre(formData: FormData): Promise<boolean> {
  const efectivoTxt = val(formData, "efectivoContado");
  const cupoTxt = val(formData, "saldoMaquinaFinal");
  // Sin los dos montos no se cierra (antes se guardaba un 0 y el cuadre salía mal).
  if (efectivoTxt === "" || cupoTxt === "") return false;
  const efectivoContado = numero(efectivoTxt) || 0;
  const saldoMaquinaFinal = numero(cupoTxt) || 0;
  const agregado = numero(val(formData, "efectivoAgregado")) || 0;
  const sacado = numero(val(formData, "efectivoSacado")) || 0;
  const notas = val(formData, "notas");
  const turno = await turnoCajaVecinaHoy();
  if (!turno.abiertaAhora) return false;
  const u = await usuarioActual();
  const r = turno.resumen;
  const totalEsperado = r.totalEsperado + agregado - sacado;
  const detalle =
    `Efectivo contado: ${efectivoContado} · Saldo máquina final: ${saldoMaquinaFinal}` +
    (agregado ? ` · Agregado: ${agregado}` : "") +
    (sacado ? ` · Sacado: ${sacado}` : "") +
    ` · Total esperado (efectivo + cupo): ${totalEsperado}` +
    (notas ? ` · ${notas}` : "");
  await prisma.movimientoCajaVecina.create({
    data: {
      tipo: "cierre",
      monto: 0, // el cierre no mueve el efectivo, solo deja registro
      saldoMaquina: saldoMaquinaFinal,
      detalle,
      usuarioId: u?.sub ?? null, nombreUsuario: u?.nombre ?? null,
    },
  });
  refrescar();
  return true;
}

/**
 * Cierra la Caja Vecina en el MISMO paso que la caja del local (cuadre automático).
 * Cada caja guarda su propia plata: aquí solo se registra el cierre de Caja Vecina
 * con lo que se contó en sus campos (cvEfectivoContado y cvSaldoMaquina).
 */
export async function cerrarCajaVecinaJunto(formData: FormData): Promise<boolean> {
  const efectivo = val(formData, "cvEfectivoContado");
  const cupo = val(formData, "cvSaldoMaquina");
  if (efectivo === "" || cupo === "") return false;
  const fd = new FormData();
  fd.set("efectivoContado", efectivo);
  fd.set("saldoMaquinaFinal", cupo);
  fd.set("efectivoAgregado", val(formData, "cvAgregado"));
  fd.set("efectivoSacado", val(formData, "cvSacado"));
  fd.set("notas", "Cerrada junto con la caja del local");
  return guardarCierre(fd);
}

/** Cierra la Caja Vecina y vuelve a la pantalla, que muestra el resumen para enviar. */
export async function cerrarCajaVecina(formData: FormData) {
  const ok = await guardarCierre(formData);
  // Si faltó un monto, vuelve al cierre con aviso; si ya estaba cerrada, a la pantalla principal.
  const turno = ok ? null : await turnoCajaVecinaHoy();
  if (turno?.abiertaAhora) redirect("/caja/vecina/cierre?error=montos");
  redirect("/caja/vecina?cerrada=1");
}

/** Igual que `cerrarCajaVecina`, pero vuelve a la Caja Vecina del POS (TUU). */
export async function cerrarCajaVecinaPOS(formData: FormData) {
  await guardarCierre(formData);
  redirect("/caja/pos/vecina");
}

/**
 * Borra un movimiento de Caja Vecina. Solo del turno abierto, y nunca el cierre:
 * si se borraba el cierre, la caja volvía a quedar abierta y pedía cerrar otra vez.
 * La apertura solo se puede anular si todavía no hay movimientos.
 */
export async function eliminarMovCajaVecina(formData: FormData) {
  const id = val(formData, "id");
  if (!id) return;
  const turno = await turnoCajaVecinaHoy();
  if (!turno.abiertaAhora) return;
  const mov = turno.movs.find((m) => m.id === id);
  if (!mov || mov.tipo === "cierre") return;
  if (mov.tipo === "apertura" && turno.movs.length > 1) return;
  await prisma.movimientoCajaVecina.delete({ where: { id } });
  refrescar();
}
