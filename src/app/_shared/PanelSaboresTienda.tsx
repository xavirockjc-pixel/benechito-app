// Sabores y promos de la tienda: lo usa quien arma los pedidos (local o bodega).
// Marca qué sabores hay hoy (los agotados se ven tachados en la tienda y no se
// pueden elegir), el precio por elegir sabor, y qué promos y box se pueden pedir.
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import {
  toggleSaborDisponible, marcarTodosDisponibles, marcarTodosAgotados, togglePermiteMixto, toggleTiendaPronto, guardarRecargoSabor, marcarSaboresRevisados,
} from "@/app/admin/productos/actions";
import { listaSabores } from "@/lib/sabores-eleccion";
import { site } from "@/lib/config";
import { afichePromo, fotoCorta, fotoProducto } from "@/lib/dominio/fotos-producto";
import BotonEnviar from "./BotonEnviar";
import BotonSabor from "./BotonSabor";
import MensajeSaboresHoy from "./MensajeSaboresHoy";

const ZONA = "America/Santiago";
const diaChile = (d: Date) => d.toLocaleDateString("es-CL", { timeZone: ZONA });
const horaChile = (d: Date) => d.toLocaleTimeString("es-CL", { timeZone: ZONA, hour: "2-digit", minute: "2-digit" });

export default async function PanelSaboresTienda({ volver, pedidosHref, acento }: {
  volver: { href: string; label: string }; pedidosHref?: string; acento: string;
}) {
  const productos = await prisma.producto.findMany({
    where: { activo: true, publicarTienda: true },
    orderBy: [{ seccion: "asc" }, { nombre: "asc" }],
  });
  const saboresActivos = await prisma.sabor.findMany({ where: { activo: true }, select: { nombre: true, linea: true }, orderBy: { nombre: "asc" } });
  const porLinea = new Map<string, string[]>();
  for (const s of saboresActivos) porLinea.set(s.linea, [...(porLinea.get(s.linea) ?? []), s.nombre]);
  // Sabores de cada producto: los suyos, o los de su línea (como los muestra la tienda).
  const saboresDe = (p: (typeof productos)[number]) => {
    const propios = listaSabores(p.saboresTienda);
    return propios.length > 0 ? propios : (porLinea.get(p.linea) ?? []);
  };
  const conSabores = productos.filter((p) => p.seccion !== "promo" && saboresDe(p).length > 0);
  const promos = productos.filter((p) => p.seccion === "promo");

  // Revisión del día (todos los días desde las 9:00; se puede cambiar durante el día).
  const empresa = await prisma.empresa.findFirst({ select: { saboresRevisadosEn: true, saboresRevisadosPor: true } });
  const ahora = new Date();
  const revisadoHoy = !!empresa?.saboresRevisadosEn && diaChile(empresa.saboresRevisadosEn) === diaChile(ahora);

  // Mensaje para WhatsApp con lo que hay y lo agotado hoy.
  const fecha = ahora.toLocaleDateString("es-CL", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long" });
  const lineas: string[] = [`🍦 *Benechito* · Sabores de hoy, ${fecha}`, ""];
  for (const p of conSabores) {
    const sabores = saboresDe(p);
    const noDisp = new Set(listaSabores(p.saboresNoDisp));
    const hay = sabores.filter((x) => !noDisp.has(x));
    const no = sabores.filter((x) => noDisp.has(x));
    lineas.push(`*${p.nombre}*`);
    lineas.push(hay.length ? `✅ ${hay.join(", ")}` : "✅ Hoy no queda");
    if (no.length) lineas.push(`❌ Agotado hoy: ${no.join(", ")}`);
    lineas.push("");
  }
  const promosActivas = promos.filter((p) => !p.tiendaPronto).map((p) => p.nombre);
  if (promosActivas.length) lineas.push(`🎁 *Promos y box de hoy:* ${promosActivas.join(", ")}`, "");
  lineas.push("🛒 Pide en benechito.com/tienda o respóndenos por aquí.");
  lineas.push(`📍 Retiro en ${site.salaVentas.replace(/^Sala de ventas:\s*/i, "")}, ${site.horarioRetiro}.`);
  const mensaje = lineas.join("\n");
  const archivo = `sabores-benechito-${ahora.toLocaleDateString("sv-SE", { timeZone: ZONA })}.txt`;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-end justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-slate-900">Sabores</h1>
        <a href="/tienda" target="_blank" rel="noopener noreferrer" className="py-2 text-sm font-bold underline" style={{ color: acento }}>Ver la página</a>
      </div>
      <p className="mt-1 text-slate-500">Toca lo que se acabó. Es solo para la web.</p>

      {/* Revisión diaria: desde las 9:00, todos los días */}
      <form action={marcarSaboresRevisados} className={`mt-3 flex items-center justify-between gap-3 rounded-2xl py-2.5 pl-4 pr-2.5 ${revisadoHoy ? "bg-green-100 text-green-900" : "bg-amber-100 text-amber-900"}`}>
        <span className="text-sm font-bold">
          {revisadoHoy && empresa?.saboresRevisadosEn
            ? `Revisados hoy a las ${horaChile(empresa.saboresRevisadosEn)}${empresa.saboresRevisadosPor ? `, ${empresa.saboresRevisadosPor}` : ""}`
            : "Falta revisarlos hoy"}
        </span>
        <BotonEnviar className={`min-h-11 shrink-0 rounded-xl px-4 text-sm font-extrabold ${revisadoHoy ? "bg-white text-green-800" : "bg-amber-800 text-white"}`}>
          {revisadoHoy ? "Revisar de nuevo" : "Listo, revisados"}
        </BotonEnviar>
      </form>

      {conSabores.length === 0 ? (
        <p className="mt-6 text-center text-slate-500">No hay productos con sabores en la página todavía.</p>
      ) : (
        conSabores.map((p) => {
          const sabores = saboresDe(p);
          const noDisp = new Set(listaSabores(p.saboresNoDisp));
          const hay = sabores.filter((s) => !noDisp.has(s)).length;
          const nada = hay === 0, todos = hay === sabores.length;
          // Una imagen por sección: el producto que muestra de qué tipo es. El recorte se reconoce mejor que un afiche subido.
          const foto = fotoProducto(p.nombre) ?? fotoProducto(p.nombre, fotoCorta(p.id, p.fotoUrl));
          return (
            <section key={p.id} aria-label={p.nombre} className="mt-7">
              <div className="flex items-center gap-4">
                {foto && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={foto.src} alt="" className={`h-28 w-28 shrink-0 rounded-3xl ${foto.recorte ? "object-contain p-1.5" : "object-cover"}`} style={{ background: foto.fondo }} />
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="text-xl font-extrabold leading-tight text-slate-900">{p.nombre}</h2>
                  <p className={`text-sm font-bold ${nada ? "text-red-700" : todos ? "text-green-700" : "text-amber-800"}`}>{nada ? "No queda" : todos ? "Hay todos" : `Hay ${hay} de ${sabores.length}`}</p>
                  <div className="mt-2 flex gap-2">
                    {!todos && (
                      <form action={marcarTodosDisponibles}>
                        <input type="hidden" name="id" value={p.id} />
                        <BotonEnviar enviando="…" className="min-h-11 rounded-xl bg-green-100 px-3.5 text-sm font-extrabold text-green-800">Hay todos</BotonEnviar>
                      </form>
                    )}
                    {!nada && (
                      <form action={marcarTodosAgotados}>
                        <input type="hidden" name="id" value={p.id} />
                        <BotonEnviar enviando="…" className="min-h-11 rounded-xl bg-slate-100 px-3.5 text-sm font-extrabold text-red-700">No queda</BotonEnviar>
                      </form>
                    )}
                  </div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {sabores.map((s) => (
                  <form key={s} action={toggleSaborDisponible}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="sabor" value={s} />
                    <BotonSabor nombre={s} hay={!noDisp.has(s)} />
                  </form>
                ))}
              </div>
              <details className="mt-1">
                <summary className="cursor-pointer py-2.5 text-sm font-bold text-slate-600">Al azar: {p.permiteMixto ? `sí${p.recargoSabor ? `, elegir suma ${p.recargoSabor.toLocaleString("es-CL")} pesos` : ""}` : "no"}</summary>
                <div className="flex flex-wrap items-end gap-2 pb-2">
                  <form action={togglePermiteMixto}>
                    <input type="hidden" name="id" value={p.id} />
                    <BotonEnviar className="min-h-11 rounded-xl bg-slate-100 px-4 text-sm font-extrabold text-slate-800">{p.permiteMixto ? "Quitar al azar" : "Permitir al azar"}</BotonEnviar>
                  </form>
                  {p.permiteMixto && <Recargo id={p.id} valor={p.recargoSabor} texto="Si elige el sabor, suma (pesos)" />}
                </div>
              </details>
            </section>
          );
        })
      )}

      {promos.length > 0 && (
        <section aria-label="Promos y box" className="mt-8">
          <h2 className="text-lg font-extrabold text-slate-900">Promos y box</h2>
          <p className="text-slate-500">Apagada se ve en la página, pero no se puede pedir.</p>
          <ul className="mt-2">
            {promos.map((p) => {
              const afiche = p.fotoUrl ? fotoCorta(p.id, p.fotoUrl) : afichePromo(p.nombre)?.src;
              return (
                <li key={p.id} className="flex items-start gap-3 border-t border-slate-200 py-3 first:border-t-0">
                  {afiche && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={afiche} alt="" loading="lazy" className={`h-16 w-16 shrink-0 rounded-2xl object-cover object-top ${p.tiendaPronto ? "opacity-40 grayscale" : ""}`} />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-slate-900">{p.nombre}</p>
                    <details>
                      <summary className="cursor-pointer py-1 text-sm font-bold text-slate-600">Elegir sabores suma {p.recargoSabor.toLocaleString("es-CL")}</summary>
                      <div className="py-1"><Recargo id={p.id} valor={p.recargoSabor} texto="Pesos por box" /></div>
                    </details>
                  </div>
                  <form action={toggleTiendaPronto}>
                    <input type="hidden" name="id" value={p.id} />
                    <BotonEnviar enviando="…" className={`min-h-11 rounded-xl px-4 text-sm font-extrabold ${p.tiendaPronto ? "bg-slate-200 text-slate-700" : "bg-green-600 text-white"}`}>
                      {p.tiendaPronto ? "Apagada" : "Activa"}
                    </BotonEnviar>
                  </form>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {conSabores.length > 0 && <MensajeSaboresHoy texto={mensaje} archivo={archivo} acento={acento} />}

      <div className="mt-4 flex justify-between gap-3 text-sm font-bold" style={{ color: acento }}>
        <Link href={volver.href} className="py-2">← {volver.label}</Link>
        {pedidosHref && <Link href={pedidosHref} className="py-2">Pedidos</Link>}
      </div>
    </div>
  );
}

function Recargo({ id, valor, texto }: { id: string; valor: number; texto: string }) {
  return (
    <form action={guardarRecargoSabor} className="flex items-end gap-2">
      <input type="hidden" name="id" value={id} />
      <label className="text-sm font-semibold text-slate-600">{texto}
        <input name="recargo" inputMode="numeric" defaultValue={valor} className="mt-1 block min-h-11 w-28 rounded-xl border-2 border-slate-300 bg-white px-3 text-right font-bold text-slate-900" />
      </label>
      <BotonEnviar className="min-h-11 rounded-xl bg-slate-800 px-4 text-sm font-extrabold text-white">Guardar</BotonEnviar>
    </form>
  );
}
