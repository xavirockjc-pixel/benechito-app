import { fotoProducto } from "@/lib/dominio/fotos-producto";

/* Piezas de las pantallas de Bodega, con el mismo estilo de la Caja (local.css). */

export const n0 = (n: number) => n.toLocaleString("es-CL");

/** La foto chica de una fila. */
export function Foto({ nombre, url }: { nombre: string; url?: string | null }) {
  const f = fotoProducto(nombre, url);
  return (
    <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-[13px]" style={{ background: f?.fondo ?? "#d6ecfb" }}>
      {f
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={f.src} alt="" loading="lazy" className={f.recorte ? "h-11 w-auto object-contain" : "h-full w-full object-cover"} />
        : <span className="l-num text-xl text-[#0f5e9c]">{nombre.slice(0, 1)}</span>}
    </span>
  );
}

export function Listo({ children }: { children: React.ReactNode }) {
  return <p role="status" className="mb-4 rounded-2xl bg-[#125c30] px-4 py-3 text-center font-bold text-white">{children}</p>;
}
export function Alerta({ children }: { children: React.ReactNode }) {
  return <div role="alert" className="rounded-2xl bg-[#ffe2bd] px-4 py-3 font-bold text-[#5a3000]">{children}</div>;
}
export function Equis() {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>;
}

/** Menos, el número y más. Vacío vale cero. */
export function Contador({ nombre, valor, cambiar, paso = 1, max }: { nombre: string; valor: number; cambiar: (n: number) => void; paso?: number; max?: number }) {
  const poner = (n: number) => cambiar(Math.max(0, Math.min(max ?? 1_000_000, Math.floor(n) || 0)));
  return (
    <span className="flex items-center gap-2">
      <button type="button" aria-label={`Menos ${nombre}`} onClick={() => poner(valor - paso)} className="l-op w-12 px-0 text-xl">−</button>
      <input type="text" inputMode="numeric" aria-label={`Cantidad de ${nombre}`} value={valor || ""} placeholder="0" onFocus={(e) => e.target.select()}
        onChange={(e) => poner(Number(e.target.value.replace(/\D/g, "")))} className="l-in !w-[76px] !px-1 text-center" />
      <button type="button" aria-label={`Más ${nombre}`} onClick={() => poner(valor + paso)} className="l-op w-12 px-0 text-xl">+</button>
    </span>
  );
}
