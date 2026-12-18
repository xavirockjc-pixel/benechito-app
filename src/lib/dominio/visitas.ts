// Fechas que un cliente puede elegir para su visita, según el día de su ruta.
import { DIAS_RUTA } from "./sectores";

const ZONA = "America/Santiago";
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

// Feriados fijos en que no sale la ruta (mes-día).
const FERIADOS = new Set(["01-01", "05-01", "09-18", "09-19", "12-08", "12-25"]);

export type OpcionVisita = { valor: string; label: string; fecha: Date; fijo: boolean };

/** Próximas fechas de visita (desde mañana): días de ruta fijos, o lunes a sábado si la zona no tiene. */
export function fechasVisita(rutaClave: string, cuantas = 4): OpcionVisita[] {
  const fijos = DIAS_RUTA[rutaClave];
  const hoy = new Date(new Date().toLocaleString("en-US", { timeZone: ZONA }));
  const out: OpcionVisita[] = [];
  for (let i = 1; i <= 21 && out.length < (fijos ? cuantas : 6); i++) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + i);
    const dia = d.getDay();
    if (fijos ? !fijos.includes(dia) : dia === 0) continue;
    if (FERIADOS.has(`${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`)) continue;
    const valor = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    // Mediodía en Chile (UTC-3 en verano) para que el día no se corra.
    const fecha = new Date(`${valor}T15:00:00Z`);
    out.push({ valor, label: `${DIAS[dia]} ${d.getDate()} de ${d.toLocaleDateString("es-CL", { month: "long" })}`, fecha, fijo: !!fijos });
  }
  return out;
}

/** Texto de los días de ruta de una zona ("lunes y jueves"), o null si no tiene días fijos. */
export function diasDeRuta(rutaClave: string): string | null {
  const fijos = DIAS_RUTA[rutaClave];
  if (!fijos) return null;
  return fijos.map((d) => DIAS[d]).join(" y ");
}
