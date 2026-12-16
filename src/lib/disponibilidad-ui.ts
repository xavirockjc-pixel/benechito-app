// Etiquetas de disponibilidad (sin base de datos: se puede usar en componentes de cliente).
export type Disponibilidad = "hay" | "pocas" | "encargo" | null;

export const ETIQUETA_DISP: Record<Exclude<Disponibilidad, null>, { txt: string; clase: string }> = {
  hay: { txt: "✅ Disponible", clase: "bg-green-100 text-green-700" },
  pocas: { txt: "⚠️ Quedan pocas", clase: "bg-amber-100 text-amber-700" },
  encargo: { txt: "📅 Por encargo", clase: "bg-slate-100 text-slate-600" },
};
