import NuevoProducto from "./NuevoProducto";

export const dynamic = "force-dynamic";

export default async function NuevoProductoPage({ searchParams }: { searchParams: Promise<{ nombre?: string }> }) {
  const { nombre } = await searchParams;
  return <div><h1 className="mb-4">Producto nuevo</h1><NuevoProducto inicial={(nombre ?? "").slice(0, 80)} /></div>;
}
