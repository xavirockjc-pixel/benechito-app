import type { ProdCuadre } from "@/lib/dominio/cuadrar-dia-datos";
import { interpretarVenta } from "@/lib/dominio/voz-local";

const FMT = new Intl.DateTimeFormat("es-CL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Santiago" });
export const horaDe = (iso: string) => FMT.format(new Date(iso));

/** Lo que se entiende de una nota, sin las dudas. */
export const leerNota = (productos: ProdCuadre[]) => (t: string) => interpretarVenta(t, productos).lineas.map((l) => ({ id: l.id, n: l.n })).filter((l) => l.n > 0);
export function precioDe(p: Pick<ProdCuadre, "escalera"> | undefined, n: number): number {
  return p && n > 0 ? ((p.escalera.filter((e) => n >= e.desde).at(-1) ?? p.escalera[0])?.precio ?? 0) * n : 0;
}
/** "2 Tú y Yo y 1 Granizado" */
export function decir(xs: { id: string; n: number }[], productos: ProdCuadre[]): string {
  const t = xs.map((x) => `${x.n} ${productos.find((p) => p.id === x.id)?.nombre ?? "producto"}`);
  return t.length < 2 ? t.join("") : `${t.slice(0, -1).join(", ")} y ${t.at(-1)}`;
}

export function Foto({ p, chica = false }: { p?: ProdCuadre; chica?: boolean }) {
  const f = p?.foto;
  return (
    <span className={`${chica ? "h-10 w-10" : "h-12 w-12"} grid shrink-0 place-items-center overflow-hidden rounded-xl`} style={{ background: f?.fondo ?? "#d6ecfb" }}>
      {f
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={f.src} alt="" className={f.recorte ? "h-[90%] w-[90%] object-contain" : "h-full w-full object-cover"} />
        : <span className="l-num text-lg text-[#0f5e9c]">{p?.nombre.slice(0, 1) ?? "?"}</span>}
    </span>
  );
}
