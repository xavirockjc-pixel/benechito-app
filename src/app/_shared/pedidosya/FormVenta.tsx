import { randomUUID } from "node:crypto";
import { diaISO } from "@/lib/dominio/pedidosya";
import { productosPedidosYa } from "@/lib/dominio/pedidosya-datos";
import { anotarVentaPedidosYa } from "./actions";
import { PYA_CSS, PYA_SCRIPT } from "./estilos";
import Activar from "./Activar";

const ERRORES: Record<string, string> = {
  productos: "Falta poner qué se vendió.",
  total: "Falta el total que se cobró en PedidosYa.",
  fecha: "La fecha no puede ser después de hoy.",
  repetida: "Ese número de pedido ya está anotado. No se guardó de nuevo.",
};

/** Formulario para anotar una venta de PedidosYa (panel, caja y máquina del local). */
export default async function FormVenta({ volver, ok, error }: { volver: string; ok?: boolean; error?: string }) {
  const productos = await productosPedidosYa();
  // Primero lo que se publica en la página: es lo que más probablemente esté en PedidosYa.
  const orden = [...productos].sort((a, b) => Number(b.enTienda) - Number(a.enTienda) || a.nombre.localeCompare(b.nombre, "es"));
  const hoy = diaISO(new Date());
  const clave = randomUUID();

  return (
    <div className="pya">
      <style dangerouslySetInnerHTML={{ __html: PYA_CSS }} />
      {ok && <p className="pya-aviso pya-bien">✓ Venta de PedidosYa guardada</p>}
      {error && ERRORES[error] && <p className="pya-aviso pya-mal">{ERRORES[error]}</p>}

      {/* key: después de guardar parte un formulario limpio */}
      <form key={clave} action={anotarVentaPedidosYa} id="pyaForm">
        <input type="hidden" name="volver" value={volver} />
        <input type="hidden" name="clave" value={clave} />

        <input id="pyaBuscar" type="text" placeholder="Buscar producto…" aria-label="Buscar producto" autoComplete="off" />
        <div className="pya-prods">
          {orden.map((p) => (
            <div key={p.id} className="pya-prod" data-precio={p.precioPagina ?? 0} data-nombre={`${p.nombre} ${p.formato ?? ""}`}>
              <span className="pya-nom">{p.nombre}<small>{[p.formato, p.precioPagina ? `${p.precioPagina.toLocaleString("es-CL")} pesos` : null].filter(Boolean).join(" · ")}</small></span>
              <button type="button" className="pya-b" data-paso="-1" aria-label={`Quitar ${p.nombre}`}>−</button>
              <input className="pya-c" name={`c_${p.id}`} type="number" inputMode="numeric" min="0" step="1" placeholder="0" aria-label={`Cantidad de ${p.nombre}`} />
              <button type="button" className="pya-b" data-paso="1" aria-label={`Agregar ${p.nombre}`}>+</button>
            </div>
          ))}
        </div>

        <label htmlFor="pyaTotal">Total que se cobró en PedidosYa</label>
        <input id="pyaTotal" name="total" className="pya-total" type="text" inputMode="numeric" placeholder="0" autoComplete="off" required />
        <p className="pya-nota" id="pyaNota">Lo que sumaron tus productos en PedidosYa, sin contar el envío.</p>

        <div className="pya-fila">
          <div>
            <label htmlFor="pyaNumero">N° de pedido (si lo tienes)</label>
            <input id="pyaNumero" name="numero" type="text" autoComplete="off" />
          </div>
          <div>
            <label htmlFor="pyaFecha">Día</label>
            <input id="pyaFecha" name="fecha" type="date" defaultValue={hoy} max={hoy} />
          </div>
        </div>
        <details>
          <summary>Boleta</summary>
          <select name="tipoDocumento" defaultValue="boleta" aria-label="Boleta">
            <option value="boleta">Con boleta, como en la caja</option>
            <option value="sin_documento">La boleta se hizo por otro lado</option>
          </select>
        </details>
        <button type="submit" className="pya-ok">Guardar venta</button>
      </form>
      {/* El script corre solo en la máquina del local; Activar lo hace al navegar dentro de la app. */}
      <script dangerouslySetInnerHTML={{ __html: PYA_SCRIPT }} />
      <Activar marca={clave} />
    </div>
  );
}
