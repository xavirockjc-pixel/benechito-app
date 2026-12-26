"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { netoDe, noCalza } from "@/lib/dominio/facturas-calculo";
import { comprimir } from "@/app/caja/comprimir";
import { leerFactura, subirFactura } from "../actions";

const num = (v: string) => Number(v.replace(/\D/g, "")) || 0;
const puntos = (v: string | number) => { const d = String(v).replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 9); return d.replace(/\B(?=(\d{3})+$)/g, "."); };

/** Una foto del teléfono pesa mucho: se achica antes de subirla. El PDF va tal cual. */
async function liviano(f: File): Promise<File> {
  if (!f.type.startsWith("image/")) return f;
  const b = await (await fetch(await comprimir(f, 1800, 0.82))).blob();
  return new File([b], "factura.jpg", { type: "image/jpeg" });
}

/** Se elige el PDF, se revisan los datos que trae y se manda. Avisa si no es la de esta venta. */
export default function Subir({ id, total, rut, destino, faltaCorreo }: { id: string; total: number; rut: string | null; destino: string; faltaCorreo: boolean }) {
  const router = useRouter();
  const [archivo, setArchivo] = useState<File | null>(null), [nombre, setNombre] = useState("");
  const [ruts, setRuts] = useState<string[] | null>(null), [leida, setLeida] = useState(false), [otro, setOtro] = useState("");
  const [f, setF] = useState({ numero: "", fecha: "", neto: "", iva: "", total: "" });
  const [error, setError] = useState(""), [avisos, setAvisos] = useState<string[]>([]), [leyendo, leer] = useTransition(), [subiendo, subir] = useTransition();
  const cambiar = (x: Partial<typeof f>) => { setF({ ...f, ...x }); setAvisos([]); setError(""); };

  const elegir = (elegido: File | undefined) => {
    if (!elegido) return;
    setError(""); setAvisos([]); setArchivo(null); setNombre(elegido.name);
    leer(async () => {
      try {
        const a = await liviano(elegido), fd = new FormData();
        fd.set("archivo", a);
        const r = await leerFactura(fd);
        if (!r.ok) { setError(r.error); return; }
        const l = r.leido;
        setArchivo(a); setLeida(Boolean(l?.total)); setRuts(l?.ruts ?? null); setOtro(l?.otroTipo ?? "");
        setF({ numero: l?.numero ?? "", fecha: l?.fecha ?? "", neto: l?.total ? puntos(l.neto) : "", iva: l?.total ? puntos(l.iva) : "", total: l?.total ? puntos(l.total) : "" });
      } catch { setError("No se pudo abrir ese archivo. Puede ser muy pesado: usa el PDF de la factura."); }
    });
  };
  const listo = Boolean(archivo && f.numero && f.fecha && num(f.total) > 0);
  const vivo = listo ? noCalza({ total: num(f.total), neto: num(f.neto), iva: num(f.iva), ruts }, { total, rut }) : [];
  const mandar = (si: boolean, igual: boolean) => subir(async () => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ id, numero: f.numero, fecha: f.fecha, neto: f.neto, iva: f.iva, total: f.total, mandar: si ? "si" : "no", igual: igual ? "si" : "no" })) fd.set(k, v);
    fd.set("archivo", archivo!);
    try {
      const r = await subirFactura(fd);
      if (r.guardada) router.refresh(); else { setAvisos(r.avisos ?? []); setError(r.texto); }
    } catch { setError("No se pudo subir. Revisa la conexión y prueba de nuevo."); }
  });
  const raro = [...new Set([...(otro ? [`Este archivo parece ser una ${otro}, no una factura.`] : []), ...vivo, ...avisos])];

  return (
    <section aria-label="Subir la factura" className="l-carta space-y-3">
      <h2 className="text-xl">Subir la factura</h2>
      <label className={`${archivo ? "l-g" : "l-b"} cursor-pointer`}>
        {leyendo ? "Leyendo…" : archivo ? nombre : "Elegir el PDF"}
        <input type="file" accept="application/pdf,image/*" disabled={leyendo || subiendo} onChange={(e) => { elegir(e.target.files?.[0]); e.target.value = ""; }} className="sr-only" />
      </label>
      {archivo && !leyendo && (
        <>
          <p className={leida ? "font-bold text-green-700 dark:text-green-300" : "font-bold"}>{leida ? "✓ Datos leídos de la factura. Revísalos." : "No se pudo leer sola. Copia los datos de la factura."}</p>
          <div className="grid grid-cols-2 gap-3">
            <Campo t="Número" v={f.numero} c={(v) => cambiar({ numero: v.replace(/\D/g, "").slice(0, 10) })} />
            <label className="block text-sm text-slate-500">Fecha<input type="date" value={f.fecha} onChange={(e) => cambiar({ fecha: e.target.value })} className="l-in mt-1 !px-2" /></label>
            <Campo t="Neto" v={f.neto} c={(v) => cambiar({ neto: puntos(v) })} />
            <Campo t="IVA" v={f.iva} c={(v) => cambiar({ iva: puntos(v) })} />
          </div>
          <Campo t="Total de la factura" v={f.total} c={(v) => { const n = num(v), neto = netoDe(n); cambiar(leida ? { total: puntos(v) } : { total: puntos(v), neto: puntos(neto), iva: puntos(n - neto) }); }} />
          {listo && !raro.length && <p className="font-bold text-green-700 dark:text-green-300">{ruts?.length ? "✓ El total y el RUT calzan con la venta." : `✓ El total calza. Mira que el RUT sea ${rut ?? "el del cliente"}.`}</p>}
          {raro.length > 0 && <div role="alert" className="space-y-1 rounded-2xl bg-[#ffe2bd] px-4 py-3 font-bold text-[#5a3000]">{raro.map((x) => <p key={x}>{x}</p>)}</div>}
        </>
      )}
      {error && <p role="alert" className="font-bold text-red-700 dark:text-red-300">{error}</p>}
      {archivo && !leyendo && (
        <>
          {faltaCorreo && <p className="text-[#8a4a00] dark:text-[#ffc27a]">Falta conectar el correo: por ahí todavía no sale.</p>}
          <button type="button" disabled={!listo || subiendo || !destino} onClick={() => mandar(true, raro.length > 0)} className="l-b">{subiendo ? "Subiendo…" : raro.length > 0 ? "Está bien así, enviarla igual" : "Enviar al cliente"}</button>
          <p className="text-center text-slate-500">{destino ? `Va a ${destino}` : "Falta a dónde mandarla. Complétalo arriba."}</p>
          <button type="button" disabled={!listo || subiendo} onClick={() => mandar(false, raro.length > 0)} className="block w-full py-1 text-center font-bold text-slate-500 underline disabled:opacity-50">Solo guardarla</button>
        </>
      )}
    </section>
  );
}

function Campo({ t, v, c }: { t: string; v: string; c: (v: string) => void }) {
  return <label className="block text-sm text-slate-500">{t}<input value={v} onChange={(e) => c(e.target.value)} inputMode="numeric" autoComplete="off" className="l-in mt-1" /></label>;
}
