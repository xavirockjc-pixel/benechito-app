import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { elegirDia, pedidoPorEnlace } from "@/lib/dominio/agendar-pedido";
import { abreEl, horaDe } from "@/lib/dominio/dias-pedido";
import { fechaEnPalabras, iso } from "@/lib/dominio/reparto-zona";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { whatsappLink } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Elige tu día · Benechito", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** El cliente elige qué día retira o recibe su pedido. Se llega solo con el enlace que se le mandó. */
export default async function ElegirMiDia({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> }) {
  const [{ token }, { error }] = await Promise.all([params, searchParams]);
  const p = await pedidoPorEnlace(token);
  async function elegir(fd: FormData) {
    "use server";
    const ok = await elegirDia(token, String(fd.get("fecha") ?? ""), String(fd.get("hora") ?? ""));
    redirect(`/pedido/${token}${ok ? "" : "?error=1"}`);
  }
  const horas = ["11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00"];
  return (
    <main className="min-h-screen bg-crema px-4 py-8 text-choco">
      <div className="mx-auto max-w-md">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/marca/logo-icono-caja.png" alt="Benechito" className="mx-auto h-16 w-16 rounded-2xl bg-white p-1" />
        {!p ? (
          <><h1 className="mt-4 text-center font-display text-2xl font-extrabold">Este enlace ya no sirve</h1><p className="mt-2 text-center">Escríbenos y vemos tu pedido.</p></>
        ) : (
          <>
            <h1 className="mt-4 text-center font-display text-2xl font-extrabold">{p.dia ? "Listo, quedó agendado" : `${p.nombre ? `${p.nombre}, ` : ""}¿qué día ${p.reparto ? "te lo llevamos" : "vienes a buscarlo"}?`}</h1>
            {p.dia ? (
              <p className="mt-3 rounded-2xl bg-[#dff4e6] px-4 py-4 text-center text-lg font-bold text-[#125c30]">{p.reparto ? `Te llevamos tu pedido el ${fechaEnPalabras(iso(p.dia))}.` : `Te esperamos el ${fechaEnPalabras(iso(p.dia))} a las ${horaDe(p.dia)} en ${p.lugar}.`}</p>
            ) : (
              <form action={elegir} className="mt-4">
                {error && <p role="alert" className="mb-3 rounded-2xl bg-red-50 px-4 py-3 font-bold text-red-800">Ese día u hora no se pudo. Elige otro.</p>}
                {!p.reparto && (
                  <label className="mb-3 flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 font-bold ring-1 ring-crema-2">¿A qué hora?
                    <select name="hora" defaultValue="12:00" className="rounded-xl border border-crema-2 bg-white px-3 py-2 font-bold">{horas.map((h) => <option key={h}>{h}</option>)}</select>
                  </label>
                )}
                <div className="grid gap-2">
                  {p.opciones.map((f) => <Dia key={f} f={f} hasta={p.reparto ? null : abreEl(f)?.hasta ?? null} />)}
                </div>
                {p.opciones.length === 0 && <p className="text-center">Ahora no hay días para elegir. Escríbenos y lo vemos.</p>}
              </form>
            )}
            <section className="mt-5 rounded-2xl bg-white p-4 ring-1 ring-crema-2">
              <p className="font-bold">Tu pedido</p>
              <ul className="mt-1">{p.items.map((it) => <li key={it.id}>{it.cantidad} {it.nombre}</li>)}</ul>
              {p.total > 0 && <p className="mt-2 font-bold">Total {fmtCLP(p.total)}</p>}
            </section>
          </>
        )}
        <a href={whatsappLink(p?.dia ? "Hola Benechito, necesito cambiar el día de mi pedido." : "Hola Benechito, te escribo por mi pedido.")} className="mt-5 block text-center font-bold underline">{p?.dia ? "Necesito cambiar el día" : "Ningún día me sirve, quiero escribirles"}</a>
      </div>
    </main>
  );
}

function Dia({ f, hasta }: { f: string; hasta: string | null }) {
  const t = fechaEnPalabras(f);
  return (
    <button type="submit" name="fecha" value={f} className="min-h-14 rounded-2xl bg-[#1479c4] px-4 text-left text-lg font-extrabold text-white">
      {t[0].toUpperCase() + t.slice(1)}{hasta && <span className="block text-sm font-semibold text-white/85">Abierto hasta las {hasta}</span>}
    </button>
  );
}
