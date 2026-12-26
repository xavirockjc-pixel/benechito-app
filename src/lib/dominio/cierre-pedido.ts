/** Motivos para cancelar un pedido y el mensaje que recibe el cliente. Funciones puras. */
export const MOTIVOS = [
  { id: "stock", texto: "No queda stock", dice: "no nos queda stock de lo que pediste" },
  { id: "tiempo", texto: "No alcanzamos a prepararlo", dice: "no alcanzamos a prepararlo a tiempo" },
  { id: "novino", texto: "El cliente no vino", dice: "" },
  { id: "pidio", texto: "El cliente lo canceló", dice: "" },
  { id: "otro", texto: "Otro motivo", dice: "" },
] as const;
export type MotivoId = (typeof MOTIVOS)[number]["id"];
export const motivoPorId = (id: string) => MOTIVOS.find((m) => m.id === id) ?? null;

const limpio = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 160);
const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");

/** Lo que queda anotado en el pedido, o null si falta escribir el motivo. */
export function motivoEscrito(id: string, otro: string): string | null {
  const m = motivoPorId(id);
  if (!m) return null;
  const t = limpio(otro);
  return m.id === "otro" ? (t ? t[0].toUpperCase() + t.slice(1) : null) : m.texto;
}

/** El texto exacto que se manda. `pagado` = lo que ya pagó y hay que devolver. */
export function mensajeCancelado(o: { nombre: string; motivo: string; otro: string; pagado: number }): string {
  const hola = `Hola${o.nombre ? ` ${o.nombre}` : ""}, te escribimos de Benechito.`;
  const cuerpo =
    o.motivo === "novino" ? "Cerramos tu pedido porque no alcanzaste a retirarlo."
    : o.motivo === "pidio" ? "Cancelamos tu pedido, como nos pediste."
    : `Tuvimos que cancelar tu pedido: ${o.motivo === "otro" ? limpio(o.otro).replace(/[.\s]+$/, "") || "…" : motivoPorId(o.motivo)?.dice ?? "…"}. Disculpa la molestia.`;
  return `${hola} ${cuerpo}${o.pagado > 0 ? ` Te contactaremos para devolverte los ${CLP(o.pagado)} que pagaste.` : ""} Si todavía lo quieres, responde este mensaje y lo vemos.`;
}

/** Qué se le pregunta cuando el pedido no puede salir como lo pidió. */
export const PREGUNTAS = [
  { id: "zona", texto: "Está fuera de la zona de reparto" },
  { id: "producto", texto: "Falta un producto" },
] as const;

export function esperaEscrita(id: string, producto: string): string | null {
  if (id === "zona") return "Fuera de la zona de reparto";
  return id === "producto" && limpio(producto) ? `Falta ${limpio(producto)}` : null;
}

export function mensajePregunta(o: { nombre: string; motivo: string; producto: string; local: string }): string {
  const hola = `Hola${o.nombre ? ` ${o.nombre}` : ""}, te escribimos de Benechito.`;
  return o.motivo === "zona"
    ? `${hola} Tu dirección está fuera de nuestra zona de reparto. Puedes retirar tu pedido en ${o.local}, o dejarlo agendado y te avisamos qué día andaremos por tu sector. ¿Qué prefieres?`
    : `${hola} Por ahora no nos queda ${limpio(o.producto) || "…"}. Puedes dejar tu pedido agendado para cuando llegue, retirar lo que sí hay, o cambiarlo por otro. ¿Qué prefieres?`;
}

/** Cómo se saluda al cliente: a una persona por su nombre, a un negocio por el nombre completo. */
export function primerNombre(n: { nombreContacto?: string | null; nombreNegocio?: string | null; tipoCliente?: string | null } | null | undefined): string {
  const persona = (n?.nombreContacto ?? "").trim(), negocio = (n?.nombreNegocio ?? "").trim();
  if (negocio && (!persona || persona === negocio) && n?.tipoCliente && n.tipoCliente !== "consumidor") return negocio;
  return (persona || negocio).split(/\s+/)[0] ?? "";
}
