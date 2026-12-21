import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify, SignJWT, type JWTPayload } from "jose";
import { puedeAccederAdmin, homeDe, ROLES_CAJA, ROLES_BODEGA, ROLES_PRODUCCION, ROLES_FULL } from "@/lib/dominio/permisos";

const secret = new TextEncoder().encode(
  process.env.AUTH_SECRET ?? "benechito-dev-secret-cambiar"
);

// Igual que DIAS_SESION en lib/auth.ts (aquí no se puede importar ese archivo).
const DIAS_SESION = 60;
const UN_DIA = 60 * 60 * 24;

/**
 * Sesión que se renueva sola: si la sesión es válida y se firmó hace más de un día,
 * se vuelve a firmar por otros DIAS_SESION días. Así un tablet que se usa a diario
 * (producción, caja) nunca queda de pronto en la pantalla de entrar.
 */
async function renovar(payload: JWTPayload): Promise<string | null> {
  const ahora = Math.floor(Date.now() / 1000);
  if (typeof payload.iat === "number" && ahora - payload.iat < UN_DIA) return null;
  const { sub, email, nombre, rol } = payload as Record<string, unknown>;
  return new SignJWT({ sub, email, nombre, rol })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${DIAS_SESION}d`)
    .sign(secret);
}

/**
 * Protege /admin/* y /vendedor/*: si no hay sesión válida, redirige a /login.
 * Separa por rol: los de terreno (vendedor/chofer) quedan en su app; y dentro
 * del panel cada rol solo entra a lo que le corresponde.
 */
export async function proxy(req: NextRequest) {
  const token = req.cookies.get("benechito_session")?.value;
  let rol: string | null = null;
  let nuevoToken: string | null = null;
  if (token) {
    try {
      const { payload } = await jwtVerify(token, secret);
      rol = typeof payload.rol === "string" ? payload.rol : "";
      nuevoToken = await renovar(payload).catch(() => null);
    } catch {
      rol = null;
    }
  }

  const res = decidir(req, rol);
  if (nuevoToken) {
    res.cookies.set("benechito_session", nuevoToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: UN_DIA * DIAS_SESION,
    });
  }
  return res;
}

/** A dónde va la persona según su sesión y su rol. */
function decidir(req: NextRequest, rol: string | null): NextResponse {
  // Sin sesión válida → login.
  if (rol === null) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  const path = req.nextUrl.pathname;
  const casa = homeDe(rol);

  if (path.startsWith("/admin")) {
    // Quien no es de administración → a su app (vendedor / caja).
    if (casa !== "/admin") return NextResponse.redirect(new URL(casa, req.url));
    // Rol acotado sin permiso para esta sección → al dashboard.
    if (!puedeAccederAdmin(rol, path)) {
      return NextResponse.redirect(new URL("/admin", req.url));
    }
  }

  // /caja: solo el cajero (y administración, para revisar). El resto, a su app.
  if (path.startsWith("/caja")) {
    if (!ROLES_CAJA.includes(rol) && !ROLES_FULL.includes(rol)) {
      return NextResponse.redirect(new URL(casa, req.url));
    }
  }

  // /bodega: solo bodega (y administración). El resto, a su app.
  if (path.startsWith("/bodega")) {
    if (!ROLES_BODEGA.includes(rol) && !ROLES_FULL.includes(rol)) {
      return NextResponse.redirect(new URL(casa, req.url));
    }
  }

  // /produccion: solo producción (y administración). El resto, a su app.
  if (path.startsWith("/produccion")) {
    if (!ROLES_PRODUCCION.includes(rol) && !ROLES_FULL.includes(rol)) {
      return NextResponse.redirect(new URL(casa, req.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/vendedor/:path*", "/caja/:path*", "/bodega/:path*", "/produccion/:path*"],
};
