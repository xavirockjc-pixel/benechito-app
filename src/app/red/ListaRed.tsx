"use client";
import { useMemo, useState } from "react";

export type Socio = {
  id: string;
  nombre: string;
  comuna: string;
  direccion: string | null;
  lat: number | null;
  lng: number | null;
  punto: boolean; // Punto de distribución: vende a negocios que llevan poco
  whatsapp: string | null; // solo de los puntos de distribución (aceptaron aparecer con su WhatsApp)
};

/** Distancia aproximada en km entre dos puntos. */
function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (x: number) => (x * Math.PI) / 180;
  const d = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(d));
}

function mapa(s: Socio) {
  const q = s.lat != null && s.lng != null ? `${s.lat},${s.lng}` : `${s.nombre} ${s.direccion ?? ""} ${s.comuna}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

const distTxt = (d: number) => (d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`);

export default function ListaRed({ socios, inicio = "" }: { socios: Socio[]; inicio?: "" | "puntos" }) {
  const [yo, setYo] = useState<{ lat: number; lng: number } | null>(null);
  const [estado, setEstado] = useState<"" | "buscando" | "error">("");
  const [comuna, setComuna] = useState("");
  const hayPuntos = socios.some((s) => s.punto);
  const [busco, setBusco] = useState<"" | "puntos">(hayPuntos ? inicio : "");

  const comunas = useMemo(() => [...new Set(socios.map((s) => s.comuna))].sort(), [socios]);
  const vista = useMemo(() => {
    let base = comuna ? socios.filter((s) => s.comuna === comuna) : socios;
    if (busco === "puntos") base = base.filter((s) => s.punto);
    if (!yo) return base.map((s) => ({ ...s, dist: null as number | null }));
    return base
      .map((s) => ({ ...s, dist: s.lat != null && s.lng != null ? km(yo, { lat: s.lat, lng: s.lng }) : null }))
      .sort((a, b) => (a.dist ?? 1e9) - (b.dist ?? 1e9));
  }, [socios, yo, comuna, busco]);

  const cercaDeMi = () => {
    if (!navigator.geolocation) return setEstado("error");
    setEstado("buscando");
    navigator.geolocation.getCurrentPosition(
      (p) => { setYo({ lat: p.coords.latitude, lng: p.coords.longitude }); setEstado(""); },
      () => setEstado("error"),
      { timeout: 10000 },
    );
  };

  const chip = (activo: boolean) =>
    `flex-1 rounded-2xl border-2 px-3 py-2.5 text-left text-sm font-extrabold transition active:scale-95 ${
      activo ? "border-transparent bg-gradient-to-br from-azul to-[#0f5e9c] text-white shadow-md" : "border-crema-2 bg-white text-tinta"
    }`;

  return (
    <section className="rounded-3xl bg-white p-4 shadow-lg ring-1 ring-crema-2">
      {hayPuntos && (
        <div className="mb-3">
          <p className="mb-1.5 text-xs font-bold text-choco-2">¿Qué buscas?</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setBusco("")} className={chip(busco === "")}>
              🍦 Comprar helados
              <span className={`block text-[11px] font-semibold ${busco === "" ? "text-white/85" : "text-choco-2"}`}>Todos los negocios</span>
            </button>
            <button type="button" onClick={() => setBusco("puntos")} className={chip(busco === "puntos")}>
              📦 Tengo negocio y compro poco
              <span className={`block text-[11px] font-semibold ${busco === "puntos" ? "text-white/85" : "text-choco-2"}`}>Puntos de distribución</span>
            </button>
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={cercaDeMi} className="flex-1 rounded-xl bg-gradient-to-r from-naranja to-[#e2601e] py-2.5 text-sm font-extrabold text-white shadow-[0_3px_0_#b9520c] active:translate-y-0.5">
          {estado === "buscando" ? "Buscando…" : "📍 Cerca de mí"}
        </button>
        <select value={comuna} onChange={(e) => setComuna(e.target.value)} className="flex-1 rounded-xl border-2 border-crema-2 bg-white px-3 py-2.5 text-sm">
          <option value="">Todas las comunas</option>
          {comunas.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      {estado === "error" && <p className="mt-2 text-xs text-rojo">No pudimos ver tu ubicación. Elige tu comuna en la lista.</p>}

      {socios.length === 0 ? (
        <p className="mt-4 rounded-xl bg-crema p-4 text-center text-sm text-choco-2">Muy pronto verás aquí los negocios de la Red Benechito. 🍦</p>
      ) : vista.length === 0 ? (
        <p className="mt-4 rounded-xl bg-crema p-4 text-center text-sm text-choco-2">
          {busco === "puntos" ? "Todavía no hay un punto de distribución en esa comuna. Escríbenos y vemos cómo te llega." : "No hay negocios de la Red en esa comuna todavía."}
        </p>
      ) : (
        <div className="mt-3 space-y-2.5">
          {vista.map((s) => (
            <div key={s.id} className={`rounded-2xl p-3 ring-1 ${s.punto ? "bg-azul/5 ring-azul/25" : "bg-white ring-crema-2"}`}>
              <p className="font-bold leading-tight text-tinta">{s.punto ? "📦" : "🏪"} {s.nombre}</p>
              {s.punto && (
                <span className="mt-1 inline-block rounded-full bg-azul px-2.5 py-0.5 text-[11px] font-extrabold text-white">Punto de distribución</span>
              )}
              <p className="mt-1 text-xs text-choco-2">{s.direccion ? `${s.direccion} · ` : ""}{s.comuna}{s.dist != null ? ` · a ${distTxt(s.dist)}` : ""}</p>
              {s.punto && <p className="mt-0.5 text-[11px] text-choco-2">Vende a negocios en poca cantidad. Pregúntale por stock y precio.</p>}
              <div className="mt-2 flex gap-2">
                <a href={mapa(s)} target="_blank" rel="noopener noreferrer" className="flex-1 rounded-full bg-azul px-3 py-2 text-center text-xs font-bold text-white active:scale-95">Cómo llegar</a>
                {s.punto && s.whatsapp && (
                  <a href={`https://wa.me/${s.whatsapp}`} target="_blank" rel="noopener noreferrer" className="flex-1 rounded-full bg-[#25D366] px-3 py-2 text-center text-xs font-bold text-white active:scale-95">WhatsApp</a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
