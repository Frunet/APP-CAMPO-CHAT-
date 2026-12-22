export type Campana = {id:string; nombre:string; cultivo_campo:string; fecha_inicio:string; fecha_fin:string};
export function vigentes(todas:Campana[],tipo:string,hoy:string) {
  const ordenadas = todas.filter(c=>c.cultivo_campo===tipo && c.fecha_inicio<=hoy).sort((a,b)=>b.fecha_inicio.localeCompare(a.fecha_inicio));
  return ordenadas.slice(0,2);
}
export function titulo(c:Campana,hoy:string) {
  return (c.fecha_inicio<=hoy && c.fecha_fin>=hoy?"Actual":"Anterior")+" · "+c.nombre;
}
export type Apunte = {
  id:string; fecha:string; finca:string; concepto:string; campo:string;
  valor:number|null; origen:"Factura"|"Parte"|"Venta"|"Kilos"|"Movimiento";
  horas?:number; trabajador:string; persona:string; tarea:string; ruta?:string;
};
export function filtrarPartes(m:Apunte,desde:string,hasta:string,tarea:string,persona:string) {
  return m.origen==="Parte" && (!desde || m.fecha>=desde) && (!hasta || m.fecha<=hasta)
    && (!tarea || m.tarea===tarea) && (!persona || m.persona===persona);
}
export const normal = (s:string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
export const superficies: Record<string,number> = {
  pai:8, paimango:8, casa:2.5, casilla:2.5, avocasa:2.5, fortaleza:2, avoforta:2,
  rioseco:5, lomamecias:9, lomas:9, riovelez:26, frunet:26
};
export function cultivo(finca:string) {
  const f = normal(finca);
  if (["rioseco","lomamecias","lomas","riovelez","frunet","melilla"].includes(f)) return "Aguacate";
  return superficies[f] ? "Mango" : "Otras";
}
const categorias: Record<string,string> = {
  insumos:"Insumos", suministros:"Suministros", consumibles:"Consumibles",
  manoobra:"Mano de obra sin desglose", reparaciones:"Reparaciones y mantenimiento",
  reparacionesymantenimiento:"Reparaciones y mantenimiento", otrosgastos:"Otros gastos",
  personalfijo:"Personal fijo", serviciosprofesionales:"Servicios profesionales",
  instalaciones:"Instalaciones", gastosgenerales:"Gastos generales", gastosfinancieros:"Gastos financieros"
};
export function gasto(tarea:string,sub:string) {
  const grupo = categorias[normal(tarea)] || "Sin clasificar";
  if (grupo === "Servicios profesionales") return grupo;
  if (grupo === "Mano de obra sin desglose" && sub) return "M.O. " + sub.toLowerCase();
  return sub || grupo;
}
export function tareaParte(t:string) {
  const s = normal(t);
  if (s.includes("cosecha") || s.includes("recoleccion")) return "M.O. cosecha";
  if (s.includes("riego")) return "Revisar riego";
  if (/hierba|desbroz/.test(s)) return "Desbrozar / quitar hierbas";
  if (/poda|tala/.test(s)) return "Tala / poda";
  if (/tratamiento|foliar/.test(s)) return "Tratamiento";
  if (s.includes("flor")) return "Flores";
  return "Otros trabajos";
}
export const grupos: Record<string,string[]> = {
  "Gasto de estructura":["Personal fijo","Servicios profesionales","Instalaciones","Gastos generales","Gastos financieros"],
  "Mantenimiento":["Insumos","M.O. mantenimiento","M.O. producción","Suministros","Consumibles","Reparaciones y mantenimiento"],
  "Insumos":["Abono (GAT)","Fertilizante / Tratamientos"],
  "M.O. mantenimiento":["Revisar riego","Desbrozar / quitar hierbas","Tala / poda","Tratamiento","Flores","Otros trabajos"],
  "Suministros":["Luz + Agua","Comunidad","Carburante"],
  "Consumibles":["Material de riego","Material para el trabajo","Otros materiales"],
  "Reparaciones y mantenimiento":["Avería / Mantenimiento maquinaria","Avería / Mantenimiento riego","Otros gastos"],
  "Coste de cosecha":["M.O. cosecha"],
  "Total gasto":["Gasto de estructura","Mantenimiento","Coste de cosecha","Mano de obra sin desglose","Sin clasificar"]
};
export function resumen(movs:Apunte[],ha?:number, porHa=false) {
  const valores = new Map<string,number>();
  const faltan = new Set<string>();
  for (const m of movs) {
    if (m.valor == null) faltan.add(m.campo);
    else valores.set(m.campo,(valores.get(m.campo) ?? 0)+m.valor);
  }
  function sumar(k:string):number|undefined {
    let v = valores.get(k);
    for (const hijo of grupos[k] || []) {
      const n = sumar(hijo);
      if (faltan.has(hijo)) faltan.add(k);
      if (n != null) v = (v ?? 0)+n;
    }
    if (faltan.has(k)) { valores.delete(k); return; }
    if (v != null) valores.set(k,v);
    return v;
  }
  const coste = sumar("Total gasto");
  for (const k of faltan) valores.delete(k);
  const ventas = valores.get("Ventas netas"), kg = valores.get("Kg cosechados"), cosecha = valores.get("Coste de cosecha");
  if (ventas != null && coste != null) valores.set("Resultado",ventas-coste);
  if (porHa) {
    for (const [k,v] of valores) {
      if (ha) valores.set(k,v/ha); else valores.delete(k);
    }
  }
  if (ha) valores.set("Superficie (ha)",ha);
  if (kg && kg>0) {
    if (cosecha != null) valores.set("Coste cosecha €/kg",cosecha/kg);
    if (ventas != null) valores.set("Venta €/kg",ventas/kg);
  }
  return valores;
}

export type Cierre={finca_id:string|null;etiqueta:string;origen:string;valores:Record<string,number>};
export function historico(filas:Cierre[],porHa:boolean) {
  const salida=new Map<string,number>();
  if(!filas.length) return salida;
  const area=filas.reduce((s,f)=>s+f.valores["Superficie (ha)"],0);
  for(const k of Object.keys(filas[0].valores)){
    if(!filas.every(f=>Number.isFinite(f.valores[k]))) continue;
    const kg=k.endsWith("€/kg");
    const divisor=kg?filas.reduce((s,f)=>s+f.valores["Kg cosechados"],0):porHa && k!=="Superficie (ha)"?area:1;
    const n=filas.reduce((s,f)=>s+f.valores[k]*(kg?f.valores["Kg cosechados"]:1),0);
    if(divisor>0) salida.set(k,n/divisor);
  }
  return salida;
}
export function diferencias(f:Cierre){
  return Object.entries(grupos).flatMap(([k,hijos])=>{
    const detalle=hijos.filter(h=>f.valores[h]!=null);
    if(!detalle.length || f.valores[k]==null) return [];
    const dif=f.valores[k]-detalle.reduce((s,h)=>s+f.valores[h],0);
    return Math.abs(dif)>.01?[f.etiqueta+" · "+k]:[];
  });
}
