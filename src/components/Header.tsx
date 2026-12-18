import Logo from "./Logo";

export default function Header() {
  return (
    <header data-cabecera className="cabecera sticky top-0 z-50 border-b border-white/40 bg-crema/80 backdrop-blur-xl">
      <div className="cabecera__fila mx-auto flex max-w-6xl items-center justify-between px-4 py-2.5 transition-all">
        <a href="#inicio" aria-label="Benechito inicio">
          <Logo className="h-10" />
        </a>
        <nav className="hidden items-center gap-6 text-sm font-bold text-tinta md:flex">
          <a href="/tienda" className="hover:text-azul transition">🛒 Tienda</a>
          <a href="/mayoristas" className="hover:text-azul transition">🏪 Por mayor</a>
          <a href="/portal" className="hover:text-azul transition">🤝 Socios</a>
          <a href="#helados" className="hover:text-azul transition">Helados</a>
          <a href="#dulces" className="hover:text-azul transition">Dulces</a>
          <a href="#promociones" className="hover:text-azul transition">Promos</a>
          <a href="#reparto" className="hover:text-azul transition">Reparto</a>
          <a href="#puntos" className="hover:text-azul transition">Puntos</a>
          <a href="#contacto" className="hover:text-azul transition">Contacto</a>
        </nav>
        <div className="flex items-center gap-2">
          <a
            href="/portal"
            className="rounded-full bg-white px-3 py-2 text-sm font-bold text-azul shadow-md ring-1 ring-azul/30 transition hover:bg-azul hover:text-white md:hidden"
          >
            🤝 Socios
          </a>
          <a
            href="/tienda"
            className="btn-luz rounded-full bg-azul px-4 py-2 text-sm font-bold text-white shadow-md transition hover:bg-azul-2 hover:shadow-lg"
          >
            🛒 Comprar
          </a>
          <a
            href="#contacto"
            className="hidden rounded-full bg-naranja px-4 py-2 text-sm font-bold text-white shadow-md transition hover:bg-naranja-2 hover:shadow-lg sm:inline-block"
          >
            Quiero un Punto
          </a>
        </div>
      </div>
    </header>
  );
}
