// Dominio de Checklists/BPM y Capacitaciones (extensión 17).

export const CATEGORIAS_FORM = ["higiene", "seguridad", "limpieza", "temperatura", "logistica", "revision", "bpm", "personal"] as const;
export const categoriaFormLabel: Record<string, string> = {
  higiene: "Higiene",
  seguridad: "Seguridad",
  limpieza: "Limpieza",
  temperatura: "Temperaturas",
  logistica: "Logística",
  revision: "Revisión",
  bpm: "BPM",
  personal: "Personal",
};
export const categoriaFormIcon: Record<string, string> = {
  higiene: "🧼", seguridad: "🦺", limpieza: "🧽", temperatura: "🌡️",
  logistica: "📦", revision: "🔧", bpm: "✅", personal: "👤",
};

export const ROLES_FORM = ["todos", "produccion", "bodega", "caja", "vendedor"] as const;
export const rolFormLabel: Record<string, string> = {
  todos: "Todas las apps",
  produccion: "Producción",
  bodega: "Bodega",
  caja: "Local / Caja",
  vendedor: "Vendedor",
};

export const FRECUENCIAS = ["diaria", "semanal", "por_evento", "una_vez"] as const;
export const frecuenciaLabel: Record<string, string> = {
  diaria: "Diaria", semanal: "Semanal", por_evento: "Por evento", una_vez: "Una vez",
};

export const TIPOS_CAMPO = ["si_no", "texto", "numero", "opcion"] as const;
export const tipoCampoLabel: Record<string, string> = {
  si_no: "Sí / No", texto: "Texto", numero: "Número", opcion: "Opciones",
};

export type CampoForm = {
  id: string;
  label: string;
  tipo: string;
  requerido?: boolean;
  opciones?: string[];
  /** Número: valor mínimo normal (bajo esto, aviso). */
  min?: number;
  /** Número: valor máximo normal (sobre esto, aviso). */
  max?: number;
  /** Sí/No: la respuesta que está bien ("si" o "no"). Si se responde lo otro, aviso. */
  esperado?: "si" | "no";
  /** Qué hacer si la respuesta sale fuera de lo normal (se muestra a quien responde y en el panel). */
  siFalla?: string;
  /** Máquina del control de temperatura (la agrega el bodeguero desde su app). */
  maquina?: boolean;
  /** Sector o lugar donde está la máquina (ej. "Villa Mora", "Jovilo", "Local"). */
  sector?: string;
};

/** Temperaturas de la primera versión de la revisión (ya son máquinas, se pueden renombrar). */
const MAQUINAS_INICIALES = ["t_camara1", "t_camara2", "t_camioneta"];

/** ¿Este campo es una máquina del control de temperatura? */
export function esMaquina(c: CampoForm): boolean {
  return !!c.maquina || MAQUINAS_INICIALES.includes(c.id);
}

/** Tipos de máquina que el bodeguero puede agregar, con lo normal y qué hacer si falla. */
export const TIPOS_MAQUINA = {
  congelador: {
    label: "Cámara o congelador (bajo cero)",
    campo: { tipo: "numero", min: -35, max: -18, siFalla: "Revisa que la puerta cierre bien y no la abras de más. Si en una hora sigue sobre -18, avisa a Javier y pasa el helado a otra cámara." },
  },
  refrigerador: {
    label: "Refrigerador (entre 0 y 5 °C)",
    campo: { tipo: "numero", min: 0, max: 5, siFalla: "Revisa que la puerta cierre bien. Si sigue fuera de 0 a 5 °C en una hora, avisa a Javier." },
  },
  sin_temperatura: {
    label: "Sin temperatura (solo ver que funcione)",
    campo: { tipo: "si_no", esperado: "si" as const, siFalla: "No la uses hasta que la revisen. Escribe en Notas qué le pasa y avisa al encargado." },
  },
} as const;
export type TipoMaquina = keyof typeof TIPOS_MAQUINA;

/** Nombre corto de la máquina a partir de su pregunta ("Temperatura Cámara 1 (°C)" → "Cámara 1"). */
export function nombreMaquina(c: CampoForm): string {
  return c.label
    .replace(/^¿(.*) funciona bien\?$/, "$1")
    .replace(/^Temperatura\s+/i, "")
    .replace(/\s*\(°C\).*$/, "")
    .trim();
}

/** Pregunta que se muestra para una máquina según su tipo. */
export function etiquetaMaquina(nombre: string, tipo: TipoMaquina): string {
  return tipo === "sin_temperatura" ? `¿${nombre} funciona bien?` : `Temperatura ${nombre} (°C)`;
}

/** Tipo de una máquina según su campo (para mostrarlo y editarlo). */
export function tipoDeMaquina(c: CampoForm): TipoMaquina {
  if (c.tipo === "si_no") return "sin_temperatura";
  if (typeof c.max === "number" && c.max >= 0) return "refrigerador";
  return "congelador";
}

/** Plantillas fijas creadas por migración (se pueden editar desde el panel). */
export const CHECKIN_ENTRADA_ID = "checkin_entrada";
export const REVISION_BODEGA_ID = "revision_bodega_manana";

export type AvisoChecklist = { campoId: string; label: string; valor: string; queHacer: string };

/**
 * Revisa las respuestas contra lo normal de cada campo (rango de números o respuesta
 * esperada en Sí/No) y devuelve los avisos. Sin avisos = todo en orden.
 */
export function avisosDe(campos: CampoForm[], respuestas: Record<string, string>): AvisoChecklist[] {
  const avisos: AvisoChecklist[] = [];
  for (const c of campos) {
    const v = (respuestas[c.id] ?? "").trim();
    let fuera = false;
    if (c.tipo === "si_no" && c.esperado && (v === "si" || v === "no")) fuera = v !== c.esperado;
    if (c.tipo === "numero" && v !== "") {
      const n = Number(v.replace(",", "."));
      if (Number.isFinite(n)) {
        if (typeof c.min === "number" && n < c.min) fuera = true;
        if (typeof c.max === "number" && n > c.max) fuera = true;
      }
    }
    if (fuera) avisos.push({ campoId: c.id, label: c.label, valor: v === "si" ? "Sí" : v === "no" ? "No" : v, queHacer: c.siFalla ?? "Avisar al encargado." });
  }
  return avisos;
}

/** Texto corto del rango normal de un número ("-18 °C o más frío", "entre 0 y 5"). */
export function rangoTexto(c: CampoForm): string | null {
  const hasMin = typeof c.min === "number", hasMax = typeof c.max === "number";
  // Cámaras y congeladores: lo que importa es no pasar del máximo bajo cero.
  if (hasMax && (c.max as number) < 0) return `${c.max} °C o más frío`;
  if (hasMin && hasMax) return `entre ${c.min} y ${c.max} °C`;
  if (hasMax) return `${c.max} °C o menos`;
  if (hasMin) return `${c.min} °C o más`;
  return null;
}

/** Parsea el JSON de campos de una plantilla de forma segura. */
export function parseCampos(json: string | null | undefined): CampoForm[] {
  try {
    const a = JSON.parse(json ?? "[]");
    return Array.isArray(a) ? (a as CampoForm[]) : [];
  } catch {
    return [];
  }
}

/** Parsea las respuestas guardadas {campoId: valor}. */
export function parseRespuestas(json: string | null | undefined): Record<string, string> {
  try {
    const o = JSON.parse(json ?? "{}");
    return o && typeof o === "object" ? o : {};
  } catch {
    return {};
  }
}

export const CATEGORIAS_CAP = ["manipulacion", "higiene", "calidad", "residuos", "seguridad", "maquinas", "fabricacion", "receta", "otro"] as const;
export const categoriaCapLabel: Record<string, string> = {
  manipulacion: "Manipulación de alimentos", higiene: "Higiene y seguridad", calidad: "Control de calidad",
  residuos: "Manejo de residuos", seguridad: "Seguridad laboral", maquinas: "Uso de máquinas",
  fabricacion: "Fabricación", receta: "Receta", otro: "Otro",
};
export const categoriaCapIcon: Record<string, string> = {
  manipulacion: "🧑‍🍳", higiene: "🧼", calidad: "✅", residuos: "♻️", seguridad: "🦺",
  maquinas: "⚙️", fabricacion: "🏭", receta: "📋", otro: "📎",
};

/** Convierte un enlace de YouTube/Drive en URL embebible (o null si no reconoce). */
export function urlEmbed(url: string | null | undefined): string | null {
  if (!url) return null;
  const u = url.trim();
  const yt = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{6,})/);
  if (yt) return `https://www.youtube.com/embed/${yt[1]}`;
  const drive = u.match(/drive\.google\.com\/file\/d\/([\w-]+)/);
  if (drive) return `https://drive.google.com/file/d/${drive[1]}/preview`;
  return null;
}
