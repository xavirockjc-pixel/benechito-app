import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const COOKIE = "benechito_session";
// Días que dura la sesión. Los tablets de producción y caja se usan a diario: con el
// uso se renueva sola (proxy.ts), así no quedan de pronto en la pantalla de entrar.
export const DIAS_SESION = 60;
const secret = new TextEncoder().encode(
  process.env.AUTH_SECRET ?? "benechito-dev-secret-cambiar"
);

export type SesionUsuario = {
  sub: string;
  email: string;
  nombre: string;
  rol: string;
};

/** Firma un token de sesión (válido 60 días; se renueva solo con el uso, ver proxy.ts). */
export async function firmarSesion(payload: SesionUsuario) {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${DIAS_SESION}d`)
    .sign(secret);
}

/** Verifica un token; devuelve el payload o null. Sirve en edge (middleware). */
export async function verificarSesion(
  token?: string
): Promise<SesionUsuario | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    return payload as unknown as SesionUsuario;
  } catch {
    return null;
  }
}

/** Guarda la cookie de sesión (httpOnly). */
export async function crearCookieSesion(token: string) {
  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * DIAS_SESION,
  });
}

/** Borra la cookie de sesión. */
export async function borrarCookieSesion() {
  const store = await cookies();
  store.delete(COOKIE);
}

/** Devuelve el usuario logueado (o null) leyendo la cookie. */
export async function usuarioActual(): Promise<SesionUsuario | null> {
  const store = await cookies();
  return verificarSesion(store.get(COOKIE)?.value);
}

export const NOMBRE_COOKIE = COOKIE;
