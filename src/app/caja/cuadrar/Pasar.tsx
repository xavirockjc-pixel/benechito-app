"use client";

import { useMemo, useState, useTransition } from "react";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { cruces, medioTxt, porProducto, type Apunte, type Cruce, type VentaDia } from "@/lib/dominio/cuadrar-dia";
import { interpretarVenta } from "@/lib/dominio/voz-local";
import type { ProdCuadre } from "@/lib/dominio/cuadrar-dia-datos";
import { borrarApuntes, esLaMisma, esOtra, type Hecho } from "./actions";
import type { Pedido } from "./HojaVenta";
import { Foto, decir, horaDe, leerNota, precioDe } from "./piezas";

/** La pregunta para no anotar dos veces lo mismo. También sale en Vender, justo después de guardar una venta. */
export function EsLaMisma({ c, ventas, notas, productos }: { c: Cruce; ventas: VentaDia[]; notas: Apunte[]; productos: ProdCuadre[] }) {
  const [va, partir] = useTransition(), [error, setError] = useState("");
  const v = ventas.find((x) => x.id === c.ventaId), nota = notas.find((x) => x.id === c.notaId), a = c.apuntes[0];
  const hacer = (f: () => Promise<Hecho>) => partir(async () => { try { const r = await f(); setError(r.ok ? "" : r.error); } catch { setError("No hay conexión. Toca de nuevo."); } });
  const lista = c.apuntes.map((x) => x.id);
  return (
    <section className="l-av space-y-3" aria-label="Puede estar repetido">
      <h2 className="text-xl">¿Es la misma {v ? "venta" : "nota"}?</h2>
      <div className="l-carta space-y-2">
        <p><span className="text-sm text-slate-500">Apuntado a las {horaDe(a.hora)}</span><br /><b>{a.tipo === "nota" ? a.texto : decir(porProducto(c.apuntes).map((x) => ({ id: x.id, n: x.rayas.length })), productos)}</b></p>
        <p><span className="text-sm text-slate-500">{v ? `Ya está en las ventas, a las ${horaDe(v.hora)}` : `También está en la nota de las ${horaDe(nota?.hora ?? a.hora)}`}</span><br /><b>{v ? `${v.items.map((i) => `${i.n} ${i.nombre}`).join(", ")}, ${fmtCLP(v.total)} en ${medioTxt(v.medio)}` : nota?.texto}</b></p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={va} className="l-b" onClick={() => hacer(() => esLaMisma(lista, c.ventaId))}>Sí, es la misma</button>
        <button type="button" disabled={va} className="l-g" onClick={() => hacer(() => esOtra(lista, c.ventaId ?? c.notaId ?? ""))}>No, es otra</button>
      </div>
      <p className="text-sm">{error || "Si es la misma, se borra el apunte y no se suma dos veces."}</p>
    </section>
  );
}

/** Lo tachado y las notas, para dejarlos en las ventas. Primero lo que podría estar repetido. */
export default function Pasar({ apuntes, ventas, usadas, productos, abrir }: { apuntes: Apunte[]; ventas: VentaDia[]; usadas: string[]; productos: ProdCuadre[]; abrir: (p: Pedido) => void }) {
  const cs = useMemo(() => cruces(apuntes, ventas, usadas, leerNota(productos)), [apuntes, ventas, usadas, productos]);
  const [borra, setBorra] = useState(""), [va, partir] = useTransition();
  const en = new Set(cs.flatMap((c) => c.apuntes.map((a) => a.id))), sueltos = apuntes.filter((a) => !en.has(a.id));
  const notas = sueltos.filter((a) => a.tipo === "nota"), grupos = porProducto(sueltos.filter((a) => a.tipo === "raya"));
  const borrar = (ids: string[]) => (borra === ids[0] ? partir(async () => { try { await borrarApuntes(ids); } catch { /* sigue ahí: se puede tocar de nuevo */ } setBorra(""); }) : setBorra(ids[0]));
  const nota = (a: Apunte) => { const d = interpretarVenta(a.texto ?? "", productos); abrir({ titulo: "Agregar la nota", texto: a.texto ?? "", hora: a.hora, apuntes: [a.id], lineas: d.lineas.filter((l) => l.n > 0).map((l) => ({ id: l.id, n: l.n })), dudas: d.grupos.filter((g) => !g.id && g.opciones.length > 0), noEsta: d.faltan }); };

  return (
    <div className="space-y-4">
      {cs.map((c) => <EsLaMisma key={`${c.apuntes[0].id}${c.ventaId ?? c.notaId}`} c={c} ventas={ventas} notas={apuntes} productos={productos} />)}
      {sueltos.length > 0 && (
        <section className="l-carta">
          <p className="text-slate-500">Di cómo pagaron y quedan en las ventas. Si unos pagaron distinto, pásalos por separado.</p>
          <ul className="mt-1 divide-y divide-slate-200">
            {notas.map((a) => (
              <li key={a.id} className="space-y-2 py-3">
                <p><b className="l-num">{horaDe(a.hora)}</b> <span className="text-sm text-slate-500">nota</span><br /><b className="text-lg leading-tight">{a.texto}</b></p>
                <div className="flex gap-2"><button type="button" className="l-op flex-1" onClick={() => nota(a)}>Agregar</button><button type="button" disabled={va} className="l-op" onClick={() => borrar([a.id])}>{borra === a.id ? "¿Borrar?" : "Borrar"}</button></div>
              </li>
            ))}
            {grupos.map((g) => { const p = productos.find((x) => x.id === g.id), a = horaDe(g.rayas[0].hora), b = horaDe(g.rayas.at(-1)!.hora), n = g.rayas.length, ids = g.rayas.map((r) => r.id); return (
              <li key={g.id} className="space-y-2 py-3">
                <div className="flex items-center gap-3"><Foto p={p} /><span className="min-w-0 flex-1"><b className="text-lg leading-tight">{n} {p?.nombre ?? "Producto que ya no está"}</b><br /><span className="text-sm text-slate-500">{a === b ? `A las ${a}` : `De ${a} a ${b}`}{p ? `, ${fmtCLP(precioDe(p, n))}` : ""}</span></span></div>
                <div className="flex gap-2">{p && <button type="button" className="l-op flex-1" onClick={() => abrir({ titulo: "Agregar a las ventas", lineas: [{ id: g.id, n }], hora: g.rayas[0].hora, rayas: ids, apuntes: ids })}>Agregar</button>}<button type="button" disabled={va} className="l-op" onClick={() => borrar(ids)}>{borra === ids[0] ? (n > 1 ? `¿Borrar los ${n}?` : "¿Borrar?") : "Borrar"}</button></div>
              </li>); })}
          </ul>
        </section>
      )}
      {apuntes.length === 0 && <section className="l-ok"><h2 className="text-xl">No queda nada por agregar</h2><p>Todo lo apuntado ya está en las ventas.</p></section>}
    </div>
  );
}
