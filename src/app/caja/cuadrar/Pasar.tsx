"use client";

import { useRef, useState, useTransition } from "react";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { montoRayas, porProducto, type Apunte, type Cruce, type VentaDia } from "@/lib/dominio/cuadrar-dia";
import { interpretarVenta } from "@/lib/dominio/voz-local";
import { nuevaClave } from "@/lib/dominio/venta-en-curso";
import type { ProdCuadre } from "@/lib/dominio/cuadrar-dia-datos";
import { agregarVenta, borrarApuntes, esOtra } from "./actions";
import type { Pedido } from "./HojaVenta";
import { Foto, decir, horaDe, precioDe } from "./piezas";

type Fila = { clave: string; titulo: string; hora: string; foto?: ProdCuadre; monto: number; lineas: { id: string; n: number }[]; ids: string[]; pedido: Pedido | null; duda: boolean };

/** Lo apuntado que falta en las ventas: un toque en cómo pagaron y queda agregado, igual que al vender. */
export default function Pasar({ caja, apuntes, yaEstan, ventas, productos, abrir, aviso, error }: { caja: string; apuntes: Apunte[]; yaEstan: Cruce[]; ventas: VentaDia[]; productos: ProdCuadre[]; abrir: (p: Pedido) => void; aviso: (t: string) => void; error: (t: string) => void }) {
  const [borra, setBorra] = useState(""), [va, partir] = useTransition(), claves = useRef(new Map<string, string>());
  const hacer = (f: () => Promise<{ ok: true } | { ok: false; error: string }>, bien: string) => partir(async () => {
    error(""); aviso("");
    try { const r = await f(); if (r.ok) aviso(bien); else error(r.error); } catch { error("No hay conexión. Espera un poco y toca de nuevo."); }
  });

  const filas: Fila[] = [
    ...apuntes.filter((a) => a.tipo === "nota").map((a): Fila => {
      const d = interpretarVenta(a.texto ?? "", productos), lineas = d.lineas.filter((l) => l.n > 0).map((l) => ({ id: l.id, n: l.n })), dudas = d.grupos.filter((g) => !g.id && g.opciones.length > 0);
      const monto = lineas.reduce((s, l) => s + precioDe(productos.find((p) => p.id === l.id), l.n), 0);
      return { clave: a.id, titulo: a.texto ?? "", hora: `A las ${horaDe(a.hora)}`, monto, lineas, ids: [a.id], duda: dudas.length + d.faltan.length > 0 || monto === 0, pedido: { titulo: "Agregar la nota", texto: a.texto ?? "", hora: a.hora, apuntes: [a.id], lineas, dudas, noEsta: d.faltan } };
    }),
    ...porProducto(apuntes.filter((a) => a.tipo === "raya")).map((g): Fila => {
      const p = productos.find((x) => x.id === g.id), a = horaDe(g.rayas[0].hora), b = horaDe(g.rayas.at(-1)!.hora), n = g.rayas.length, ids = g.rayas.map((r) => r.id), monto = montoRayas(g.rayas, (k) => precioDe(p, k));
      return { clave: ids[0], titulo: `${n} ${p?.nombre ?? "Producto que ya no está"}`, hora: a === b ? `A las ${a}` : `De ${a} a ${b}`, foto: p, monto, lineas: [{ id: g.id, n }], ids, duda: monto === 0, pedido: p ? { titulo: "Agregar a las ventas", lineas: [{ id: g.id, n }], hora: g.rayas[0].hora, rayas: ids, apuntes: ids, monto } : null };
    }),
  ];
  const cobrar = (f: Fila, medio: string) => {
    // La misma clave si se toca dos veces o se corta internet: no se suma dos veces.
    const k = f.ids.join(), clave = claves.current.get(k) ?? nuevaClave(); claves.current.set(k, clave);
    hacer(() => agregarVenta({ caja, clave, lineas: f.lineas.map((l) => ({ productoId: l.id, cantidad: l.n })), monto: f.monto, medio, hora: f.pedido?.hora ?? null, apuntes: f.ids }), `Agregado: ${f.titulo}, ${fmtCLP(f.monto)} en ${medio === "debito" ? "débito" : medio}.`);
  };
  const borrar = (f: Fila) => { if (borra !== f.clave) { setBorra(f.clave); return; } setBorra(""); hacer(() => borrarApuntes(f.ids), "Borrado."); };
  const chico = "py-1 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]";

  return (
    <div className="space-y-4">
      {filas.length > 0 ? <>
        <p className="text-slate-500">Toca cómo pagaron y queda en las ventas.</p>
        <ul className="space-y-3">
          {filas.map((f) => (
            <li key={f.clave} className="l-carta space-y-3">
              <div className="flex items-center gap-3">{f.foto && <Foto p={f.foto} />}<span className="min-w-0 flex-1"><b className="text-lg leading-tight">{f.titulo}</b><br /><span className="text-sm text-slate-500">{f.hora}</span></span>{!f.duda && <b className="l-num text-2xl">{fmtCLP(f.monto)}</b>}</div>
              {!f.duda ? <div className="grid grid-cols-2 gap-2"><button type="button" disabled={va} className="l-b" onClick={() => cobrar(f, "efectivo")}>Efectivo</button><button type="button" disabled={va} className="l-b" onClick={() => cobrar(f, "debito")}>Débito</button></div>
                : f.pedido && <button type="button" className="l-b" onClick={() => abrir(f.pedido!)}>Elegir el producto</button>}
              <div className="flex justify-between gap-3">{!f.duda && f.pedido ? <button type="button" className={chico} onClick={() => abrir(f.pedido!)}>Cambiar algo</button> : <span />}<button type="button" disabled={va} className={chico} onClick={() => borrar(f)}>{borra === f.clave ? "Toca otra vez para borrar" : "Borrar"}</button></div>
            </li>
          ))}
        </ul>
      </> : <section className="l-ok"><h2 className="text-xl">No falta nada por agregar</h2><p>Todo lo que apuntaste está en las ventas.</p></section>}
      {yaEstan.length > 0 && (
        <details className="l-carta l-mas">
          <summary className="font-bold">Ya estaba en las ventas ({yaEstan.length})</summary>
          <ul className="mt-2 divide-y divide-slate-200">
            {yaEstan.map((c) => { const v = ventas.find((x) => x.id === c.ventaId), a = c.apuntes[0]; return (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                <span><b>{a.tipo === "nota" ? a.texto : decir(porProducto(c.apuntes).map((x) => ({ id: x.id, n: x.rayas.length })), productos)}</b><br /><span className="text-sm text-slate-500">{v ? `Vendido a las ${horaDe(v.hora)}, ${fmtCLP(v.total)}` : ""}</span></span>
                <button type="button" disabled={va} className={`shrink-0 ${chico}`} onClick={() => hacer(() => esOtra(c.apuntes.map((x) => x.id)), "Quedó en lo que falta agregar.")}>Es otra</button>
              </li>); })}
          </ul>
        </details>
      )}
    </div>
  );
}
