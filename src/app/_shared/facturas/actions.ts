"use server";

import { usuarioActual } from "@/lib/auth";
import { ROLES_CAJA, ROLES_FULL, ROLES_TERRENO } from "@/lib/dominio/permisos";
import { buscarClienteFactura, type ClienteFactura } from "@/lib/dominio/facturas";

/** Los datos de factura de un cliente, solo para quien vende. */
export async function buscarParaFactura(o: { rut?: string; id?: string }): Promise<ClienteFactura | null> {
  const u = await usuarioActual();
  if (!u || ![...ROLES_CAJA, ...ROLES_FULL, ...ROLES_TERRENO].includes(u.rol)) return null;
  return buscarClienteFactura({ rut: typeof o?.rut === "string" ? o.rut : undefined, id: typeof o?.id === "string" ? o.id : undefined });
}
