"use client";
import { useMemo, useState } from "react";

type Socio = { id: string; nombre: string; comuna: string; direccion: string | null; lat: number | null; lng: number | null };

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

export default function ListaRed({ socios }: { socios: Socio[] }) {
  const [yo, setYo] = useState<{ lat: number; lng: number } | null>(null);
  const [estado, setEstado] = useState<"" | "buscando" | "error">("");
  const [comuna, setComuna] = useState("");

  const comunas = useMemo(() => [...new Set(socios.map((s) => s.comuna))].sort(), [socios]);
  const vista = useMemo(() => {
    const base = comuna ? socios.filter((s) => s.comuna === comuna) : socios;
    if (!yo) return base.map((s) => ({ ...s, dist: null as number | null }));
    return base
      .map((s) => ({ ...s, dist: s.lat != null && s.lng != null ? km(yo, { lat: s.lat, lng: s.lng }) : null }))
      .sort((a, b) => (a.dist ?? 1e9) - (b.dist ?? 1e9));
  }, [socios, yo, comuna]);

  const cercaDeMi = () => {
    if (!navigator.geolocation) return setEstado("error");
    setEstado("buscando");
    navigator.geolocation.getCurrentPosition(
      (p) => { setYo({ lat: p.coords.latitude, lng: p.coords.longitude }); setEstado(""); },
      () => setEstado("error"),
      { timeout: 10000 },
    );
  };

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-crema-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={cercaDeMi} className="flex-1 rounded-xl bg-naranja py-2.5 text-sm font-extrabold text-white active:scale-95">
          {estado === "buscando" ? "Buscando…" : "📍 Cerca de mí"}
        </button>
        <select value={comuna} onChange={(e) => setComuna(e.target.value)} className="flex-1 rounded-xl border border-crema-2 bg-white px-3 py-2.5 text-sm">
          <option value="">Todas las comunas</option>
          {comunas.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      {estado === "error" && <p className="mt-2 text-xs text-rojo">No pudimos ver tu ubicación. Elige tu comuna en la lista.</p>}

      {socios.length === 0 ? (
        <p className="mt-4 text-center text-sm text-choco-2">Pronto verás aquí los negocios socios de Benechito. 🍦</p>
      ) : (
        <div className="mt-3 divide-y divide-crema-2">
          {vista.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-bold leading-tight text-tinta">🏪 {s.nombre}</p>
                <p className="text-xs text-choco-2">{s.direccion ? `${s.direccion} · ` : ""}{s.comuna}{s.dist != null ? ` · a ${s.dist < 1 ? `${Math.round(s.dist * 1000)} m` : `${s.dist.toFixed(1)} km`}` : ""}</p>
              </div>
              <a href={mapa(s)} target="_blank" rel="noopener noreferrer" className="shrink-0 rounded-full bg-azul px-3 py-1.5 text-xs font-bold text-white">Cómo llegar</a>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
