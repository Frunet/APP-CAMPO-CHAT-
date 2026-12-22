import { leerCajas } from "../lib/cajas";

export type CosechaEdicion = {
  id: string; cultivo: string; variedad: string | null; kg: string; cajas: string;
  original: { kg: number; cajas: number | null };
};

export function paraEditar(c: { id: string; cultivo: string; variedad: string | null; kg: number; cajas: number | null }): CosechaEdicion {
  return { ...c, kg: String(c.kg), cajas: String(c.cajas ?? ""), original: { kg: Number(c.kg), cajas: c.cajas } };
}

export function cambiosCantidad(c: CosechaEdicion) {
  const kg = Number(c.kg.replace(",", "."));
  const cajas = leerCajas(c.cajas);
  return { ...(kg !== c.original.kg && { kg }), ...(cajas !== c.original.cajas && { cajas }) };
}

export default function CantidadCosecha({ linea, cambiar }: {
  linea: CosechaEdicion; cambiar: (c: CosechaEdicion) => void;
}) {
  return <fieldset className="grid min-w-0 grid-cols-2 gap-2 text-sm">
    <legend className="font-bold">{linea.cultivo} {linea.variedad}</legend>
    <label>Kg<input className="input input-sm" required inputMode="decimal" value={linea.kg}
      onChange={e => cambiar({ ...linea, kg: e.target.value })} /></label>
    <label>Cajas<input className="input input-sm" inputMode="numeric" pattern="[0-9]*" placeholder="Opcional" value={linea.cajas}
      onChange={e => cambiar({ ...linea, cajas: e.target.value })} /></label>
  </fieldset>;
}
