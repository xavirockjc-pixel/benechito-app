import type { Prisma } from "@prisma/client";

/** Las promos creadas en la Caja: solo del local. Las de la página son otras y se cambian en el panel. */
export const ES_PROMO_LOCAL = { activo: true, seccion: "promo", soloLocal: true, publicarTienda: false } satisfies Prisma.ProductoWhereInput;
