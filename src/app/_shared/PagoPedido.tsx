import BotonEnviar from "./BotonEnviar";
import { estadoDelPago } from "@/lib/dominio/pago-pedido";
import { moverPago } from "./mover-pago";

type P = { id: string; medioPago: string | null; comprobanteEn: Date | null; comprobantePor: string | null; pagado: boolean; pagadoEn: Date | null; pagadoPor: string | null; datosPagoEn: Date | null; estado: string; agendado: boolean; fechaAgenda: Date | null; venta?: unknown };
const cuando = (d: Date | null) => d ? `, ${d.toLocaleDateString("es-CL", { weekday: "short", day: "numeric" })} ${d.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false })}` : "";

/** En qué va el pago de un pedido con transferencia. El comprobante no lo deja pagado: alguien lo confirma. */
export default function PagoPedido({ p, volver, hayCuenta, conTelefono }: { p: P; volver: string; hayCuenta: boolean; conTelefono: boolean }) {
  const e = estadoDelPago(p);
  if (!e) return null;
  const boton = (accion: string, texto: string, clase: string) => (
    <form action={moverPago} className="flex-1">
      <input type="hidden" name="pedidoId" value={p.id} /><input type="hidden" name="volver" value={volver} /><input type="hidden" name="accion" value={accion} />
      <BotonEnviar enviando="…" className={clase}>{texto}</BotonEnviar>
    </form>
  );
  const lleno = "min-h-12 w-full rounded-2xl bg-[#1f7a43] px-3 font-extrabold text-white", claro = "min-h-12 w-full rounded-2xl bg-slate-100 px-3 font-extrabold text-slate-800", enlace = "min-h-11 py-2 text-left font-bold text-[#0f5f9c] underline";
  return (
    <div className="mt-2">
      {e.id === "pagado" ? p.pagadoPor && (
        <div className="flex items-center justify-between gap-3 text-sm text-slate-500"><span>Transferencia confirmada por {p.pagadoPor}{cuando(p.pagadoEn)}</span>{!p.venta && <span className="shrink-0">{boton("deshacer", "Deshacer", enlace)}</span>}</div>
      ) : e.id === "entrega" ? <p className="font-bold">{e.texto}</p> : (
        <>
          <p className="font-bold">Transferencia. <span className="text-[#8a4a00]">{e.texto}</span></p>
          {e.id === "revisar" ? (
            <>
              <p className="text-sm text-slate-500">Mira si la plata está en la cuenta. Comprobante anotado por {p.comprobantePor}{cuando(p.comprobanteEn)}.</p>
              <div className="mt-2 flex gap-2">{boton("confirmar", "Llegó la plata", lleno)}{boton("sin", "No sirve", claro)}</div>
            </>
          ) : (
            <>
              {!p.datosPagoEn && !(p.agendado && !p.fechaAgenda) && <p className="text-sm font-bold text-[#8a4a00]">{hayCuenta ? "No se le mandó cómo pagar." : "No se le mandó cómo pagar: falta que el dueño escriba la cuenta, en Pedidos online, Cuenta."}</p>}
              <div className="mt-2">{boton("comprobante", "Mandó el comprobante", claro)}</div>
              {hayCuenta && conTelefono && boton("mandar", p.datosPagoEn ? "Mandarle la cuenta de nuevo" : "Mandarle la cuenta", enlace)}
            </>
          )}
        </>
      )}
    </div>
  );
}
