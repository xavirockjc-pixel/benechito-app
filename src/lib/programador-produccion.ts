import { horaAvisoDiario, avisoDiarioYaEnviado, enviarAvisoDiario } from "@/lib/dominio/registro-diario";

// Programador del aviso diario de producción, dentro de la misma app (sin n8n).
// Cada minuto mira la hora (el servidor corre con TZ=America/Santiago). De lunes a
// sábado, desde PRODUCCION_AVISO_HORA y hasta 2 horas después, si el aviso de hoy no
// ha salido, lo manda una vez. Queda anotado en Auditoría: no se repite al reiniciar.

let iniciado = false;
let trabajando = false;

const aMinutos = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

async function revisar() {
  if (trabajando) return;
  const hora = horaAvisoDiario();
  if (!hora) return;
  const ahora = new Date();
  if (ahora.getDay() === 0) return; // domingo no hay aviso
  const min = ahora.getHours() * 60 + ahora.getMinutes();
  const desde = aMinutos(hora);
  if (min < desde || min > desde + 120) return;
  trabajando = true;
  try {
    if (await avisoDiarioYaEnviado(ahora)) return;
    const r = await enviarAvisoDiario();
    console.log("→ Aviso diario de producción:", JSON.stringify(r));
  } catch (e) {
    console.error("⚠ Aviso diario de producción falló:", e);
  } finally {
    trabajando = false;
  }
}

export function iniciarProgramadorProduccion() {
  if (iniciado) return;
  iniciado = true;
  setInterval(() => { void revisar(); }, 60 * 1000);
}
