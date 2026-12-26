"use client";

import { useEffect, useRef, useState } from "react";
import { rutValido } from "@/lib/dominio/rut";
import type { ClienteFactura } from "@/lib/dominio/facturas";
import { buscarParaFactura } from "./actions";

type Campo = "razonSocial" | "giro" | "direccion" | "comuna";
const CAMPOS: [Campo, string, string][] = [["razonSocial", "facRazonSocial", "Razón social"], ["giro", "facGiro", "Giro"], ["direccion", "facDireccion", "Dirección"], ["comuna", "facComuna", "Comuna"]];
const VACIO = { razonSocial: "", giro: "", direccion: "", comuna: "" };
const ESTILO = {
  local: { in: "l-in", caja: "l-carta space-y-3", link: "py-1 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]", op: "l-op flex w-full items-center justify-between gap-2 text-left" },
  ruta: { in: "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 outline-none focus:border-[#1479c4]", caja: "space-y-3 rounded-lg border border-sky-200 bg-sky-50 p-3", link: "py-1 text-sm font-bold text-[#0f5f9c] underline", op: "flex w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-left" },
};
const celular = (v: string) => { const d = v.replace(/\D/g, "").replace(/^56(?=9\d{8}$)/, ""); return /^9?\d{8}$/.test(d); };
const bonito = (v: string) => v.replace(/^56(9)(\d{4})(\d{4})$/, "$1 $2 $3");

/**
 * El bloque Factura de la venta: RUT y a dónde mandarla. Si el RUT ya compró, lo demás sale solo.
 * Se exige lo mínimo (RUT, y WhatsApp o correo); el resto se puede completar después en Facturas.
 */
export default function DatosFactura({ estilo = "local", clientes = [], clienteId = "", fijo = false }: {
  estilo?: keyof typeof ESTILO; clientes?: { id: string; nombreNegocio: string; rut: string | null }[];
  /** El cliente ya elegido en la venta. */ clienteId?: string;
  /** La venta es de ese cliente: cambiar el RUT corrige su ficha, no busca otro. */ fijo?: boolean;
}) {
  const e = ESTILO[estilo];
  const [rut, setRut] = useState(""), [salio, setSalio] = useState(false);
  const [correo, setCorreo] = useState(""), [telefono, setTelefono] = useState("");
  const [d, setD] = useState(VACIO), [c, setC] = useState<ClienteFactura | null>(null);
  const [buscado, setBuscado] = useState(""), [abierto, setAbierto] = useState(false);
  const rutRef = useRef<HTMLInputElement>(null), telRef = useRef<HTMLInputElement>(null), turno = useRef(0);
  const bueno = rutValido(rut);

  const poner = (x: ClienteFactura) => {
    setC(x); setD({ razonSocial: x.razonSocial, giro: x.giro, direccion: x.direccion, comuna: x.comuna });
    setCorreo(x.correo); setTelefono(bonito(x.telefono)); setAbierto(false);
  };
  const buscar = async (o: { rut?: string; id?: string }) => {
    const t = ++turno.current;
    const x = await buscarParaFactura(o).catch(() => null);
    if (t !== turno.current) return;
    if (x) { poner(x); if (o.id) setRut(x.rut); }
    setBuscado(o.rut ?? x?.rut ?? "");
    if (!x || (o.id && !x.rut)) setAbierto(!fijo || !x?.razonSocial);
  };
  useEffect(() => { if (clienteId) void Promise.resolve().then(() => buscar({ id: clienteId })); /* solo al elegir otro */ }, [clienteId]); // eslint-disable-line react-hooks/exhaustive-deps

  const escribir = (v: string) => {
    setRut(v);
    const r = rutValido(v);
    if (fijo || (c && !c.rut)) return; // elegido por su nombre y sin RUT: este es el suyo
    if (c && r !== c.rut) { setC(null); setD(VACIO); setCorreo(""); setTelefono(""); }
    if (r && r !== c?.rut) void buscar({ rut: r }); else if (!r) { turno.current++; setBuscado(""); setAbierto(false); }
  };
  // El navegador no deja seguir si falta algo, y dice qué.
  useEffect(() => { rutRef.current?.setCustomValidity(bueno ? "" : rut.trim() ? "Revisa el RUT: no calza." : "Falta el RUT."); }, [bueno, rut]);
  useEffect(() => { telRef.current?.setCustomValidity(telefono.trim() && !celular(telefono) ? "Escribe el celular completo: 9 1234 5678." : !telefono.trim() && !correo.trim() ? "Pon un WhatsApp o un correo para mandarle la factura." : ""); }, [telefono, correo]);

  const t = rut.trim().toLowerCase(), porNombre = !fijo && /[a-jl-zñáéíóú]/i.test(t) && t.length >= 2;
  const sugeridos = porNombre ? clientes.filter((x) => x.nombreNegocio.toLowerCase().includes(t)).slice(0, 5) : [];
  const faltan = CAMPOS.filter(([k]) => !d[k].trim()).map(([, , n]) => n.toLowerCase());
  const nuevo = Boolean(bueno && buscado === bueno && !c);

  return (
    <div role="group" aria-label="Datos de la factura" className={e.caja}>
      <input type="hidden" name="facCliente" value={c?.id ?? (fijo ? clienteId : "")} />
      <div>
        <label className="block font-bold">{clientes.length > 0 && !fijo ? "RUT o nombre del cliente" : "RUT del cliente"}
          <input ref={rutRef} name="facRut" value={rut} onChange={(x) => { setSalio(false); escribir(x.target.value); }} onBlur={() => { setSalio(true); if (bueno) setRut(bueno); }}
            autoComplete="off" autoCapitalize="characters" maxLength={40} placeholder="12.345.678-5" className={`${e.in} mt-1`} />
        </label>
        {salio && rut.trim() && !bueno && !porNombre && <p role="alert" className="mt-1 font-bold text-red-700 dark:text-red-300">Revisa el RUT: no calza.</p>}
        {sugeridos.length > 0 && <div className="mt-2 space-y-2">{sugeridos.map((x) => (
          <button key={x.id} type="button" onClick={() => void buscar({ id: x.id })} className={e.op}><span className="truncate font-bold">{x.nombreNegocio}</span><span className="shrink-0 text-sm font-normal text-slate-500">{x.rut ?? "sin RUT"}</span></button>
        ))}</div>}
        {c && (bueno || !c.rut) && <p role="status" className="mt-1 font-bold text-green-700 dark:text-green-300">✓ {c.nombre}</p>}
        {nuevo && <p role="status" className="mt-1 font-bold text-[#8a4a00] dark:text-[#ffc27a]">Cliente nuevo</p>}
      </div>

      <div className="space-y-2">
        <p className="font-bold">¿A dónde se la mandamos?</p>
        <input ref={telRef} name="facTelefono" type="tel" inputMode="tel" autoComplete="off" value={telefono} onChange={(x) => setTelefono(x.target.value)} aria-label="WhatsApp para la factura" placeholder="WhatsApp" maxLength={20} className={e.in} />
        <input name="facCorreo" type="email" inputMode="email" autoComplete="off" value={correo} onChange={(x) => setCorreo(x.target.value)} aria-label="Correo para la factura" placeholder="Correo" maxLength={120} className={e.in} />
      </div>

      {(c || nuevo || fijo) && (
        <>
          {/* Siempre van en el formulario, aunque no se muestren. */}
          <div className={abierto ? "space-y-2" : "hidden"}>
            {CAMPOS.map(([k, name, texto]) => <label key={k} className="block text-sm text-slate-500">{texto}<input name={name} value={d[k]} onChange={(x) => setD({ ...d, [k]: x.target.value })} maxLength={120} autoComplete="off" className={e.in} /></label>)}
          </div>
          {abierto ? faltan.length > 0 && <p className="text-sm text-slate-500">Lo que falte se puede completar después.</p>
            : <button type="button" onClick={() => setAbierto(true)} className={e.link}>{faltan.length > 0 ? `Falta ${faltan.join(", ")}` : "Ver sus datos"}</button>}
        </>
      )}
    </div>
  );
}
