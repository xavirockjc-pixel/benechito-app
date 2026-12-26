import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL } from "@/lib/dominio/permisos";
import { cuentaCompleta } from "@/lib/dominio/pago-pedido";
import Pestanas from "../Pestanas";
import Formulario from "./Formulario";

export const dynamic = "force-dynamic";

/** La cuenta a la que transfieren los clientes de la página. Solo la ve y la cambia el dueño. */
export default async function CuentaPagina() {
  if (!ROLES_FULL.includes((await usuarioActual())?.rol ?? "")) redirect("/admin");
  const c = await prisma.cuentaTransferencia.findUnique({ where: { id: "unico" } });
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Pestanas activa="cuenta" />
      <h1 className="text-xl font-extrabold text-slate-900">Cuenta para transferencias</h1>
      {!cuentaCompleta(c) && <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900 ring-1 ring-amber-200">Sin estos datos, al cliente que paga con transferencia no se le dice cómo pagar.</p>}
      <Formulario inicial={{ titular: c?.titular ?? "", rut: c?.rut ?? "", banco: c?.banco ?? "", tipo: c?.tipo ?? "", numero: c?.numero ?? "", correo: c?.correo ?? "" }} />
      {c?.cambiadaPor && <p className="text-sm text-slate-500">Último cambio: {c.cambiadaPor}, {c.updatedAt.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" })}.</p>}
    </div>
  );
}
