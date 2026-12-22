// Las expresiones se comparan como palabras completas. Varias coincidencias
// distintas requieren elección manual, incluso dentro de la misma tarea.
export const gastosFactura = [
  { tarea: "Insumos", opciones: [
    ["Abono (GAT)", "abono gat", "gat"],
    ["Fertilizante / Tratamientos", "fertilizante", "fertilizantes", "tratamiento", "tratamientos", "fitosanitario"],
  ] },
  { tarea: "Suministros", opciones: [
    ["Luz + Agua", "luz", "electricidad", "suministro de agua", "consumo de agua"],
    ["Comunidad", "comunidad"],
    ["Carburante", "gasoil", "gasoleo", "gasolina", "combustible"],
  ] },
  { tarea: "Consumibles", opciones: [
    ["Material de riego", "goteros", "tuberia de riego"],
    ["Material para el trabajo", "guantes de trabajo", "material de trabajo"],
    ["Otros materiales"],
  ] },
  { tarea: "Mano de obra", opciones: [
    ["Producción", "m o prod", "mano de obra produccion"],
    ["Cosecha", "m o cosecha", "mano de obra cosecha"],
    ["Mantenimiento", "m o mantenimiento", "mano de obra mantenimiento"],
  ] },
  { tarea: "Reparaciones y mantenimiento", opciones: [
    ["Avería / Mantenimiento maquinaria", "averia mantenimiento maq", "reparacion de maquinaria", "mantenimiento de tractor", "reparacion de tractor"],
    ["Avería / Mantenimiento riego", "averia de riego", "reparacion de riego", "mantenimiento de riego"],
  ] },
  { tarea: "Otros gastos", opciones: [] },
  { tarea: "Personal fijo", opciones: [] },
  { tarea: "Servicios profesionales", opciones: [
    ["Seguro", "seguros", "poliza"],
    ["Otros tributos", "tributos"],
    ["Serv. Prof.", "serv prof"],
    ["Perito", "peritaje"],
  ] },
];

const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function sugerirGasto(concepto: string) {
  const texto = " " + normalizar(concepto) + " ";
  const coincidencias = gastosFactura.flatMap(({ tarea, opciones }) =>
    (opciones.length ? opciones : [[tarea]]).filter(terminos =>
      terminos.some((t, i) => {
        const patron = " " + normalizar(t) + " ";
        // «Mantenimiento» por sí solo no implica mano de obra en una reparación.
        return tarea === "Mano de obra" && i === 0 ? texto === patron : texto.includes(patron);
      })
    ).map(([nombre]) => ({ tarea, subtarea: opciones.length ? nombre : "" }))
  );
  return coincidencias.length === 1 ? coincidencias[0] : null;
}
