import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { medioPagoLabel } from "@/lib/dominio/ventas";
import { seccionDe, seccionPorId } from "@/lib/dominio/secciones-local";
import { nombreCorto } from "@/lib/dominio/compras-local-datos";
import CorregirVenta from "@/app/_shared/CorregirVenta";
import { abrirCaja, sesionAbierta, otrasCajasAbiertas } from "./actions";
import { quedoUltimoCierre } from "@/lib/dominio/caja-local";
import { turnoCajaVecinaHoy } from "@/lib/dominio/caja-vecina-hoy";
import AbrirCajaVecinaForm from "./vecina/AbrirCajaVecinaForm";
import { pagoDelTurno } from "@/lib/dominio/caja-turno";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { ESCALONES_LOCAL } from "@/lib/dominio/precios";
import { promosQueAlcanzan } from "@/lib/dominio/venta-local";
import { fotoDeCaja, fotoProducto } from "@/lib/dominio/fotos-producto";
import CajaPOS from "./CajaPOS";
import AbrirCajaEfectivo from "./AbrirCajaEfectivo";
import MovCajaLocalForm from "./MovCajaLocalForm";
import RetirosDepto from "@/app/_shared/RetirosDepto";

export const dynamic = "force-dynamic";

export default async function CajaPage({ searchParams }: { searchParams?: Promise<{ error?: string; seccion?: string; nuevo?: string; ya?: string; vendido?: string }> }) {
  const sp = (await searchParams) ?? {};
  const sesion = await sesionAbierta();

  // Sin caja abierta → flujo guiado de apertura: 1) Caja Vecina, 2) Caja del local.
  if (!sesion) {
    // Caja Vecina lista si su turno está abierto o si hoy ya se abrió.
    const [turnoCV, quedo] = await Promise.all([turnoCajaVecinaHoy(), quedoUltimoCierre()]);
    const vecinaAbierta = turnoCV.abiertaAhora || turnoCV.aperturaHoy;
    const quedoFecha = quedo?.fecha ? new Date(quedo.fecha).toLocaleDateString("es-CL", { weekday: "long", day: "2-digit", month: "long" }) : null;

    return (
      <div className="mx-auto max-w-sm">
        <h1>Abrir el día</h1>

        <div className="l-carta mt-4">
          <h2 className="flex items-center gap-2.5 text-lg"><Paso n={1} listo={vecinaAbierta} />Caja Vecina</h2>
          {!vecinaAbierta && (turnoCV.quedo
            ? <AbrirCajaVecinaForm quedo={{ ...turnoCV.quedo, fecha: turnoCV.quedo.fecha.toLocaleDateString("es-CL", { weekday: "long", day: "2-digit", month: "long" }) }} />
            : <Link href="/caja/vecina" className="l-b mt-3">Abrir Caja Vecina</Link>)}
        </div>

        <div className="l-carta mt-3">
          <h2 className="flex items-center gap-2.5 text-lg"><Paso n={2} />Caja del local</h2>
          <p className="mt-1 text-slate-500">Cuenta el efectivo que hay en la caja.</p>
          <form action={abrirCaja} className="mt-3">
            <AbrirCajaEfectivo quedo={quedo ? { monto: quedo.monto, exacto: quedo.exacto, fecha: quedoFecha } : null} />
            <BotonEnviar className="l-b mt-4" enviando="Abriendo…">
              Abrir caja del local
            </BotonEnviar>
          </form>
        </div>

        <Link href="/caja/llego" className="mt-4 block py-2 text-center font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Llegó mercadería</Link>
      </div>
    );
  }

  // Caja abierta → resumen + POS.
  const salaUbic = (await prisma.ubicacion.findFirst({ where: { tipo: "sala" } })) ?? (await prisma.ubicacion.findFirst());

  const [prods, precios, stockSala, ventas, clientes, movsCaja, nOtrasAbiertas] = await Promise.all([
    // Catálogo del LOCAL: todo lo activo salvo los productos de la sección ruta (del vendedor)
    // y las promos que en la página siguen como "Pronto".
    prisma.producto.findMany({ where: { activo: true, ocultoCaja: false, seccion: { not: "ruta" }, NOT: { seccion: "promo", tiendaPronto: true } }, orderBy: { nombre: "asc" } }),
    prisma.precioProducto.findMany({ include: { lista: { select: { canal: true } } } }),
    salaUbic ? prisma.stock.findMany({ where: { ubicacionId: salaUbic.id } }) : Promise.resolve([]),
    prisma.venta.findMany({
      where: { sesionCajaId: sesion.id },
      include: { pagos: true, negocio: { select: { nombreNegocio: true } }, items: { include: { producto: { select: { id: true, fotoUrl: true, fotoCaja: true, nombre: true } } } } },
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
      nombre: promo ? p.nombre : nombreCorto(p.nombre, p.formato),
      formato: p.formato,
      promo,
      seccion: seccionDe(p),
      escalera: promo && escalera.length === 0 ? escaleraPromo(p.id) : escalera,
      // De una promo se muestra cuántas alcanzan con lo que trae.
      stock: promosQueAlcanzan(p.componentesPromo, stockPorSku) ?? stockDe.get(p.id) ?? 0,
      fotoUrl: fotoDeCaja(p),
    };
  });
  // Primero lo que más se ha vendido hoy, después lo que hay en stock.
  const vendidoHoy = new Map<string, number>();
  for (const v of ventas) for (const it of v.items) if (it.productoId) vendidoHoy.set(it.productoId, (vendidoHoy.get(it.productoId) ?? 0) + it.cantidad);
  productos.sort((a, b) => (vendidoHoy.get(b.id) ?? 0) - (vendidoHoy.get(a.id) ?? 0) || Number(b.stock > 0) - Number(a.stock > 0) || a.nombre.localeCompare(b.nombre, "es"));

  // Venta recién cobrada: se confirma aquí mismo, sin pasar por otra pantalla.
  const recien = sp.vendido ? ventas.find((v) => v.id === sp.vendido) : undefined;
  const nuevo = productos.find((p) => p.id === (sp.nuevo ?? sp.ya));

  const totalVendido = ventas.reduce((s, v) => s + Number(v.total), 0);
  const nVentas = ventas.length;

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
      const row = porProducto.get(key) ?? { nombre: nombreLimpio, fotoUrl: it.producto ? fotoDeCaja(it.producto) : null, cantidad: 0, total: 0, precios: new Set<number>() };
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
    <div className="space-y-6">
      {nOtrasAbiertas > 0 && <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 font-bold text-red-800">Hay {nOtrasAbiertas === 1 ? "otra caja abierta" : `${nOtrasAbiertas} cajas más abiertas`}. Cierra esta y después la otra.</p>}
      {abiertaDiaAnterior && (
        <Link href="/caja/cierre" className="flex items-center justify-between gap-3 rounded-2xl bg-[#ffe2bd] px-4 py-3 font-bold text-[#5a3000]">
          <span>Esta caja quedó abierta el {diaApertura}</span><span className="shrink-0 font-extrabold underline">Cerrarla</span>
        </Link>
      )}

      <h1 className="sr-only">Nueva venta</h1>

      {nuevo && <p role="status" className="rounded-2xl bg-[#dff4e6] px-4 py-3 font-bold text-[#125c30]">{nuevo.nombre} {sp.nuevo ? "quedó en" : "ya estaba en"} {seccionPorId(nuevo.seccion)?.nombre}.</p>}

      <CajaPOS productos={productos} clientes={clientes} errorFactura={sp.error === "factura"} seccionInicial={sp.seccion ?? ""}
        vendido={recien?.id} aviso={recien ? `✓ Venta guardada: ${fmtCLP(Number(recien.total))} ${recien.pagos[0]?.medio === "otro" ? "con otro medio" : `en ${(medioPagoLabel[recien.pagos[0]?.medio ?? ""] ?? "efectivo").toLowerCase()}`}` : ""} />

      <RetirosDepto destino="local" acento="#1479c4" />

      {/* Lo del día: se ve el total, y el resto al abrir. */}
      <section className="l-carta">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="font-bold text-slate-500">Vendido hoy</p>
            <p className="l-num text-[34px] leading-none text-[#1479c4]">{fmtCLP(totalVendido)}</p>
          </div>
          <p className="font-bold text-slate-500">{nVentas} {nVentas === 1 ? "venta" : "ventas"}</p>
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-200 pt-3">
          {([["Efectivo", totEfectivo], ["Débito", totDebito], ["Transferencia", totTransfer]] as const).map(([l, v]) => (
            <div key={l}><dt className="text-sm text-slate-500">{l}</dt><dd className="l-num text-lg">{fmtCLP(v)}</dd></div>
          ))}
        </dl>
        {totOtros > 0 && <p className="mt-1 text-sm text-slate-500">Otros medios {fmtCLP(totOtros)}</p>}

        {productosVendidos.length > 0 && (
          <details className="l-mas mt-3 border-t border-slate-200 pt-3">
            <summary>Qué se vendió</summary>
            <ul className="mt-2 divide-y divide-slate-200">
              {productosVendidos.map((p, i) => (
                <li key={i} className="flex items-center gap-3 py-2">
                  <ProdFoto fotoUrl={p.fotoUrl} nombre={p.nombre} />
                  <span className="min-w-0 flex-1 truncate font-bold">{p.nombre}</span>
                  <span className="shrink-0 text-right"><b className="l-num block text-lg leading-tight">{p.cantidad}</b><span className="text-sm text-slate-500">{fmtCLP(p.total)}</span></span>
                </li>
              ))}
            </ul>
          </details>
        )}

        {ventas.length > 0 && (
          <details className="l-mas mt-3 border-t border-slate-200 pt-3">
            <summary>Ventas y comprobantes</summary>
            <ul className="mt-2 divide-y divide-slate-200">
              {ventas.slice(0, 40).map((v) => {
                const medio = v.pagos[0]?.medio ?? "";
                const cliente = v.negocio?.nombreNegocio !== "Consumidor Final" ? v.negocio?.nombreNegocio : null;
                const hora = new Date(v.fecha).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false });
                return (
                  <li key={v.id}>
                    <details>
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-3">
                        <span><b className="l-num text-lg">{fmtCLP(Number(v.total))}</b> <span className="text-sm text-slate-500">{[medioPagoLabel[medio] ?? medio, cliente].filter(Boolean).join(" · ")}</span></span>
                        <span className="shrink-0 text-sm text-slate-500">{hora}</span>
                      </summary>
                      <div className="pb-3">
                        <ul className="space-y-1.5">
                          {v.items.map((it) => (
                            <li key={it.id} className="flex items-center gap-2">
                              <ProdFoto fotoUrl={it.producto ? fotoDeCaja(it.producto) : null} nombre={it.producto?.nombre ?? it.nombre} small />
                              <span className="min-w-0 flex-1 truncate">{it.producto?.nombre ?? it.nombre}</span>
                              <span className="shrink-0 text-sm text-slate-500">{it.cantidad} × {fmtCLP(Number(it.precioUnit))}</span>
                            </li>
                          ))}
                        </ul>
                        <Link href={`/caja/comprobante/${v.id}`} className="mt-2 inline-block py-2 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Mandar el comprobante</Link>
                        <CorregirVenta ventaId={v.id} medioActual={medio} />
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
            <Link href="/admin/caja" className="mt-1 inline-block py-2 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Ver otros días</Link>
          </details>
        )}

        <details className="l-mas mt-3 border-t border-slate-200 pt-3">
          <summary>Fondo y movimientos de dinero</summary>
          <ul className="mt-2 divide-y divide-slate-200">
            <li className="flex justify-between gap-2 py-2"><span>Con lo que se abrió</span><b>{fmtCLP(Number(sesion.fondoInicial))}</b></li>
            {movsCaja.map((m) => (
              <li key={m.id} className="flex justify-between gap-2 py-2">
                <span className="min-w-0 truncate">{m.concepto}</span>
                <b className={`shrink-0 ${m.tipo === "ingreso" ? "text-emerald-700" : "text-rose-700"}`}>{m.tipo === "ingreso" ? "+" : "−"}{fmtCLP(Number(m.monto))}</b>
              </li>
            ))}
          </ul>
        </details>
        <Link href="/caja/cierre" className="l-g mt-4">Cerrar caja</Link>
      </section>

      <MovCajaLocalForm />
    </div>
  );
}

// Foto del producto: la que subieron o el recorte de la marca; si no hay, su inicial.
function ProdFoto({ fotoUrl, nombre, small }: { fotoUrl: string | null; nombre: string; small?: boolean }) {
  const size = small ? "h-9 w-9" : "h-12 w-12";
  const foto = fotoProducto(nombre, fotoUrl);
  return (
    <span className={`${size} grid shrink-0 place-items-center overflow-hidden rounded-xl`} style={{ background: foto?.fondo ?? "#d6ecfb" }}>
      {foto
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={foto.src} alt="" className={foto.recorte ? "h-[90%] w-[90%] object-contain" : "h-full w-full object-cover"} />
        : <span className="l-num text-[#0f5e9c]">{nombre.slice(0, 1)}</span>}
    </span>
  );
}

function Paso({ n, listo = false }: { n: number; listo?: boolean }) {
  return <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-white ${listo ? "bg-[#1c8a4a]" : "bg-[#1479c4]"}`}>{listo ? "✓" : n}</span>;
}
