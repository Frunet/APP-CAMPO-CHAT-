import type { Finca } from "../auth";
import { db } from "../supabase";
import { partesPeriodo } from "./leer-operativa";
import { detalleJornada } from "./detalle-jornada";
import { eur, fecha, num } from "./format";
import { agrupar,intervalo,type Plan } from "./plan-ia";
import { historico,type Cierre } from "./resultados";

const sinDatos="No hay registros para esta selección.";
export async function responder(plan:Plan,fincas:Finca[],gestion:boolean,signal:AbortSignal){
  const {tema,periodo,tarea}=plan;
  if(!gestion && ["cierre","facturas","extras"].includes(tema))throw new Error("Esta consulta requiere un perfil de gestión.");
  const elegidas=fincas.filter(f=>plan.finca==="todas"||f.nombre===plan.finca);
  if(!elegidas.length) throw new Error("No hay fincas disponibles con esa selección.");
  const ids=elegidas.map(f=>f.id);
  const nombre=plan.finca==="todas"?"Todas tus fincas":plan.finca;
  const [desde,hasta]=plan.dia?[plan.dia,plan.dia]:intervalo(periodo);
  const base=nombre+" · "+fecha(desde)+(desde===hasta?"":" – "+fecha(hasta));
  const resultado=(texto:string,fuente:string,ruta:string)=>({texto,fuente,ruta});
  if(tema==="cierre"){
    const {data,error}=await db.from("cierres_campo").select("finca_id,etiqueta,origen,valores")
      .in("finca_id",ids).abortSignal(signal);
    if(error)throw error;
    const filas=(data||[]) as Cierre[];
    const lineas=[...new Set(filas.map(f=>f.origen))].map(origen=>{
      const grupo=filas.filter(f=>f.origen===origen);
      const r=historico(grupo,false);
      return grupo.map(f=>f.etiqueta).join(", ")+"\nGastos "+eur(r.get("Total gasto"))+" · Ventas "+eur(r.get("Ventas netas"))+" · Resultado "+eur(r.get("Resultado"));
    });
    return resultado(lineas.join("\n\n")||sinDatos,"Excel 2025/2026 · Solo fincas vinculadas · — sin dato","/resultados");
  }
  if(tema==="pendientes"){
    let consulta=db.from("tareas").select("titulo,fecha,finca_id",{count:"exact"})
      .eq("completada",false).in("finca_id",ids);
    if(plan.dia)consulta=consulta.eq("fecha",plan.dia);
    const {data,error,count}=await consulta.order("fecha").limit(15).abortSignal(signal);
    if(error)throw error;
    return resultado((count===1?"1 tarea pendiente":(count||0)+" tareas pendientes")+((count||0)>15?" · Primeras 15":"")+"\n"+
      (data||[]).map(t=>"• "+(t.fecha?fecha(t.fecha):"Sin fecha")+" · "+elegidas.find(f=>f.id===t.finca_id)?.nombre+" · "+t.titulo).join("\n"),
      nombre+" · Calendario actual · "+(plan.dia?fecha(plan.dia):"Todas las fechas"),"/calendario");
  }
  if(tema==="facturas"){
    const {data,error,count}=await db.from("gastos").select("importe,categoria_resultado",{count:"exact"}).eq("tipo_importe","registrado").eq("moneda","EUR")
      .in("finca_id",ids).gte("fecha",desde).lte("fecha",hasta).abortSignal(signal);
    if(error)throw error;
    if(count!==data?.length) throw new Error("Demasiadas líneas. Acorta el periodo.");
    const grupos=new Map<string,number>();
    for(const g of data||[])grupos.set(g.categoria_resultado,(grupos.get(g.categoria_resultado)||0)+Number(g.importe));
    return resultado(data?.length?"Gastos registrados · "+eur([...grupos.values()].reduce((a,b)=>a+b,0))+"\n"+
      [...grupos].map(([k,v])=>k.replaceAll("_"," ")+" · "+eur(v)).join("\n"):sinDatos,base+" · Por fecha de gasto","/resultados");
  }
  const partes=(await partesPeriodo(desde,hasta,ids.length===1?ids[0]:undefined)).filter(p=>ids.includes(p.finca_id));
  signal.throwIfAborted();
  if(tema==="jornada")return resultado(detalleJornada(partes,elegidas),base+" · Partes de trabajo","/informes");
  if(tema==="cosecha"){
    const {data,error,count}=await db.from("cosechas").select("kg,cajas",{count:"exact"}).in("finca_id",ids)
      .gte("fecha",desde).lte("fecha",hasta).abortSignal(signal);
    if(error)throw error;
    if(count!==data?.length)throw new Error("Demasiadas cosechas. Acorta el periodo.");
    const suma=(campo:"kg"|"cajas")=>data?.length && data.every(c=>c[campo]!=null)?data.reduce((s,c)=>s+Number(c[campo]),0):null;
    const kg=suma("kg"), cajas=suma("cajas");
    const jornales=partes.filter(p=>/cosech|recolec|recogid/i.test((p.mayor||"")+" "+p.tipo_trabajo));
    const total=jornales.length && jornales.every(p=>p.coste_total!=null)?jornales.reduce((s,p)=>s+Number(p.coste_total),0):null;
    return resultado(data?.length?num(kg,2)+" kg · "+num(cajas)+" cajas\n"+
      (kg && total!=null?"Mano de obra de cosecha · "+num(total/kg,3)+" €/kg":"Sin datos suficientes para el coste por kilo.")+
      (cajas==null?"\nFaltan datos de cajas.":""):sinDatos,base+" · Cosechas y partes","/cosechas");
  }
  const grupos=agrupar(partes.map(p=>({tarea:p.tipo_trabajo||p.mayor||"Sin clasificar",horas:tema==="extras"?p.horas_extra_totales:p.horas_totales})),tarea);
  const total=grupos.reduce((s,[,v])=>s+v,0);
  return resultado(grupos.length?num(total,2)+(tema==="extras"?" horas extra":" horas trabajadas")+"\n"+
    grupos.map(([k,v])=>k+" · "+num(v,2)+" h").join("\n"):sinDatos,base+" · Partes de trabajo"+(tarea?" · "+tarea:""),"/informes");
}
