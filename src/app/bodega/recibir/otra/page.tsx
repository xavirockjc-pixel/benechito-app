import Link from "next/link";
import { ubicacionBodegaId } from "@/lib/dominio/ubicaciones";
import SacarBodega from "../../SacarBodega";
import { cosasDeBodega } from "../../cosas";

export const dynamic = "force-dynamic";

/** Algo que entró a bodega sin pasar por Producción: una compra o algo que volvió. */
export default async function OtraEntradaPage() {
  const bodegaId = await ubicacionBodegaId();
  return (
    <div>
      <Link href="/bodega/recibir" className="font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Volver</Link>
      <h1 className="mb-1 mt-2">Anotar otra cosa</h1>
      <p className="mb-4 text-slate-500">Lo que entró sin venir de Producción.</p>
      <SacarBodega cosas={bodegaId ? await cosasDeBodega(bodegaId, true) : []} entra />
    </div>
  );
}
