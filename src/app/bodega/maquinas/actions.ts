"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  parseCampos, esMaquina, etiquetaMaquina, TIPOS_MAQUINA, REVISION_BODEGA_ID,
  type CampoForm, type TipoMaquina,
} from "@/lib/dominio/checklists";

const VOLVER = "/bodega/maquinas";

function tipoValido(v: unknown): TipoMaquina {
  return v === "refrigerador" || v === "sin_temperatura" ? v : "congelador";
}

/** Arma el campo de la revisión para una máquina (nombre, sector y tipo). */
function campoMaquina(id: string, nombre: string, sector: string, tipo: TipoMaquina): CampoForm {
  const base = TIPOS_MAQUINA[tipo].campo;
  return {
    id,
    label: etiquetaMaquina(nombre, tipo),
    requerido: true,
    maquina: true,
    ...(sector ? { sector } : {}),
    ...base,
  } as CampoForm;
}

/** Lee la revisión de la mañana, aplica el cambio a sus campos y la guarda. */
async function cambiarCampos(cambio: (campos: CampoForm[]) => CampoForm[]) {
  const form = await prisma.formulario.findUnique({ where: { id: REVISION_BODEGA_ID }, select: { campos: true } });
  if (!form) return;
  const campos = cambio(parseCampos(form.campos));
  await prisma.formulario.update({ where: { id: REVISION_BODEGA_ID }, data: { campos: JSON.stringify(campos) } });
  revalidatePath(VOLVER);
  revalidatePath("/bodega/revision");
}

/** Agrega una máquina (queda junto a las otras del control de temperatura). */
export async function agregarMaquina(formData: FormData) {
  const nombre = String(formData.get("nombre") ?? "").trim().slice(0, 60);
  const sector = String(formData.get("sector") ?? "").trim().slice(0, 40);
  const tipo = tipoValido(formData.get("tipo"));
  if (!nombre) return;
  const id = `m_${Date.now().toString(36)}`;
  await cambiarCampos((campos) => {
    const nueva = campoMaquina(id, nombre, sector, tipo);
    // Va después de la última máquina, para que el control de temperatura quede junto.
    let ultima = -1;
    campos.forEach((c, i) => { if (esMaquina(c)) ultima = i; });
    const copia = [...campos];
    copia.splice(ultima + 1, 0, nueva);
    return copia;
  });
  redirect(`${VOLVER}?ok=agregada`);
}

/** Cambia nombre, sector o tipo de una máquina. */
export async function guardarMaquina(formData: FormData) {
  const id = String(formData.get("id") ?? "").trim();
  const nombre = String(formData.get("nombre") ?? "").trim().slice(0, 60);
  const sector = String(formData.get("sector") ?? "").trim().slice(0, 40);
  const tipo = tipoValido(formData.get("tipo"));
  if (!id || !nombre) return;
  await cambiarCampos((campos) =>
    campos.map((c) => (c.id === id && esMaquina(c) ? { ...campoMaquina(id, nombre, sector, tipo), requerido: c.requerido ?? true } : c)),
  );
  redirect(`${VOLVER}?ok=guardada`);
}

/** Quita una máquina de la revisión (las revisiones ya guardadas no se borran). */
export async function quitarMaquina(formData: FormData) {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return;
  await cambiarCampos((campos) => campos.filter((c) => !(c.id === id && esMaquina(c))));
  redirect(`${VOLVER}?ok=quitada`);
}
