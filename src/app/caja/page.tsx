import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { medioPagoLabel } from "@/lib/dominio/ventas";
import CorregirVenta from "@/app/_shared/CorregirVenta";
import { abrirCaja, sesionAbierta, otrasCajasAbiertas } from "./actions";
import { quedoUltimoCierre } from "@/lib/dominio/caja-local";
import { turnoCajaVecinaHoy } from "@/lib/dominio/caja-vecina-hoy";
import { pagoDelTurno } from "@/lib/dominio/caja-turno";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { ESCALONES_LOCAL } from "@/lib/dominio/precios";
import { promosQueAlcanzan } from "@/lib/dominio/venta-local";
import CajaPOS from "./CajaPOS";
import AbrirCajaEfectivo from "./AbrirCajaEfectivo";
import MovCajaLocalForm from "./MovCajaLocalForm";
import RetirosDepto from "@/app/_shared/RetirosDepto";

export const dynamic = "force-dynamic";

export default async function CajaPage({ searchParams }: { searchParams?: Promise<{ error?: string }> }) {
  const sp = (await searchParams) ?? {};
  const sesion = await sesionAbierta();

  // Sin caja abierta → flujo guiado de apertura: 1) Caja Vecina, 2) Caja del local.
  if (!sesion) {
    // Caja Vecina lista si su turno está abierto (aunque venga de otro día) o si hoy ya se abrió.
    const [turnoCV, quedo] = await Promise.all([turnoCajaVecinaHoy(), quedoUltimoCierre()]);
    const vecinaAbierta = turnoCV.abiertaAhora || turnoCV.aperturaHoy;
    const quedoFecha = quedo?.fecha ? new Date(quedo.fecha).toLocaleDateString("es-CL", { weekday: "long", day: "2-digit", month: "long" }) : null;

    return (
      <div className="mx-auto max-w-sm">
        <h1 className="text-xl font-extrabold text-slate-900">Abrir el día</h1>
        <p className="mt-1 text-sm text-slate-500">Dos pasos sencillos para partir.</p>

        {/* Paso 1 — Caja Vecina */}
        <div className={`mt-4 rounded-2xl border p-4 shadow-sm ${vecinaAbierta ? "border-emerald-200 bg-emerald-50" : "border-violet-300 bg-violet-50"}`}>
          <p className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <span className={`grid h-6 w-6 place-items-center rounded-full text-xs text-white ${vecinaAbierta ? "bg-emerald-500" : "bg-violet-500"}`}>{vecinaAbierta ? "✓" : "1"}</span>
            🏧 Caja Vecina
          </p>
          {vecinaAbierta ? (
            <p className="mt-2 text-sm font-bold text-emerald-700">{turnoCV.abiertaDesdeAntes ? "La Caja Vecina quedó abierta de un día anterior: ciérrala en Caja Vecina." : "Ya abriste la Caja Vecina hoy. 👍"}</p>
          ) : (
            <>
              <p className="mt-2 text-xs text-slate-600">Primero abre la Caja Vecina: anota el <b>cupo disponible en la máquina</b> y el <b>efectivo que tienes para girar</b>, y saca la foto del cupo.</p>
              <Link href="/caja/vecina" className="mt-3 block rounded-xl bg-violet-600 py-3 text-center text-base font-extrabold text-white active:brightness-110">
                Abrir Caja Vecina →
              </Link>
            </>
          )}
        </div>

        {/* Paso 2 — Caja del local */}
        <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-[#1479c4] text-xs text-white">2</span>
            🧾 Caja del local
          </p>
          <p className="mt-2 text-xs text-slate-600">Confirma el <b>efectivo que quedó en la caja</b> al último cierre (el efectivo de cambio con el que partes). Si después agregas o sacas plata, regístralo como movimiento.</p>
          <form action={abrirCaja} className="mt-3">
            <AbrirCajaEfectivo quedo={quedo ? { monto: quedo.monto, exacto: quedo.exacto, fecha: quedoFecha } : null} />
            <BotonEnviar className="mt-4 w-full rounded-xl bg-[#1479c4] py-3 text-base font-extrabold text-white shadow-sm active:brightness-110 disabled:opacity-60" enviando="Abriendo…">
              Abrir caja del local
            </BotonEnviar>
          </form>
          {!vecinaAbierta && <p className="mt-2 text-center text-[11px] text-amber-600">💡 Mejor abre primero la Caja Vecina (paso 1).</p>}
        </div>

        <Link href="/caja/llego" className="mt-3 block rounded-xl border border-slate-300 bg-white py-2.5 text-center text-sm font-bold text-slate-700 active:bg-slate-50">
          📦 Llegó mercadería
        </Link>
      </div>
    );
  }

  // Caja abierta → resumen + POS.
  const salaUbic = (await prisma.ubicacion.findFirst({ where: { tipo: "sala" } })) ?? (await prisma.ubicacion.findFirst());

  const [prods, precios, stockSala, ventas, clientes, movsCaja, nOtrasAbiertas] = await Promise.all([
    // Catálogo del LOCAL: todo lo activo salvo los productos de la sección ruta (del vendedor)
    // y las promos que en la página siguen como "Pronto".
    prisma.producto.findMany({ where: { activo: true, seccion: { not: "ruta" }, NOT: { seccion: "promo", tiendaPronto: true } }, orderBy: { nombre: "asc" } }),
    prisma.precioProducto.findMany({ include: { lista: { select: { canal: true } } } }),
    salaUbic ? prisma.stock.findMany({ where: { ubicacionId: salaUbic.id } }) : Promise.resolve([]),
    prisma.venta.findMany({
      where: { sesionCajaId: sesion.id },
      include: { pagos: true, negocio: { select: { nombreNegocio: true } }, items: { include: { producto: { select: { fotoUrl: true, nombre: true } } } } },
      orderBy: { fecha: "desc" },
    }),
    prisma.negocio.findMany({
      where: { nombreNegocio: { not: "Consumidor Final" } },
      select: { id: true, nombreNegocio: true, comuna: true, rut: true },
      orderBy: { nombreNegocio: "asc" },
    }),
    prisma.movimientoCaja.findMany({ where: { sesionCajaId: sesion.id }, orderBy: { fecha: "desc" } }),
    otrasCajasAbiertas(sesion.id),
  ]);

  // Precio neto por producto → canal → { base (cantMin 1) y tramos por volumen }.
  type Escalon = { desde: number; precio: number };
  const porCanal: Record<string, Record<string, { base?: number; tramos: Escalon[] }>> = {};
  for (const p of precios) {
    const canal = p.lista.canal;
    const m = (porCanal[p.productoId] ??= {});
    const e = (m[canal] ??= { tramos: [] });
    const neto = Number(p.precio) - Number(p.descuento ?? 0);
    if (p.cantidadMinima <= 1) e.base = neto;
    else e.tramos.push({ desde: p.cantidadMinima, precio: neto });
  }

  // Escalera del LOCAL por cantidad: unitario/minorista/mayorista + tramos por volumen (lista Sala).
  const escaleraLocal = (pid: string): { desde: number; precio: number; label: string }[] => {
    const canales = porCanal[pid] ?? {};
    const escalones: { desde: number; precio: number; label: string }[] = [];
    for (const esc of ESCALONES_LOCAL) {
      const base = canales[esc.perfil]?.base;
      if (base != null) escalones.push({ desde: esc.desde, precio: base, label: esc.label });
    }
    for (const t of canales.sala?.tramos ?? []) escalones.push({ desde: t.desde, precio: t.precio, label: `Por ${t.desde}` });
    return escalones.sort((a, b) => a.desde - b.desde || b.precio - a.precio);
  };

  // Las promos tienen precio solo en la lista de la página (web): el local cobra el mismo.
  const escaleraPromo = (pid: string) => {
    const web = porCanal[pid]?.web;
    return web?.base != null ? [{ desde: 1, precio: web.base, label: "Precio de la página" }] : [];
  };

  const stockDe = new Map(stockSala.map((s) => [s.productoId, s.cantidad]));
  const stockPorSku = new Map(prods.flatMap((p) => (p.sku ? [[p.sku, stockDe.get(p.id) ?? 0] as const] : [])));

  const productos = prods.map((p) => {
    const promo = p.seccion === "promo";
    const escalera = escaleraLocal(p.id);
    return {
      id: p.id,
      nombre: p.nombre,
      formato: p.formato,
      promo,
      escalera: promo && escalera.length === 0 ? escaleraPromo(p.id) : escalera,
      // De una promo se muestra cuántas alcanzan con lo que trae.
      stock: promosQueAlcanzan(p.componentesPromo, stockPorSku) ?? stockDe.get(p.id) ?? 0,
    };
  });

  const totalVendido = ventas.reduce((s, v) => s + Number(v.total), 0);
  const nVentas = ventas.length;
  const conFoto = prods.filter((p) => p.fotoUrl).length;

  // Totales por medio de pago (lo que se va sumando solo): efectivo / transferencia / débito / otros.
  // Solo la plata que entró en ESTE turno (un fiado pagado otro día no es de este cajón).
  const porMedio: Record<string, number> = {};
  for (const v of ventas) {
    for (const p of v.pagos) {
      if (!pagoDelTurno(p, sesion)) continue;
      porMedio[p.medio] = (porMedio[p.medio] ?? 0) + Number(p.monto);
    }
  }
  const totEfectivo = porMedio.efectivo ?? 0;
  const totTransfer = porMedio.transferencia ?? 0;
  const totDebito = porMedio.debito ?? 0;
  const totOtros = Object.entries(porMedio).reduce((s, [m, n]) => (m === "efectivo" || m === "transferencia" || m === "debito" ? s : s + n), 0);

  // Vendido por producto (hoy): cuántas unidades y a qué precio (puede haber distintos valores).
  type ProdVendido = { nombre: string; fotoUrl: string | null; cantidad: number; total: number; precios: Set<number> };
  const porProducto = new Map<string, ProdVendido>();
  for (const v of ventas) {
    for (const it of v.items) {
      const key = it.productoId ?? it.nombre;
      const nombreLimpio = it.producto?.nombre ?? it.nombre;
      const row = porProducto.get(key) ?? { nombre: nombreLimpio, fotoUrl: it.producto?.fotoUrl ?? null, cantidad: 0, total: 0, precios: new Set<number>() };
      row.cantidad += it.cantidad;
      row.total += it.cantidad * Number(it.precioUnit);
      row.precios.add(Number(it.precioUnit));
      porProducto.set(key, row);
    }
  }
  const productosVendidos = [...porProducto.values()].sort((a, b) => b.cantidad - a.cantidad);

  // ¿La caja quedó abierta de un día anterior? (para no arrastrar el día pasado)
  const hoy0 = new Date(); hoy0.setHours(0, 0, 0, 0);
  const abiertaDiaAnterior = new Date(sesion.fechaApertura) < hoy0;
  const diaApertura = new Date(sesion.fechaApertura).toLocaleDateString("es-CL", { weekday: "long", day: "2-digit", month: "long" });

  return (
    <div>
      {nOtrasAbiertas > 0 && (
        <div className="mb-4 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm font-bold text-rose-800">
          ⚠️ Quedó {nOtrasAbiertas === 1 ? "otra caja abierta" : `${nOtrasAbiertas} cajas más abiertas`} (se abrió dos veces). Estás viendo la más antigua: ciérrala y después cierra la otra, para que los montos no se mezclen.
        </div>
      )}
      {abiertaDiaAnterior && (
        <div className="mb-4 flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-bold text-amber-800">⚠️ Esta caja quedó abierta desde el <span className="capitalize">{diaApertura}</span>. Ciérrala para empezar el día de hoy.</p>
          <Link href="/caja/cierre" className="shrink-0 rounded-lg bg-amber-600 px-4 py-2.5 text-center text-sm font-extrabold text-white active:brightness-110">🧾 Cerrar esa caja</Link>
        </div>
      )}

      {/* Resumen que se va sumando solo: total del día + cada medio por separado. */}
      <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Vendido hoy · {nVentas} {nVentas === 1 ? "venta" : "ventas"}</p>
            <p className="text-3xl font-extrabold text-[#1479c4]">{fmtCLP(totalVendido)}</p>
          </div>
          <div className="flex gap-2">
            <Link href="/caja/llego" aria-label="Llegó mercadería" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700 active:bg-slate-50">
              📦
            </Link>
            <Link href="/caja/cierre" className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-bold text-white active:brightness-110">
              🧾 Cerrar
            </Link>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <MedioStat emoji="💵" label="Efectivo" valor={fmtCLP(totEfectivo)} color="text-emerald-700" bg="bg-emerald-50" />
          <MedioStat emoji="📲" label="Transferencia" valor={fmtCLP(totTransfer)} color="text-sky-700" bg="bg-sky-50" />
          <MedioStat emoji="💳" label="Débito" valor={fmtCLP(totDebito)} color="text-violet-700" bg="bg-violet-50" />
        </div>
        {totOtros > 0 && (
          <p className="mt-2 text-center text-xs text-slate-500">+ otros medios: <b className="text-slate-700">{fmtCLP(totOtros)}</b></p>
        )}
        <p className="mt-2 text-center text-[11px] text-slate-400">Fondo de caja: {fmtCLP(Number(sesion.fondoInicial))}</p>
      </div>

      <CajaPOS productos={productos} clientes={clientes} errorFactura={sp.error === "factura"} />

      {/* Acceso fácil para ponerle foto a cada producto (se ven en el detalle de ventas). */}
      <Link href="/caja/fotos" className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 active:bg-slate-50">
        <span>📷 Fotos de productos <span className="font-normal text-slate-400">({conFoto}/{prods.length})</span></span>
        <span className="text-slate-400">→</span>
      </Link>

      {/* Vendido por producto (hoy): cuántas unidades y a qué precio, con su imagen. */}
      {productosVendidos.length > 0 && (
        <details open className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <summary className="cursor-pointer text-sm font-extrabold text-slate-900">📦 Vendido por producto (hoy) <span className="text-xs font-normal text-slate-400">({productosVendidos.length})</span></summary>
          <ul className="mt-3 space-y-2">
            {productosVendidos.map((p, i) => (
              <li key={i} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-2">
                <ProdFoto fotoUrl={p.fotoUrl} nombre={p.nombre} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900">{p.nombre}</p>
                  <p className="text-xs text-slate-500">
                    {[...p.precios].sort((a, b) => a - b).map((pr) => fmtCLP(pr)).join(" · ")}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-lg font-extrabold leading-none text-[#1479c4]">{p.cantidad}</p>
                  <p className="text-[11px] text-slate-400">{fmtCLP(p.total)}</p>
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}

      {/* Historial de ventas: desplegable, cada venta abre su detalle con imágenes. */}
      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-slate-900">🧾 Historial de ventas <span className="text-xs font-normal text-slate-400">({nVentas})</span></h2>
          <Link href="/admin/caja" className="shrink-0 rounded-lg bg-[#1479c4]/10 px-3 py-1.5 text-xs font-bold text-[#1479c4]">📅 Ver por día</Link>
        </div>
        {ventas.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Aún no hay ventas hoy.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {ventas.slice(0, 40).map((v) => {
              const medio = v.pagos[0]?.medio ?? "";
              const medioEmoji = medio === "efectivo" ? "💵" : medio === "transferencia" ? "📲" : medio === "debito" ? "💳" : "🧾";
              const hora = new Date(v.fecha).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
              return (
                <li key={v.id} className="rounded-xl border border-slate-100">
                  <details>
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-2.5">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="text-base">{medioEmoji}</span>
                        <span className="min-w-0">
                          <span className="font-bold text-slate-900">{fmtCLP(Number(v.total))}</span>
                          <span className="ml-1 text-xs text-slate-400">· {v.items.reduce((s, it) => s + it.cantidad, 0)} art.</span>
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-slate-400">{hora}</span>
                    </summary>
                    <div className="border-t border-slate-100 px-2.5 py-2">
                      {v.items.length === 0 ? (
                        <p className="text-xs text-slate-400">Sin detalle de productos.</p>
                      ) : (
                        <ul className="space-y-1.5">
                          {v.items.map((it) => (
                            <li key={it.id} className="flex items-center gap-2">
                              <ProdFoto fotoUrl={it.producto?.fotoUrl ?? null} nombre={it.producto?.nombre ?? it.nombre} small />
                              <span className="min-w-0 flex-1 truncate text-sm text-slate-700">{it.producto?.nombre ?? it.nombre}</span>
                              <span className="shrink-0 text-xs text-slate-500">{it.cantidad} × {fmtCLP(Number(it.precioUnit))}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      <p className="mt-1.5 text-xs text-slate-400">
                        {medioPagoLabel[medio] ?? medio} · {v.negocio?.nombreNegocio && v.negocio.nombreNegocio !== "Consumidor Final" ? v.negocio.nombreNegocio : "Mostrador"}
                      </p>
                      <CorregirVenta ventaId={v.id} medioActual={medio} />
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}

        {movsCaja.length > 0 && (
          <details className="mt-3 border-t border-slate-100 pt-2">
            <summary className="cursor-pointer text-xs font-bold text-slate-600">💵 Movimientos de dinero de hoy ({movsCaja.length})</summary>
            <ul className="mt-1 divide-y divide-slate-100 text-sm">
              {movsCaja.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span className="min-w-0 truncate text-slate-700">{m.tipo === "ingreso" ? "➕" : "➖"} {m.concepto}</span>
                  <span className={`shrink-0 font-bold ${m.tipo === "ingreso" ? "text-emerald-600" : "text-rose-600"}`}>{m.tipo === "ingreso" ? "+" : "−"}{fmtCLP(Number(m.monto))}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        <p className="mt-2 text-[11px] text-slate-400">¿Hubo un error en una venta? Ábrela y toca <b>✏️ Corregir</b> (anular o cambiar el medio) con la clave del dueño.</p>
      </section>

      <div className="mt-4"><MovCajaLocalForm /></div>

      <RetirosDepto destino="local" acento="#1479c4" />
    </div>
  );
}

function MedioStat({ emoji, label, valor, color, bg }: { emoji: string; label: string; valor: string; color: string; bg: string }) {
  return (
    <div className={`rounded-xl ${bg} px-2 py-2 text-center`}>
      <p className="text-[11px] font-bold text-slate-500">{emoji} {label}</p>
      <p className={`mt-0.5 text-sm font-extrabold ${color}`}>{valor}</p>
    </div>
  );
}

// Imagen del producto si existe; si no, un emoji de helado como marcador.
function ProdFoto({ fotoUrl, nombre, small }: { fotoUrl: string | null; nombre: string; small?: boolean }) {
  const size = small ? "h-8 w-8" : "h-11 w-11";
  if (fotoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={fotoUrl} alt={nombre} className={`${size} shrink-0 rounded-lg object-cover`} />;
  }
  return <span className={`${size} grid shrink-0 place-items-center rounded-lg bg-slate-100 text-lg`}>🍦</span>;
}
