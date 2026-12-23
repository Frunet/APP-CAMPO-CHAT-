export const publicada=location.origin==="https://frunet.github.io" && location.pathname.startsWith("/APP-CAMPO-CHAT-/");
const servidor=publicada?"http://127.0.0.1:11544/api/":"http://127.0.0.1:11543/api/";
const clave="frunet.campo.ia.config.v1";
export const piloto=publicada || (import.meta.env.DEV && ["127.0.0.1","localhost"].includes(location.hostname));
export type Ajustes={chat:string;vision:string;activo:boolean};
export function ajustes():Ajustes {
  const base={chat:"qwen3:4b",vision:"qwen3.5:4b",activo:!publicada};
  try {return {...base,...JSON.parse(localStorage.getItem(clave)||"{}")};} catch {return base;}
}
export function guardarIA(val:Ajustes){localStorage.setItem(clave,JSON.stringify(val));}
async function api(ruta:string,body?:object,signal?:AbortSignal) {
  const limite=AbortSignal.timeout(ruta==="chat"?120000:8000);
  const r=await fetch(servidor+ruta,{
    signal:signal?AbortSignal.any([signal,limite]):limite,
    method:body?"POST":"GET",headers:{"Content-Type":"application/json"},
    body:body?JSON.stringify(body):undefined,credentials:"omit",redirect:"error",cache:"no-store"
  }).catch(()=>{
    if(signal?.aborted) throw new Error("Consulta cancelada.");
    throw new Error(limite.aborted?"El modelo ha tardado demasiado. Prueba de nuevo.":publicada?"Abre «Iniciar IA para app publicada» en el PC de pruebas y permite el acceso a la red local en el navegador.":"Sin conexión con Ollama. Inicia el piloto local.");
  });
  const result=await r.json();
  if(!r.ok) throw new Error(result.error||"Ollama no pudo completar la consulta.");
  return result;
}
export async function modelos(){
  const {models}=await api("tags");
  const locales:{nombre:string;gb:string;vision:boolean}[]=[];
  for(const m of models){
    if(/cloud/i.test(m.name)||m.remote_host) continue;
    const info=await api("show",{model:m.name});
    if(!info.remote_host && !info.remote_model && info.capabilities?.includes("completion"))
      locales.push({nombre:m.name,gb:(m.size/1e9).toFixed(1),vision:info.capabilities.includes("vision")});
  }
  return locales;
}
export async function consultarModelo(prompt:string,format:object,signal:AbortSignal,imagen?:string) {
  const cfg=ajustes(),model=imagen?cfg.vision:cfg.chat;
  if(!cfg.activo || !model || !(await modelos()).some(m=>m.nombre===model && (!imagen||m.vision)))
    throw new Error("Revisa el modelo activo en Configuración → Inteligencia artificial.");
  const params={model,format,stream:false,keep_alive:"90s",
    messages:[{role:"user",content:prompt,...(imagen?{images:[imagen]}:{})}],
    options:{num_ctx:4096,num_thread:3,num_predict:imagen?340:130,temperature:0}};
  const info=await api("show",{model},signal);
  const r=await api("chat",info.capabilities?.includes("thinking")?{...params,think:false}:params,signal);
  try{return JSON.parse(r.message.content);}catch{throw new Error("No he podido interpretar la respuesta. Reformula la pregunta.");}
}
