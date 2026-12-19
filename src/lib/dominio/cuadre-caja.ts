// Cuadre automático del cierre de caja (módulo activable por negocio).
//
// Junta en un solo resultado lo que el dueño revisaría a mano al final del día:
//   1. Tarjeta: el total que marca la máquina contra las ventas anotadas con tarjeta.
//   2. Efectivo: lo contado (+ apartado) contra lo que debería haber.
//   3. Caja Vecina: su efectivo va APARTE; si una caja sobra lo que a la otra le falta,
//      se avisa que la plata se mezcló (por ejemplo, un giro pagado con plata de ventas).
//   4. Posibles causas de lo que falte: venta que calza con el monto, diferencia chica
//      (vuelto), fiados del día, transferencias por revisar.
//
// Es lógica pura (sin base de datos): sirve igual para el POS, la caja normal, el
// resumen de WhatsApp y cualquier app del Ecosystem que tenga caja.
//
// Para apagarlo en un negocio: variable de entorno CUADRE_CAJA=off.

export const CUADRE_ACTIVO = (process.env.CUADRE_CAJA ?? "").toLowerCase() !== "off";

const CLP = (n: number) => (n < 0 ? "-$" : "$") + Math.round(Math.abs(n)).toLocaleString("es-CL");
const num = (v: unknown) => Number(v ?? 0);

/* ----------------------- Total de la máquina de tarjetas ----------------------- */
// Se guarda dentro de las notas del cierre ("Máquina tarjetas: 90850"), igual que
// Caja Vecina guarda su efectivo contado en el detalle. Así no hace falta cambiar la base.

const TAG_MAQUINA = /M[aá]quina tarjetas:\s*(\d+)/i;

export function maquinaDeNotas(notas?: string | null): number | null {
  const m = notas?.match(TAG_MAQUINA);
  return m ? Number(m[1]) : null;
}

export function notaMaquina(monto: number) {
  return `Máquina tarjetas: ${Math.round(monto)}`;
}

/** Lee el total de la máquina escrito en el formulario de cierre (vacío = no se anotó). */
export function leerMaquina(formData: FormData): number | null {
  const txt = String(formData.get("maquinaTarjetas") ?? "").replace(/[^\d]/g, "");
  if (txt === "") return null;
  const n = Number(txt);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/* ----------------------------------- Cuadre ----------------------------------- */

export type ResumenParaCuadre = {
  esperado: number;
  efectivoVentas: number;
  debito: number;
  transferencia: number;
  contado: number | null;
  apartado: number;
};

export type VentaParaCuadre = {
  id: string;
  total: unknown;
  fecha: Date | string;
  estadoPago?: string | null;
  pagos: { medio: string; monto: unknown; fecha: Date | string }[];
};

export type CajaVecinaParaCuadre = {
  giros: number;
  efectivoEsperado: number;
  /** null si la Caja Vecina todavía no se cierra (no se contó). */
  efectivoContado: number | null;
} | null;

export type Cuadre = {
  /** "sin_conteo" cuando se cerró sin contar el efectivo (en 0 con plata esperada). */
  estado: "cuadra" | "sobra" | "falta" | "sin_conteo";
  /** Diferencia del efectivo del local tal como quedó (contado + apartado − esperado). */
  difEfectivo: number | null;
  /** Máquina − ventas anotadas con tarjeta (null si no se anotó la máquina). */
  difTarjeta: number | null;
  maquina: number | null;
  /** Lo que queda sin explicar después de las correcciones de abajo. */
  difFinal: number | null;
  /** Cosas a revisar, en palabras simples, de la más probable a la menos. */
  causas: string[];
  /** Datos útiles que no son diferencias (fiados, transferencias). */
  avisos: string[];
};

/** Diferencias de hasta este monto se tratan como vuelto mal dado. */
const DIF_CHICA = 1000;

function difTxt(d: number) {
  return d === 0 ? "cuadra exacto" : d > 0 ? `sobran ${CLP(d)}` : `faltan ${CLP(-d)}`;
}

function horaTxt(f: Date | string) {
  return new Date(f).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Santiago" });
}

/**
 * Busca ventas en efectivo cuyo monto calce con lo que falta (una sola, o dos juntas).
 * Una venta anotada que no se pagó es la causa más común de un faltante.
 */
function ventasQueCalzan(ventas: VentaParaCuadre[], falta: number) {
  const tol = Math.max(500, Math.round(falta * 0.03));
  const efectivo = ventas
    .map((v) => ({
      v,
      monto: v.pagos.filter((p) => p.medio === "efectivo").reduce((s, p) => s + num(p.monto), 0),
    }))
    .filter((x) => x.monto > 0);
  const solas = efectivo
    .filter((x) => Math.abs(x.monto - falta) <= tol)
    .sort((a, b) => Math.abs(a.monto - falta) - Math.abs(b.monto - falta))
    .slice(0, 2);
  if (solas.length) return solas.map((x) => [x]);
  // Dos ventas juntas (solo entre las más grandes, para no listar cualquier combinación).
  const grandes = efectivo.filter((x) => x.monto >= falta * 0.2).sort((a, b) => b.monto - a.monto).slice(0, 12);
  const pares: { par: typeof grandes; d: number }[] = [];
  for (let i = 0; i < grandes.length; i++) {
    for (let j = i + 1; j < grandes.length; j++) {
      const d = Math.abs(grandes[i].monto + grandes[j].monto - falta);
      if (d <= tol) pares.push({ par: [grandes[i], grandes[j]], d });
    }
  }
  return pares.sort((a, b) => a.d - b.d).slice(0, 1).map((p) => p.par);
}

export function cuadrarCaja(input: {
  r: ResumenParaCuadre;
  ventas: VentaParaCuadre[];
  maquina: number | null;
  cv: CajaVecinaParaCuadre;
}): Cuadre {
  const { r, ventas, maquina, cv } = input;
  const causas: string[] = [];
  const avisos: string[] = [];

  // Fiados del turno: no entran al efectivo, pero el dueño quiere saberlo.
  const fiado = ventas.reduce((s, v) => {
    const pagado = v.pagos.reduce((a, p) => a + num(p.monto), 0);
    return s + Math.max(0, num(v.total) - pagado);
  }, 0);
  if (fiado > 0) avisos.push(`Quedaron ventas fiadas por ${CLP(fiado)} (no están en el efectivo).`);
  if (r.transferencia > 0) avisos.push(`Revisa que te hayan llegado ${CLP(r.transferencia)} en transferencias.`);

  const difTarjeta = maquina == null ? null : maquina - r.debito;
  const contadoTot = r.contado == null ? null : r.contado + r.apartado;

  if (contadoTot == null || (contadoTot === 0 && r.esperado > 0)) {
    causas.push("Se cerró sin contar el efectivo (quedó en 0), así que no se puede cuadrar el efectivo.");
    if (difTarjeta != null && difTarjeta > 0) {
      causas.push(`La máquina marca ${CLP(difTarjeta)} más que las ventas anotadas con tarjeta: hay pagos con tarjeta anotados como efectivo, o ventas con tarjeta que no se pasaron por la app.`);
    }
    return { estado: "sin_conteo", difEfectivo: null, difTarjeta, maquina, difFinal: null, causas, avisos };
  }

  const difEfectivo = contadoTot - r.esperado;
  let resto = difEfectivo;

  // 1) Tarjeta contra máquina. Si la máquina marca más, puede ser un pago con tarjeta
  // anotado como efectivo (entonces falta efectivo por ese mismo monto) o una venta con
  // tarjeta que no se pasó por la app (entonces el efectivo no cambia). Solo se corrige
  // el efectivo cuando la diferencia calza con la de la máquina.
  if (difTarjeta != null && difTarjeta !== 0) {
    const tol = Math.max(500, Math.round(Math.abs(difTarjeta) * 0.03));
    const calza = Math.abs(difEfectivo + difTarjeta) <= tol;
    if (difTarjeta > 0) {
      if (calza && difEfectivo < 0) {
        resto += difTarjeta;
        causas.push(`La máquina marca ${CLP(difTarjeta)} más que las ventas anotadas con tarjeta, y eso es justo lo que falta en efectivo: son pagos con tarjeta anotados como efectivo. Corrigiendo eso, en efectivo ${difTxt(resto)}.`);
      } else {
        causas.push(`La máquina marca ${CLP(difTarjeta)} más que las ventas anotadas con tarjeta: hay ventas con tarjeta que no se pasaron por la app, o que se anotaron con otro medio de pago.`);
      }
    } else if (calza && difEfectivo > 0) {
      resto += difTarjeta;
      causas.push(`La máquina marca ${CLP(-difTarjeta)} menos que lo anotado con tarjeta, y eso es justo lo que sobra en efectivo: son pagos en efectivo anotados como tarjeta. Corrigiendo eso, en efectivo ${difTxt(resto)}.`);
    } else {
      causas.push(`La máquina marca ${CLP(-difTarjeta)} menos que lo anotado con tarjeta: alguna venta se anotó como tarjeta y no pasó por la máquina.`);
    }
  }

  // 2) Caja Vecina: cada caja con su plata. Si una sobra lo que a la otra le falta, se mezcló.
  if (cv) {
    if (cv.efectivoContado != null) {
      const cvDif = cv.efectivoContado - cv.efectivoEsperado;
      if ((resto < 0 && cvDif > 0) || (resto > 0 && cvDif < 0)) {
        const juntas = resto + cvDif;
        causas.push(
          `Caja Vecina tiene ${CLP(Math.abs(cvDif))} ${cvDif > 0 ? "de más" : "de menos"}: la plata se mezcló entre las dos cajas` +
            (cvDif > 0 ? " (por ejemplo, un giro pagado con plata de ventas)" : "") +
            `. Juntando las dos, ${difTxt(juntas)}.`,
        );
        resto = juntas;
      }
    } else if (resto < 0 && cv.giros > 0 && cv.giros <= -resto + DIF_CHICA) {
      const sinGiros = resto + cv.giros;
      causas.push(`Hubo ${CLP(cv.giros)} en giros de Caja Vecina. Si se pagaron con plata de ventas, ${difTxt(sinGiros)}.`);
      resto = sinGiros;
    }
  }

  // 3) Lo que sigue faltando: ¿calza con alguna venta? ¿es solo un vuelto?
  if (resto < 0 && -resto > DIF_CHICA) {
    for (const grupo of ventasQueCalzan(ventas, -resto)) {
      const desc = grupo.map((x) => `${CLP(x.monto)} de las ${horaTxt(x.v.fecha)}`).join(" y ");
      causas.push(
        grupo.length === 1
          ? `La venta de ${desc} calza con lo que falta: pregunta si se pagó de verdad.`
          : `Las ventas de ${desc} juntas calzan con lo que falta: pregunta si se pagaron.`,
      );
    }
  }
  if (resto !== 0 && Math.abs(resto) <= DIF_CHICA) {
    causas.push(`Quedan ${CLP(Math.abs(resto))} de diferencia: es poco, puede ser un vuelto mal dado.`);
  }

  const estado = difEfectivo === 0 ? "cuadra" : difEfectivo > 0 ? "sobra" : "falta";
  return { estado, difEfectivo, difTarjeta, maquina, difFinal: resto, causas, avisos };
}

function tarjetaTxt(d: number) {
  return d === 0 ? "✓ cuadra" : d > 0 ? `la máquina marca ${CLP(d)} más` : `la máquina marca ${CLP(-d)} menos`;
}

/** Bloque del cuadre para el mensaje de WhatsApp del cierre. */
export function mensajeCuadre(c: Cuadre, debitoAnotado: number) {
  const l: string[] = ["🧮 *Cuadre*"];
  if (c.maquina != null) {
    l.push(`💳 Máquina ${CLP(c.maquina)} · anotado con tarjeta ${CLP(debitoAnotado)} (${tarjetaTxt(c.difTarjeta ?? 0)})`);
  } else {
    l.push("💳 No se anotó el total de la máquina de tarjetas.");
  }
  if (c.difEfectivo != null) l.push(`💵 Efectivo: ${c.difEfectivo === 0 ? "✓ cuadra exacto" : difTxt(c.difEfectivo)}`);
  if (c.causas.length) {
    l.push("", "Qué revisar:");
    for (const x of c.causas) l.push(`• ${x}`);
  }
  if (c.avisos.length) {
    l.push("");
    for (const x of c.avisos) l.push(`ℹ️ ${x}`);
  }
  return l.join("\n");
}
