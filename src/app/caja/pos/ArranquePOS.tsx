"use client";

import { useEffect } from "react";

const MARCA = "posxRecarga";

/**
 * Hace andar la máquina antigua también en un teléfono o computador nuevo. Ahí, si se llega tocando un
 * enlace (o al abrir la caja), la pantalla la arma el navegador: no ejecuta el script y el formulario
 * viene sin lo que el servidor necesita para guardar la venta. Se carga de nuevo, entera, y queda lista.
 */
export default function ArranquePOS({ script }: { script: string }) {
  useEffect(() => {
    if (!document.querySelector('#posxForm input[name^="$ACTION"]')) {
      let antes = Date.now(); // sin memoria no se sabe si ya se recargó: no se insiste
      try { antes = Number(sessionStorage.getItem(MARCA)) || 0; sessionStorage.setItem(MARCA, String(Date.now())); } catch { /* sigue abajo */ }
      if (Date.now() - antes > 5000) { window.location.reload(); return; }
    }
    // El script se cuida solo de partir una vez.
    const s = document.createElement("script");
    s.text = script;
    document.body.appendChild(s);
    s.remove();
  }, [script]);
  return null;
}
