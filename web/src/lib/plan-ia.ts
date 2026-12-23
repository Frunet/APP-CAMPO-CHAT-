import { iso,lunes } from "./format";
import { normal } from "./resultados";

export const temas=["jornada","horas","extras","cosecha","pendientes","facturas","cierre","otro"] as const;
export const periodos=["hoy","ayer","semana","semanaAnterior","sieteDias","mes","mesAnterior","sinFecha"] as const;
export type Plan={tema:typeof temas[number];periodo:typeof periodos[number];finca:string;tarea:string;dia?:string};
export function esquema(nombres:string[]){
  return {type:"object",properties:{
    tema:{type:"string",enum:temas},periodo:{type:"string",enum:periodos},
    finca:{type:"string",enum:["todas","desconocida",...nombres]},tarea:{type:"string"}
  },additionalProperties:false,required:["tema","periodo","finca","tarea"]};
}
export function instrucciones(pregunta:string,nombres:string[],anterior?:Plan){
  return `Clasifica esta consulta agrícola. Responde con JSON sin explicaciones.
temas: quién trabajó, qué hicieron o trabajos realizados = jornada; horas por tarea = horas; horas extra = extras; kilos, cajas, recolección o coste por kg = cosecha; solo tareas pendientes del calendario = pendientes; gastos de facturas = facturas; resultado económico del Excel 2025/2026 = cierre. Usa otro para cambios de datos, preguntas ajenas, consultas individuales por persona o períodos no admitidos.
periodo: hoy, ayer, semana (esta semana), semanaAnterior, sieteDias (últimos siete días), mes, mesAnterior, sinFecha (no se especifica).
finca: usa el nombre exacto de la lista ${JSON.stringify(nombres)} o todas si no se indica. Si la finca solicitada no existe usa desconocida.
tarea: solo un nombre de labor como Riego o Poda cuando se piden horas o extras de esa tarea. En otro caso cadena vacía.
Solo si es una continuación, conserva los filtros anteriores no modificados: ${JSON.stringify(anterior||null)}.
Pregunta: ${JSON.stringify(pregunta)}`;
}
export function validar(p:Plan,nombres:string[]){
  if(!p||!temas.includes(p.tema)||p.tema==="otro"||!periodos.includes(p.periodo)||typeof p.tarea!=="string"||p.tarea.length>60)
    throw new Error("Puedo consultar horas, extras, cosechas y tareas pendientes. Prueba con hoy, ayer, esta semana o este mes.");
  if(![...nombres,"todas"].includes(p.finca))throw new Error("Elige una finca de la lista de fincas disponibles.");
  if(p.tema!=="horas" && p.tema!=="extras")p.tarea="";
  return p;
}
const frase=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim();
export function soloConsulta(pregunta:string){
  if(/\b(borra|elimina|anula|sube|subir|guarda|registra|modifica|reasigna|inserta|actualiza|crea|cambia|envia)(r|me|las|los)?\b/.test(frase(pregunta)))
    throw new Error("Este asistente solo permite consultas. No se ha modificado ningún dato.");
}
export function fechaConsulta(texto:string,hoy=new Date()){
  const fechas=[...texto.matchAll(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?\b/g)];
  if(!fechas.length)return undefined;
  if(fechas.length>1)throw new Error("Indica un solo día por consulta.");
  const [,d,m,y]=fechas[0];
  const anio=y?Number(y)+(y.length===2?2000:0):hoy.getFullYear();
  const dia=new Date(anio,Number(m)-1,Number(d),12);
  if(!y && iso(dia)>iso(hoy))dia.setFullYear(anio-1);
  if(dia.getMonth()+1!==Number(m)||dia.getDate()!==Number(d))throw new Error("Fecha no válida. Usa día/mes/año.");
  return iso(dia);
}
function esJornada(q:string){
  return !/\bpendientes?\b/.test(q) && /\b(quien(es)? (ha |han |estuvo |estuvieron )?(trabaj\w*|estuvo|estuvieron|fue|fueron)|que (hicieron|hizo|se hizo|se ha hecho|han hecho|trabajos se realizaron)|tareas realizadas|trabajos realizados|personal que trabajo|trabajadores que trabajaron)\b/.test(q);
}
function fincasEnTexto(q:string,nombres:string[]){
  return nombres.filter(n=>{
    const nombre=frase(n);
    return (" "+q+" ").includes(" "+nombre+" ") || (nombre==="pai mango" && /\bpai\b/.test(q))
      || (nombre==="loma mecias" && /\bloma mecia\b/.test(q));
  });
}
// Si la intención, finca y fecha son inequívocas, no se necesita inferencia.
export function jornadaDirecta(pregunta:string,nombres:string[],hoy=new Date()):Plan|undefined{
  soloConsulta(pregunta);
  const q=frase(pregunta);
  if(!esJornada(q))return;
  const fincas=fincasEnTexto(q,nombres);
  const dia=fechaConsulta(pregunta,hoy);
  if(fincas.length!==1 || !dia)return;
  return {tema:"jornada",finca:fincas[0],dia,periodo:"sinFecha",tarea:""};
}
export function interpretar(bruto:Plan,pregunta:string,nombres:string[],anterior?:Plan,hoy=new Date()){
  soloConsulta(pregunta);
  const q=frase(pregunta), p={...bruto};
  p.dia=fechaConsulta(pregunta,hoy);
  if(!p.dia)delete p.dia;
  const sigue=/^(y |tambien |en |solo |ahora |ayer$|hoy$)/.test(q);
  const coincidencias=fincasEnTexto(q,nombres);
  if(coincidencias.length>1)throw new Error("Consulta una finca cada vez o pide todas las fincas.");
  if(coincidencias.length)p.finca=coincidencias[0];
  else if(q.includes("todas las fincas"))p.finca="todas";
  else if(sigue && anterior && !/\ben\b/.test(q))p.finca=anterior.finca;
  else if(/^(cuantas |cuantos |que )?(horas|kilos|kg|cajas|gastos|facturas|tareas|cosecha)( extra| extras| por tarea| y cajas)?( hubo| hay)?( ayer| hoy| esta semana| este mes)?$/.test(q))p.finca="todas";
  if(/\bayer\b/.test(q))p.periodo="ayer";
  else if(/\bhoy\b/.test(q))p.periodo="hoy";
  else if(/\besta semana\b/.test(q))p.periodo="semana";
  else if(/\beste mes\b/.test(q))p.periodo="mes";
  else if(/\bsemana (pasada|anterior)\b/.test(q))p.periodo="semanaAnterior";
  else if(/\bmes (pasado|anterior)\b/.test(q))p.periodo="mesAnterior";
  if(sigue && anterior && (/^y (ayer|hoy|esta semana|este mes|el mes pasado)$/.test(q)|| (p.dia && /^y (el )?\d/.test(q)))){
    const siguiente={...anterior,periodo:p.periodo,finca:p.finca};
    if(p.dia)siguiente.dia=p.dia;else delete siguiente.dia;
    return validar(siguiente,nombres);
  }
  if(esJornada(q)) {
    p.tema="jornada";
    if(!coincidencias.length && !/\b(en|finca)\b/.test(q))p.finca=sigue && anterior?anterior.finca:"todas";
    return validar(p,nombres);
  }
  if(p.tema!=="otro" && /\bhoras?\b/.test(q) && !/\b(kilos?|kg|cajas?)\b/.test(q)){
    p.tema=/\bextra(s|ordinarias)?\b/.test(q)?"extras":"horas";
    const labor=q.match(/\b(riego|poda|cosecha|hierba|reparaciones|aplicaciones foliares|revision finca|obra)\b/);
    if(labor)p.tarea=labor[1];
    if(q.includes("por tarea"))p.tarea="";
  }
  return validar(p,nombres);
}
export function intervalo(periodo:Plan["periodo"],hoy=new Date()){
  const dia=(n:number)=>new Date(hoy.getFullYear(),hoy.getMonth(),hoy.getDate()+n,12);
  const mes=(n:number,d:number)=>new Date(hoy.getFullYear(),hoy.getMonth()+n,d,12);
  const inicio=lunes(hoy);
  const rango:[Date,Date]=periodo==="ayer"?[dia(-1),dia(-1)]:
    periodo==="semana"?[inicio,hoy]:
    periodo==="semanaAnterior"?[dia(-((hoy.getDay()+6)%7)-7),dia(-((hoy.getDay()+6)%7)-1)]:
    periodo==="mes"?[mes(0,1),hoy]:periodo==="mesAnterior"?[mes(-1,1),mes(0,0)]:
    periodo==="sieteDias"||periodo==="sinFecha"?[dia(-6),hoy]:[hoy,hoy];
  return rango.map(iso);
}
export function agrupar(filas:{tarea:string;horas:number}[],tarea:string){
  const suma=new Map<string,number>();
  for(const f of filas){
    if(tarea && !normal(f.tarea).includes(normal(tarea))) continue;
    suma.set(f.tarea,(suma.get(f.tarea)||0)+Number(f.horas));
  }
  return [...suma].sort((a,b)=>b[1]-a[1]);
}
