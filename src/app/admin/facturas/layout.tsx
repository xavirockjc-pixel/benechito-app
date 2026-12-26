import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL } from "@/lib/dominio/permisos";
import "../../caja/local.css";

/** Facturas es solo del dueño: tiene el RUT, el correo y las compras de los clientes. */
export default async function FacturasLayout({ children }: { children: React.ReactNode }) {
  if (!ROLES_FULL.includes((await usuarioActual())?.rol ?? "")) redirect("/admin");
  return <div className="local-app l-hoja mx-auto max-w-2xl !rounded-[26px] p-4 sm:p-6" style={{ background: "var(--l-hoja)" }}>{children}</div>;
}
