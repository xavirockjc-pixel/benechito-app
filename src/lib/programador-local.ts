import { avisarDemoras } from "@/lib/dominio/aviso-dueno";
import { recordarManana } from "@/lib/dominio/agendar-pedido";
import { cerrarVecinaPendiente } from "@/lib/dominio/caja-vecina-hoy";

// Cada minuto: avisa al dueño si nadie ha tomado un pedido de la página, le recuerda al cliente que
// mañana es su día, y cierra la Caja
// Vecina que quedó abierta de un día anterior.
let iniciado = false, trabajando = false;

async function revisar() {
  if (trabajando) return;
  trabajando = true;
  await avisarDemoras().then(
    (n) => { if (n > 0) console.log(`→ Aviso al dueño: ${n} pedido(s) sin tomar`); },
    (e) => console.error("⚠ Aviso de pedidos sin tomar falló:", e),
  );
  await recordarManana().then(
    (n) => { if (n > 0) console.log(`→ Recordatorio de mañana: ${n} cliente(s)`); },
    (e) => console.error("⚠ Recordatorio de mañana falló:", e),
  );
  await cerrarVecinaPendiente().then(
    (si) => { if (si) console.log("→ Caja Vecina de un día anterior cerrada sola, sin contar"); },
    (e) => console.error("⚠ Cierre de Caja Vecina falló:", e),
  );
  trabajando = false;
}

export function iniciarProgramadorLocal() {
  if (iniciado) return;
  iniciado = true;
  setInterval(() => { void revisar(); }, 60 * 1000);
}
