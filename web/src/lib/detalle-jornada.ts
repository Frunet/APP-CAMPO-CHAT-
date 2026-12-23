import {clavePersona,nombreParte,type ParteOperativo} from "./operativa";
import {fecha,num} from "./format";

export function detalleJornada(partes:ParteOperativo[],fincas:{id:string;nombre:string}[]){
  if(!partes.length)return "No hay partes de trabajo registrados para esta selección.";
  const personas=new Map<string,{nombre:string;horas:number;lineas:string[]}>();
  const nombres=new Map(fincas.map(f=>[f.id,f.nombre]));
  const variosDias=new Set(partes.map(p=>p.fecha)).size>1;
  let total=0;
  for(const p of partes){
    const id=clavePersona(p);
    const persona=personas.get(id)??{nombre:nombreParte(p),horas:0,lineas:[] as string[]};
    const horas=Number(p.horas_totales);
    persona.horas+=horas;
    total+=horas;
    const texto=[variosDias?fecha(p.fecha):"",fincas.length>1?nombres.get(p.finca_id):"",
      p.tipo_trabajo||p.mayor||"Sin tarea",p.actividad?.trim(),num(horas,2)+" h"].filter(Boolean).join(" · ");
    persona.lineas.push("• "+texto);
    personas.set(id,persona);
  }
  const lineas=[...personas.values()].sort((a,b)=>a.nombre.localeCompare(b.nombre,"es"))
    .map(p=>p.nombre+" · "+num(p.horas,2)+" h\n"+p.lineas.join("\n"));
  return personas.size+(personas.size===1?" trabajador":" trabajadores")+" · "+num(total,2)+" horas en total\n\n"+lineas.join("\n\n");
}
