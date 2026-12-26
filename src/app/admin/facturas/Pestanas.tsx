import Link from "next/link";

export default function Pestanas({ activa }: { activa: "facturas" | "mes" }) {
  return (
    <nav aria-label="Facturas" className="flex gap-2">
      {([["facturas", "/admin/facturas", "Facturas"], ["mes", "/admin/facturas/mes", "Cuenta del mes"]] as const).map(([id, href, t]) => (
        <Link key={id} href={href} aria-current={activa === id ? "page" : undefined} className={`l-sec grid place-items-center ${activa === id ? "!border-[#1479c4] !bg-[#1479c4] !text-white" : ""}`}>{t}</Link>
      ))}
    </nav>
  );
}
