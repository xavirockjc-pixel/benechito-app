import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { fmtCLP, estadoPedidoLabel, estadoPedidoColor } from "@/lib/dominio/pedidos";
import { whatsappLink } from "@/lib/config";
import { tarifaDeCliente } from "@/lib/dominio/portal";
import { imagenDefault } from "@/app/tienda/page";
import { rutaDeComuna } from "@/lib/dominio/sectores";
import { fechasVisita, diasDeRuta } from "@/lib/dominio/visitas";
import { agendarVisita, cancelarVisita, guardarDatosFactura, cambiarRed } from "./actions";
import { preciosRutaDe } from "@/lib/dominio/precios";
import { minimoDirecto, puntosDistribucionCerca, MIN_DIRECTO_RUTA, MIN_DIRECTO_FUERA } from "@/lib/dominio/puntos-red";

export const dynamic = "force-dynamic";

const fmtFecha = (d: Date) => new Date(d).toLocaleDateString("es-CL", { day: "2-digit", month: "short" });
const tipoNovedad: Record<string, { label: string; color: string }> = {
  promo: { label: "🔥 Promo", color: "#e23b2c" },
  nuevo: { label: "✨ Nuevo", color: "#1479c4" },
  sabor: { label: "🍦 Nuevo sabor", color: "#0f766e" },
};

const fmtDia = (d: Date) =>
  new Date(d).toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Santiago" });

export default async function PortalCliente({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ bienvenido?: string; visita?: string; factura?: string }>;
}) {
  const { token } = await params;
  const sp = await searchParams;

  const negocio = await prisma.negocio.findUnique({
    where: { portalToken: token },
    include: {
      ventas: { include: { pagos: { select: { monto: true } } }, orderBy: { fecha: "desc" } },
      pedidos: {
        where: { estado: { notIn: ["anulado"] } },
        include: { items: { include: { producto: { select: { nombre: true, fotoUrl: true } } } } },
        orderBy: { createdAt: "desc" },
        take: 8,
      },
    },
  });

  if (!negocio) notFound();

  const [empresa, novedades, visita, preciosRuta] = await Promise.all([
    prisma.empresa.findFirst(),
    prisma.novedad.findMany({ where: { activo: true }, orderBy: { createdAt: "desc" }, take: 10 }),
    prisma.agenda.findFirst({
      where: { negocioId: negocio.id, tipo: "visita", estado: { in: ["pendiente", "en_proceso"] }, fecha: { gte: new Date(Date.now() - 12 * 3600e3) } },
      orderBy: { fecha: "asc" },
    }),
    preciosRutaDe(negocio.id),
  ]);

  // Ruta y días de visita según su comuna.
  const ruta = rutaDeComuna(negocio.sector || negocio.comuna);
  const diasRuta = diasDeRuta(ruta.clave);
  const opcionesVisita = fechasVisita(ruta.clave);

  const marca = empresa?.nombre ?? "Benechito";
  const tarifa = tarifaDeCliente(negocio.tipoCliente);

  // Cuenta corriente.
  const ccTotal = negocio.ventas.reduce((s, v) => s + Number(v.total), 0);
  const ccPagado = negocio.ventas.reduce((s, v) => s + v.pagos.reduce((a, p) => a + Number(p.monto), 0), 0);
  const ccSaldo = ccTotal - ccPagado;

  // Puntos de distribución: el que es punto ve su invitación; el negocio que compra poco ve los puntos cercanos.
  const esPunto = negocio.puntoDistribucion;
  const verCuanto = !esPunto && negocio.tipoCliente !== "distribuidor";
  const regla = minimoDirecto(negocio.sector || negocio.comuna);
  const puntosCerca = verCuanto ? await puntosDistribucionCerca(negocio) : [];

  const linkPedir = `/tienda?t=${tarifa.codigo}&c=${token}`;
  const waBenechito = whatsappLink(`¡Hola ${marca}! Soy ${negocio.nombreNegocio}. `);

  return (
    <div className="min-h-screen bg-crema pb-10">
      {/* Encabezado personal */}
      <header className="bg-gradient-to-b from-azul to-[#0f5e9c] px-4 pb-6 pt-7 text-center text-white">
        <img src="/marca/logo.png" alt={marca} className="mx-auto h-12 w-auto brightness-0 invert" />
        <p className="mt-3 text-sm text-white/80">Tu espacio de cliente</p>
        <h1 className="font-display text-2xl font-extrabold leading-tight">Hola, {negocio.nombreNegocio} 👋</h1>
        <span className="mt-2 inline-block rounded-full bg-white/20 px-3 py-1 text-xs font-bold">⭐ {tarifa.label}</span>
      </header>

      <div className="mx-auto -mt-3 max-w-md space-y-5 px-4">
        {/* CTA principal: pedir */}
        <Link href={linkPedir} className="block rounded-2xl bg-gradient-to-r from-naranja to-naranja-2 p-4 text-center text-white shadow-lg active:scale-[0.98]">
          <p className="font-display text-lg font-extrabold">🛒 Hacer un pedido</p>
          <p className="text-xs text-white/90">Con tu {tarifa.label.toLowerCase()} ya aplicado</p>
        </Link>

        {sp.bienvenido && (
          <div className="rounded-2xl bg-white p-4 text-sm shadow-sm ring-2 ring-verde/40">
            <p className="font-extrabold text-verde">🎉 ¡Bienvenido a Benechito!</p>
            <p className="mt-1 text-choco-2">
              Este es tu portal de socio. Guarda este link: desde aquí agendas la visita de la ruta, ves los precios por cantidad,
              las novedades y tus pedidos. Pronto te contactamos por WhatsApp.
            </p>
          </div>
        )}

        {/* Agendar visita de la ruta */}
        <section id="visita" className="scroll-mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-crema-2">
          <h2 className="font-display text-lg font-extrabold text-tinta">📅 Visita de la ruta</h2>
          <p className="mt-0.5 text-xs text-choco-2">
            {ruta.label && ruta.label !== "Sin sector" ? <>Tu zona: <b>{ruta.label}</b>. </> : null}
            {diasRuta
              ? <>La ruta pasa los <b>{diasRuta}</b>. Mínimo 50 unidades en día de ruta.</>
              : <>Tu zona aún no tiene día fijo: agendamos un día cuando se juntan pedidos de la zona y te confirmamos por WhatsApp.</>}
          </p>
          {sp.visita === "ok" && <p className="mt-2 rounded-lg bg-green-50 p-2 text-xs font-bold text-green-700">✅ Visita agendada. Te confirmamos por WhatsApp.</p>}
          {sp.visita === "error" && <p className="mt-2 rounded-lg bg-red-50 p-2 text-xs font-bold text-rojo">Elige uno de los días de la lista.</p>}
          {visita ? (
            <div className="mt-3 rounded-xl bg-azul/5 p-3">
              <p className="text-xs font-bold uppercase tracking-wide text-choco-2">Tu próxima visita</p>
              <p className="font-display text-lg font-extrabold capitalize text-azul">{fmtDia(visita.fecha)}</p>
              {visita.notas && <p className="mt-1 whitespace-pre-line text-xs text-choco-2">{visita.notas}</p>}
              <p className="mt-1 text-[11px] text-choco-2">{visita.estado === "en_proceso" ? "✅ Confirmada" : "⏳ Por confirmar"}</p>
              <form action={cancelarVisita} className="mt-2">
                <input type="hidden" name="token" value={token} />
                <input type="hidden" name="id" value={visita.id} />
                <button className="text-xs font-bold text-rojo underline">Cancelar o cambiar esta visita</button>
              </form>
            </div>
          ) : (
            <form action={agendarVisita} className="mt-3 space-y-2">
              <input type="hidden" name="token" value={token} />
              <div className="grid grid-cols-2 gap-2">
                {opcionesVisita.map((o, i) => (
                  <label key={o.valor} className="flex cursor-pointer items-center gap-2 rounded-xl border border-crema-2 p-2 text-sm has-[:checked]:border-azul has-[:checked]:bg-azul/5">
                    <input type="radio" name="fecha" value={o.valor} defaultChecked={i === 0} className="accent-azul" />
                    <span className="capitalize">{o.label}</span>
                  </label>
                ))}
              </div>
              <textarea name="nota" rows={2} maxLength={500} placeholder="¿Qué necesitas? Ej: 100 Tú y Yo, 50 paletas de leche…" className="w-full rounded-xl border border-crema-2 p-2 text-sm" />
              <button className="w-full rounded-xl bg-azul py-2.5 text-sm font-extrabold text-white active:scale-95">🗓️ Agendar visita</button>
            </form>
          )}
        </section>

        {/* Precios de ruta (los mismos de la app del vendedor) */}
        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-crema-2">
          <h2 className="font-display text-lg font-extrabold text-tinta">💰 Tus precios de ruta</h2>
          <p className="mt-0.5 text-xs text-choco-2">Precio por unidad{preciosRuta.lista ? ` (${preciosRuta.lista})` : ""}.{preciosRuta.productos.some((x) => x.tramos.length > 0) ? " Mientras más llevas, menos pagas." : ""}</p>
          {preciosRuta.productos.length === 0 ? (
            <p className="mt-2 text-sm text-choco-2">Estamos cargando tus precios. Escríbenos y te los enviamos.</p>
          ) : (
            <div className="mt-3 divide-y divide-crema-2">
              {preciosRuta.productos.map((p) => (
                <div key={p.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-bold leading-tight text-tinta">{p.nombre}</p>
                    {p.tramos.length > 0 && (
                      <p className="text-[11px] text-green-700">
                        {p.tramos.map((t) => `desde ${t.desde.toLocaleString("es-CL")}: ${fmtCLP(t.precio)}`).join(" · ")}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 font-extrabold text-azul">{fmtCLP(p.precio)}</span>
                </div>
              ))}
            </div>
          )}
          <p className="mt-2 text-[11px] text-choco-2">El reparto y cualquier descuento extra los conversas con tu vendedor de ruta.</p>
        </section>

        {/* Novedades & promos */}
        {novedades.length > 0 && (
          <section>
            <h2 className="mb-2 font-display text-lg font-extrabold text-tinta">🔥 Novedades para ti</h2>
            <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
              {novedades.map((n) => {
                const m = tipoNovedad[n.tipo] ?? tipoNovedad.promo;
                return (
                  <div key={n.id} className="w-64 shrink-0 snap-start overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-crema-2">
                    {n.fotoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={n.fotoUrl} alt={n.titulo} className="aspect-video w-full object-cover" />
                    ) : (
                      <div className="flex aspect-video w-full items-center justify-center text-4xl" style={{ backgroundColor: `${m.color}18` }}>{m.label.split(" ")[0]}</div>
                    )}
                    <div className="p-3">
                      <span className="rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ backgroundColor: m.color }}>{m.label}</span>
                      <p className="mt-1.5 font-bold leading-tight text-tinta">{n.titulo}</p>
                      {n.descripcion && <p className="mt-0.5 line-clamp-2 text-xs text-choco-2">{n.descripcion}</p>}
                      <Link href={linkPedir} className="mt-2 block rounded-lg bg-azul py-2 text-center text-xs font-extrabold text-white active:scale-95">{n.cta || "Pedir ahora"}</Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Beneficios */}
        <section className="grid grid-cols-2 gap-2">
          {[
            { i: "🏷️", t: tarifa.label, s: "Siempre para ti" },
            { i: "⚡", t: "Pedido en 1 toque", s: "Sin repetir datos" },
            { i: "🛵", t: "Retiro o despacho", s: "Como te acomode" },
            { i: "💬", t: "Atención directa", s: "Hablas con la fábrica" },
          ].map((b) => (
            <div key={b.t} className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-crema-2">
              <div className="text-2xl">{b.i}</div>
              <p className="mt-1 text-sm font-extrabold leading-tight text-tinta">{b.t}</p>
              <p className="text-xs text-choco-2">{b.s}</p>
            </div>
          ))}
        </section>

        {/* Estado de cuenta */}
        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-crema-2">
          <h2 className="font-display text-lg font-extrabold text-tinta">📊 Mi estado de cuenta</h2>
          {negocio.ventas.length === 0 ? (
            <p className="mt-1 text-sm text-choco-2">Aún no tienes compras registradas. ¡Haz tu primer pedido! 🎉</p>
          ) : (
            <>
              <div className="mt-3 flex items-center justify-between rounded-xl p-3" style={{ backgroundColor: ccSaldo > 0 ? "#e23b2c12" : "#0f766e12" }}>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-choco-2">{ccSaldo > 0 ? "Saldo por pagar" : "Estás al día"}</p>
                  <p className={`font-display text-2xl font-extrabold ${ccSaldo > 0 ? "text-rojo" : "text-verde"}`}>{fmtCLP(Math.max(0, ccSaldo))}</p>
                </div>
                {ccSaldo > 0 ? (
                  <a href={whatsappLink(`¡Hola ${marca}! Quiero pagar mi saldo de ${fmtCLP(ccSaldo)}. Soy ${negocio.nombreNegocio}.`)} target="_blank" rel="noopener" className="rounded-full bg-verde px-4 py-2 text-sm font-bold text-white">💵 Pagar</a>
                ) : (
                  <span className="text-2xl">✅</span>
                )}
              </div>
              <div className="mt-3 space-y-1.5">
                {negocio.ventas.slice(0, 6).map((v) => {
                  const pagado = v.pagos.reduce((s, p) => s + Number(p.monto), 0);
                  const saldo = Number(v.total) - pagado;
                  return (
                    <div key={v.id} className="flex items-center justify-between border-t border-crema-2 pt-1.5 text-sm">
                      <span className="text-choco-2">{fmtFecha(v.fecha)}{v.etiqueta ? ` · ${v.etiqueta}` : ""}</span>
                      <span className="flex items-center gap-2">
                        <span className="font-semibold text-tinta">{fmtCLP(Number(v.total))}</span>
                        {saldo > 0
                          ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">debe {fmtCLP(saldo)}</span>
                          : <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-bold text-green-700">pagado</span>}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* Mis pedidos */}
        {negocio.pedidos.length > 0 && (
          <section>
            <h2 className="mb-2 font-display text-lg font-extrabold text-tinta">📦 Mis pedidos</h2>
            <div className="space-y-3">
              {negocio.pedidos.map((p) => {
                const c = estadoPedidoColor[p.estado] ?? { color: "#334155", bg: "#e2e8f0" };
                const total = p.items.reduce((s, it) => s + Number(it.precioUnit) * it.cantidad, 0);
                return (
                  <div key={p.id} className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-crema-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-choco-2">{fmtFecha(p.createdAt)} · {p.tipoEntrega === "delivery" ? "🛵 Despacho" : "🏪 Retiro"}</span>
                      <span className="rounded-full px-2.5 py-1 text-xs font-bold" style={{ color: c.color, backgroundColor: c.bg }}>{estadoPedidoLabel[p.estado] ?? p.estado}</span>
                    </div>
                    {/* Miniaturas de productos */}
                    <div className="mt-2 flex gap-2 overflow-x-auto">
                      {p.items.map((it) => {
                        const foto = it.producto.fotoUrl || imagenDefault(it.producto.nombre);
                        return (
                          <div key={it.id} className="w-16 shrink-0 text-center">
                            <div className="relative aspect-square w-16 overflow-hidden rounded-lg bg-white ring-1 ring-crema-2">
                              {foto ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={foto} alt={it.producto.nombre} className="h-full w-full object-contain" />
                              ) : (
                                <div className="grid h-full w-full place-items-center bg-crema text-lg">🍫</div>
                              )}
                              <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-azul text-[10px] font-bold text-white">{it.cantidad}</span>
                            </div>
                            <p className="mt-0.5 truncate text-[10px] text-choco-2">{it.producto.nombre}</p>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-crema-2 pt-2">
                      <span className="text-sm font-extrabold text-tinta">{fmtCLP(total)}</span>
                      <span className={`text-xs font-bold ${p.pagado ? "text-verde" : "text-amber-700"}`}>{p.pagado ? "💰 Pagado" : "⏳ Por pagar"}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Regla por cantidad: poco → punto de distribución cercano; harto → directo a Benechito */}
        {verCuanto && (
          <section id="cuanto" className="scroll-mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-crema-2">
            <h2 className="font-display text-lg font-extrabold text-tinta">📦 ¿Cuánto vas a llevar?</h2>
            <p className="mt-1 text-sm text-choco-2">
              Te vendemos directo desde <b>{regla.minimo.toLocaleString("es-CL")} unidades</b>
              {regla.enRuta ? " en tu día de ruta." : " en un día agendado para tu zona."}
            </p>
            <p className="mt-1 text-[11px] text-choco-2">
              En la ruta (San Pedro, Coronel y Lota), desde {MIN_DIRECTO_RUTA}. Fuera de la ruta, desde {MIN_DIRECTO_FUERA.toLocaleString("es-CL")}.
            </p>
            <p className="mt-3 text-sm font-bold text-tinta">¿Necesitas menos? Compra en el punto de distribución más cercano:</p>
            {puntosCerca.length === 0 ? (
              <p className="mt-1 text-sm text-choco-2">Todavía no hay un punto de distribución en tu zona. Escríbenos y vemos cómo te llega.</p>
            ) : (
              <div className="mt-2 space-y-2">
                {puntosCerca.map((d) => (
                  <div key={d.id} className="flex items-center justify-between gap-3 rounded-xl bg-azul/5 p-2.5 ring-1 ring-azul/20">
                    <div className="min-w-0">
                      <p className="text-sm font-bold leading-tight text-tinta">📦 {d.nombre}</p>
                      <p className="text-[11px] text-choco-2">{d.lugar}{d.km != null ? ` · a ${d.km < 1 ? `${Math.round(d.km * 1000)} m` : `${d.km.toFixed(1)} km`}` : ""}</p>
                    </div>
                    {d.whatsapp && (
                      <a href={`https://wa.me/${d.whatsapp}`} target="_blank" rel="noopener noreferrer" className="shrink-0 rounded-full bg-[#25D366] px-3 py-1.5 text-xs font-bold text-white">WhatsApp</a>
                    )}
                  </div>
                ))}
              </div>
            )}
            <a href="/red?ver=puntos" className="mt-2 inline-block text-xs font-bold text-azul underline">Ver todos los puntos en la Red Benechito</a>
          </section>
        )}

        {/* Repetir / pedir de nuevo */}
        <Link href={linkPedir} className="block rounded-2xl border-2 border-dashed border-azul/40 bg-white p-4 text-center text-azul active:scale-[0.98]">
          <p className="font-extrabold">🔁 Volver a pedir</p>
          <p className="text-xs text-choco-2">Abre el catálogo con tu precio</p>
        </Link>

        {/* Datos de facturación */}
        <section id="factura" className="scroll-mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-crema-2">
          <details open={!!sp.factura || !negocio.rut}>
            <summary className="cursor-pointer list-none">
              <h2 className="inline font-display text-lg font-extrabold text-tinta">🧾 Datos de facturación</h2>
              <p className="text-xs text-choco-2">
                {negocio.rut ? <>✅ {negocio.razonSocial} · RUT {negocio.rut}. Toca para cambiar.</> : "Déjalos una vez y en cada pedido eliges boleta o factura."}
              </p>
            </summary>
            {sp.factura === "ok" && <p className="mt-2 rounded-lg bg-green-50 p-2 text-xs font-bold text-green-700">✅ Datos guardados.</p>}
            {sp.factura === "faltan" && <p className="mt-2 rounded-lg bg-red-50 p-2 text-xs font-bold text-rojo">Faltan datos: RUT, razón social y giro.</p>}
            <form action={guardarDatosFactura} className="mt-3 space-y-2 text-sm">
              <input type="hidden" name="token" value={token} />
              <input name="rut" required defaultValue={negocio.rut ?? ""} placeholder="RUT de la empresa (ej: 76.123.456-7)" className="w-full rounded-xl border border-crema-2 p-2" />
              <input name="razonSocial" required defaultValue={negocio.razonSocial ?? ""} placeholder="Razón social" className="w-full rounded-xl border border-crema-2 p-2" />
              <input name="giro" required defaultValue={negocio.giro ?? ""} placeholder="Giro (ej: venta de abarrotes)" className="w-full rounded-xl border border-crema-2 p-2" />
              <input name="direccionFacturacion" defaultValue={negocio.direccionFacturacion ?? ""} placeholder="Dirección para la factura (si es otra)" className="w-full rounded-xl border border-crema-2 p-2" />
              <input name="emailFacturacion" type="email" defaultValue={negocio.emailFacturacion ?? ""} placeholder="Correo para recibir la factura" className="w-full rounded-xl border border-crema-2 p-2" />
              <button className="w-full rounded-xl bg-azul py-2.5 text-sm font-extrabold text-white active:scale-95">Guardar datos</button>
            </form>
          </details>
        </section>

        {/* Red de negocios Benechito */}
        <section id="red" className="scroll-mt-4 rounded-2xl bg-gradient-to-br from-azul to-[#0f5e9c] p-4 text-white shadow-sm">
          {esPunto ? (
            <>
              <h2 className="font-display text-lg font-extrabold">📦 Eres Punto de distribución Benechito</h2>
              <p className="mt-0.5 text-xs text-white/85">
                Si aceptas, te mostramos en benechito.com/red con tu nombre, tu dirección y un botón a tu WhatsApp. Así te encuentran los negocios que compran poco y te piden a ti. No mostramos precios: el precio lo pones tú.
              </p>
            </>
          ) : (
            <>
              <h2 className="font-display text-lg font-extrabold">🗺️ Red de negocios Benechito</h2>
              <p className="mt-0.5 text-xs text-white/85">
                Te mostramos en benechito.com/red para que los clientes de tu barrio sepan que en tu negocio hay helados Benechito.
              </p>
            </>
          )}
          <form action={cambiarRed} className="mt-3">
            <input type="hidden" name="token" value={token} />
            {negocio.mostrarEnRed ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold">{["nuevo", "inactivo"].includes(negocio.estado) ? "⏳ Apareces cuando te confirmemos como socio" : "✅ Apareces en la Red"}</span>
                <button name="mostrar" value="no" className="rounded-full bg-white/20 px-3 py-1.5 text-xs font-bold">No mostrarme</button>
              </div>
            ) : (
              <button name="mostrar" value="si" className="w-full rounded-xl bg-white py-2.5 text-sm font-extrabold text-azul active:scale-95">{esPunto ? "Acepto aparecer como punto" : "Quiero aparecer en la Red"}</button>
            )}
          </form>
          <a href="/red" className="mt-2 block text-center text-xs font-bold text-white/90 underline">Ver la Red de negocios</a>
        </section>

        {/* Contacto */}
        <a href={waBenechito} target="_blank" rel="noopener" className="block rounded-2xl bg-[#25D366] p-3 text-center text-sm font-extrabold text-white active:scale-95">💬 Escribir a {marca}</a>

        <p className="pt-2 text-center text-[11px] text-choco-2">Hecho a lo Benechito ♥ · Tu portal personal</p>
      </div>
    </div>
  );
}
