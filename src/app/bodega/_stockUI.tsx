"use client";

import { useRef, useState, useTransition } from "react";
import { guardarFotoProducto } from "@/app/admin/productos/actions";

/** Icono (dibujito) según el producto, estilo Producción. */
export function iconoProducto(nombre: string): string {
  const n = nombre.toLowerCase();
  if (n.includes("tú y yo") || n.includes("tu y yo") || n.includes("tuyyo")) return "🍦";
  if (n.includes("paleta") && n.includes("agua")) return "🧊";
  if (n.includes("paleta")) return "🍡";
  if (n.includes("postre")) return "🍨";
  if (n.includes("copa") || n.includes("garza") || n.includes("vaso")) return "🥤";
  if (n.includes("balde") || n.includes("litro")) return "🪣";
  if (n.includes("trufa")) return "🍫";
  if (n.includes("cuchufl")) return "🥐";
  return "📦";
}

/** Sección mayor para agrupar: confitería/dulces (trufas, cuchuflí) o helados (el resto). */
export function seccionMayor(linea?: string | null, nombre?: string): "dulce" | "helado" {
  const s = `${linea ?? ""} ${nombre ?? ""}`.toLowerCase();
  if (s.includes("trufa") || s.includes("cuchufl")) return "dulce";
  return "helado";
}
export const SECCION_INFO: Record<string, { emoji: string; label: string }> = {
  helado: { emoji: "🍦", label: "Helados" },
  dulce: { emoji: "🍫", label: "Confitería y dulces" },
};

// Fondos pastel para que cada tarjeta se vea distinta (color estable por producto).
const PALETA = [
  { bg: "#eff6ff", br: "#bfdbfe" }, { bg: "#f0fdf4", br: "#bbf7d0" },
  { bg: "#fefce8", br: "#fde68a" }, { bg: "#faf5ff", br: "#e9d5ff" },
  { bg: "#fff7ed", br: "#fed7aa" }, { bg: "#f0fdfa", br: "#99f6e4" },
  { bg: "#fdf2f8", br: "#fbcfe8" }, { bg: "#fef2f2", br: "#fecaca" },
];
export function colorFondo(key: string): { bg: string; br: string } {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return PALETA[h % PALETA.length];
}

/** Dibujo (foto real si hay, si no el emoji) del producto, grande. */
export function DibujoProducto({ fotoUrl, nombre }: { fotoUrl?: string | null; nombre: string }) {
  if (fotoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={fotoUrl} alt={nombre} className="h-14 w-14 rounded-xl object-cover shadow-sm" />;
  }
  return <span className="grid h-14 w-14 place-items-center rounded-xl bg-white/70 text-3xl">{iconoProducto(nombre)}</span>;
}

/** Comprime una imagen a JPEG data URL (máx `max` px de lado). */
function comprimir(file: File, max = 600, calidad = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > height && width > max) { height = Math.round((height * max) / width); width = max; }
        else if (height > max) { width = Math.round((width * max) / height); height = max; }
        const canvas = document.createElement("canvas");
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("no canvas"));
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", calidad));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Botón de foto para una tarjeta de producto: saca con la cámara o elige de la
 * galería (en el celular el selector ofrece ambas), comprime y la guarda en el
 * producto. Solo para productos (los sabores no llevan foto).
 */
export function BotonFotoProducto({ productoId, nombre }: { productoId: string; nombre: string }) {
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [pending, startTransition] = useTransition();
  const [guardado, setGuardado] = useState(false);

  async function procesar(file: File) {
    const dataUrl = await comprimir(file);
    const fd = new FormData();
    fd.set("id", productoId);
    fd.set("fotoUrl", dataUrl);
    startTransition(async () => { await guardarFotoProducto(fd); setGuardado(true); setAbierto(false); });
  }

  return (
    <div className="relative">
      <button type="button" onClick={() => setAbierto((v) => !v)}
        className="rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-bold text-slate-600 shadow-sm active:scale-95">
        {pending ? "…" : guardado ? "✓ foto" : "📷 foto"}
      </button>
      {abierto && (
        <div className="absolute left-1/2 top-7 z-10 flex -translate-x-1/2 gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
          <button type="button" onClick={() => camRef.current?.click()} className="whitespace-nowrap rounded bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700">📷 Cámara</button>
          <button type="button" onClick={() => galRef.current?.click()} className="whitespace-nowrap rounded bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700">🖼️ Galería</button>
        </div>
      )}
      <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) procesar(f); e.target.value = ""; }} />
      <input ref={galRef} type="file" accept="image/*" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) procesar(f); e.target.value = ""; }} />
    </div>
  );
}
