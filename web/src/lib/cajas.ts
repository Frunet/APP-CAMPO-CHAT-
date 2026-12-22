export function leerCajas(valor: string) {
  const s = valor.trim();
  if (!s) return null;
  if (!/^\d+$/.test(s) || Number(s) > 2147483647) {
    throw new Error("Indica las cajas con un número entero de 0 a 2.147.483.647 o deja el campo vacío.");
  }
  return Number(s);
}

export function resumenCajas(filas: { cajas: number | null }[]) {
  const conocidas = filas.filter(f => f.cajas != null);
  if (!conocidas.length) return "Sin datos de cajas";
  const n = conocidas.reduce((s, f) => s + (f.cajas ?? 0), 0);
  return n.toLocaleString("es-ES") + (n === 1 ? " caja" : " cajas")
    + (conocidas.length < filas.length ? " (parcial)" : "");
}
