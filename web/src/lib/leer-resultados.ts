import { db } from "../supabase";
import { gasto, tareaParte, type Apunte, type Campana, type Cierre } from "./resultados";

export async function leerCampanas():Promise<Campana[]> {
  const {data,error}=await db.from("campanas").select("id,nombre,cultivo_campo,fecha_inicio,fecha_fin")
    .not("cultivo_campo","is",null).order("fecha_inicio",{ascending:false});
  if(error) throw new Error(error.message);
  return data || [];
}
export async function leerResultados(id:string) {
  const lista:Apunte[]=[];
  let cierres:Cierre[]=[];
  if(!id) return {id,lista,cierres};
  const cierre=await db.from("cierres_campo").select("finca_id,etiqueta,origen,valores").eq("campana_id",id).order("etiqueta");
  if(cierre.error) throw new Error(cierre.error.message);
  cierres=cierre.data||[];
  for(let i=0;;i+=1000) {
    const {data,error}=await db.from("resultados_campo").select("*").eq("campana_id",id)
      .order("fecha",{ascending:false}).order("id").order("origen").range(i,i+999);
    if(error) throw new Error(error.message);
    for(const r of data || []) {
      const parte=r.origen==="Parte";
      lista.push({
        id:r.id,fecha:r.fecha,finca:r.finca_id,origen:r.origen,ruta:r.ruta,
        valor:r.valor==null?null:Number(r.valor),horas:r.horas,
        trabajador:r.trabajador,persona:r.trabajador_id || r.trabajador,tarea:r.tarea,
        concepto:[r.trabajador,parte?r.tarea:r.subtarea,r.concepto].filter(Boolean).join(" · "),
        campo:parte?tareaParte(r.tarea):["Factura","Movimiento"].includes(r.origen)?gasto(r.tarea || "",r.subtarea || ""):r.tarea
      });
    }
    if(!data || data.length<1000) return {id,lista,cierres};
  }
}
