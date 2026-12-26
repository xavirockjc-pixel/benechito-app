// Se ejecuta una vez cuando arranca el servidor de Next.
export async function register() {
  // Solo en el servidor Node (no en edge) y no durante el build.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { iniciarProgramadorProduccion } = await import("@/lib/programador-produccion");
  iniciarProgramadorProduccion();
  const { iniciarProgramadorLocal } = await import("@/lib/programador-local");
  iniciarProgramadorLocal();
}
