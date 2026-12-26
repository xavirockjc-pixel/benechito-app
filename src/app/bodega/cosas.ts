import { productosBodega, saboresBodega } from "@/lib/dominio/bodega-datos";
import { BOLSA } from "@/lib/dominio/bodega-familias";
import type { Cosa } from "./Elegir";

/** Lo que se puede sacar o anotar: productos en su medida y los helados de un solo sabor. */
export async function cosasDeBodega(bodegaId: string, todosLosSabores = false): Promise<Cosa[]> {
  const [ps, { grupos }] = await Promise.all([productosBodega(bodegaId), saboresBodega(bodegaId)]);
  const uno = (n: string) => n.replace("Paletas", "Paleta");
  return [
    ...ps.map((p): Cosa => ({
      clave: `p:${p.id}`, clase: "p", id: p.id, nombre: p.nombre, dictado: p.nombre.replace(", pack de 16", ""), seccion: p.seccion, quedan: p.cantidad, porPack: p.porPack, paso: 1, fotoNombre: p.nombre, fotoUrl: p.fotoUrl,
    })),
    ...grupos.flatMap((g) => g.sabores.filter((s) => todosLosSabores || s.cantidad > 0).map((s): Cosa => ({
      clave: `s:${s.id}`, clase: "s", id: s.id, nombre: s.nombre, sub: g.nombre, dictado: `${uno(g.nombre)} ${s.nombre}`, seccion: "sabor", quedan: s.cantidad, porPack: null, paso: BOLSA, fotoNombre: uno(g.nombre), fotoUrl: g.fotoUrl,
    }))),
  ];
}
