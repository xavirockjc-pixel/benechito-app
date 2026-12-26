"use client";

import { useEffect } from "react";

/**
 * Hace andar la máquina antigua también en un teléfono o computador nuevo. Ahí, si se llega tocando un
 * enlace (o al abrir la caja), el navegador no ejecuta el script de la página y los botones no hacían
 * nada. El script se cuida solo de partir una vez.
 */
export default function ArranquePOS({ script }: { script: string }) {
  useEffect(() => {
    const s = document.createElement("script");
    s.text = script;
    document.body.appendChild(s);
    s.remove();
  }, [script]);
  return null;
}
