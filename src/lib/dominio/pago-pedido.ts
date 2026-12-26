/** Cómo paga el cliente su pedido. Funciones puras: no hay pago en línea. */
export const MEDIOS_PAGO = { efectivo: "Efectivo", transferencia: "Transferencia", debito: "Débito" } as const;
export type MedioPago = keyof typeof MEDIOS_PAGO;

/** Con reparto no se puede pagar con tarjeta: la máquina está en el local. */
export const mediosPara = (reparto: boolean): MedioPago[] => (reparto ? ["efectivo", "transferencia"] : ["efectivo", "transferencia", "debito"]);

export type Cuenta = { titular: string; rut: string; banco: string; tipo: string; numero: string; correo: string };
/** Sin alguno de estos datos no se manda la cuenta: el cliente no podría transferir. */
export const cuentaCompleta = (c: Cuenta | null): c is Cuenta => Boolean(c && c.titular && c.rut && c.banco && c.tipo && c.numero);

const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");

/** Cuánto y cómo paga, o null si falta la cuenta para poder decirlo completo. */
export function comoPagar(o: { medio: string | null; reparto: boolean; total: number; cuenta: Cuenta | null }): string | null {
  if (o.total <= 0) return null;
  const total = `El total es ${CLP(o.total)}.`;
  if (o.medio === "efectivo") return `${total} Lo pagas en efectivo al ${o.reparto ? "recibirlo" : "retirarlo"}.`;
  if (o.medio === "debito" && !o.reparto) return `${total} Lo pagas con débito al retirarlo.`;
  if (o.medio !== "transferencia" || !cuentaCompleta(o.cuenta)) return null;
  const c = o.cuenta;
  return `${total} Puedes transferir a:\n${[c.titular, `RUT ${c.rut}`, c.banco, `${c.tipo} ${c.numero}`, c.correo].filter(Boolean).join("\n")}\nResponde este mensaje con el comprobante. Te confirmamos cuando llegue.`;
}

export type EstadoPago = { id: "pagado" | "revisar" | "falta" | "entrega"; texto: string };
/** En qué va el pago. El comprobante no lo deja pagado: falta que alguien vea la plata en la cuenta. */
export function estadoDelPago(p: { estado: string; medioPago: string | null; comprobanteEn: Date | null; pagado: boolean }): EstadoPago | null {
  if (p.pagado) return { id: "pagado", texto: "Pagado" };
  // Antes de aceptarlo todavía no se le ha dicho a dónde transferir.
  if (p.medioPago === "transferencia" && p.estado === "solicitud" && !p.comprobanteEn) return { id: "entrega", texto: "Paga con transferencia" };
  if (p.medioPago === "transferencia") return p.comprobanteEn ? { id: "revisar", texto: "Por revisar" } : { id: "falta", texto: "Falta comprobante" };
  if (p.medioPago === "efectivo" || p.medioPago === "debito") return { id: "entrega", texto: `Paga con ${MEDIOS_PAGO[p.medioPago].toLowerCase()}` };
  return null;
}
