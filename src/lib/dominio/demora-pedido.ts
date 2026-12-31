/**
 * Desde cuándo se cuenta la demora de un pedido. Funciones puras.
 * Los minutos corren con el local abierto: un pedido que entra de noche se empieza a
 * contar al abrir, y uno encargado para otro día, al abrir ese día.
 */
export const MINUTOS_DEMORA = 5;

/** Horario de atención, en minutos del día (0 = domingo). Es el mismo que se publica en config.ts. */
export const HORARIO: Record<number, [number, number]> = {
  1: [660, 1110], 2: [660, 1110], 3: [660, 1110], 4: [660, 1110], 5: [660, 1110], // 11:00 a 18:30
  6: [660, 1080], // 11:00 a 18:00
};
const minutoDelDia = (d: Date) => d.getHours() * 60 + d.getMinutes();
const conHora = (d: Date, min: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, min);

/** El mismo momento si el local está abierto; si no, la próxima apertura. */
export function proximaApertura(d: Date): Date {
  for (let i = 0; i < 8; i++) {
    const dia = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i), h = HORARIO[dia.getDay()];
    if (!h) continue;
    if (i > 0) return conHora(dia, h[0]);
    if (minutoDelDia(d) < h[0]) return conHora(dia, h[0]);
    if (minutoDelDia(d) < h[1]) return d;
  }
  return d;
}

export function empiezaAContar(p: { createdAt: Date; fechaAgenda: Date | null }): Date {
  const entro = proximaApertura(p.createdAt);
  if (!p.fechaAgenda) return entro;
  const dia = proximaApertura(new Date(p.fechaAgenda.getFullYear(), p.fechaAgenda.getMonth(), p.fechaAgenda.getDate()));
  return dia > entro ? dia : entro;
}
export const vaAtrasado = (p: { createdAt: Date; fechaAgenda: Date | null }, ahora: Date) =>
  ahora.getTime() - empiezaAContar(p).getTime() >= MINUTOS_DEMORA * 60_000;
