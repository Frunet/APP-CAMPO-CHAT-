import { useEffect, useRef, useState } from "react";
import { useAuth } from "../auth";
import { Field,useCarga } from "../ui";
import { Link,Navigate } from "../router";
import { ajustes,consultarModelo,guardarIA,modelos,piloto,publicada } from "../lib/ia-local";
import { esquema,instrucciones,interpretar,jornadaDirecta,type Plan } from "../lib/plan-ia";
import { responder } from "../lib/consultas-ia";

export function ConfiguracionIA(){
  const {esAdmin}=useAuth();
  const [config,setConfig]=useState(ajustes);
  const [conectar,setConectar]=useState(!publicada || config.activo);
  const {datos,error,cargando,recargar}=useCarga(()=>conectar ? modelos() : Promise.resolve([]),[conectar]);
  const [aviso,setAviso]=useState("");
  if(!esAdmin || !piloto) return <Navigate to="/ayer"/>;
  const disponible=datos?.some(m=>m.nombre===config.chat);
  return <section className="card mx-auto max-w-2xl space-y-5">
    <div className="flex items-center justify-between gap-2"><h1 className="text-xl">Inteligencia artificial</h1><Link to="/asistente" className="btn-ghost">Ir al chat</Link></div>
    <div className="rounded-xl bg-emerald-50 p-4 text-sm">
      <b>Servidor local · Ollama</b>
      <p role="status">{!conectar?"Piloto para el ordenador con los modelos instalados. Si el navegador solicita acceso a la red local, permite la conexión para usar la IA de este PC.":cargando?"Comprobando…":error || (disponible?"Conectado · "+config.chat:"Conectado · Elige un modelo instalado")}</p>
      <button onClick={()=>{if(conectar)recargar();else setConectar(true);}} className="mt-2 underline">{conectar?"Actualizar modelos":"Conectar con este PC"}</button>
    </div>
    {!config.activo && disponible && !error && !cargando && <button className="btn" onClick={()=>{
      guardarIA({...config,activo:true}); location.hash="/asistente";
    }}>Activar y abrir el chat</button>}
    {(conectar || config.activo) && <><label className="block font-bold"><input type="checkbox" checked={config.activo} onChange={e=>{setAviso("");setConfig({...config,activo:e.target.checked});}}/> Activar IA en este navegador</label>
    <Field label="Modelo de chat"><select className="input" value={config.chat} onChange={e=>{setAviso("");setConfig({...config,chat:e.target.value});}}>
      {!disponible && <option value={config.chat}>{config.chat} · no disponible</option>}
      {datos?.map(m=><option key={m.nombre} value={m.nombre}>{m.nombre} · {m.gb} GB</option>)}
    </select></Field>
    <Field label="Lectura de fotos de facturas"><select className="input" value={config.vision} onChange={e=>{setAviso("");setConfig({...config,vision:e.target.value});}}>
      <option value="">Desactivada</option>
      {config.vision && !datos?.some(m=>m.vision && m.nombre===config.vision) && <option value={config.vision}>{config.vision} · no disponible</option>}
      {datos?.filter(m=>m.vision).map(m=><option key={m.nombre}>{m.nombre}</option>)}
    </select></Field>
    {!datos?.some(m=>m.vision) && <p className="text-sm">Para leer fotos hace falta un modelo visual local, como Qwen3.5 4B.</p>}
    <div className="border-t pt-3 text-sm"><b>Solo lectura</b> · La IA no puede guardar ni modificar registros. Las preguntas se procesan en este equipo. Los datos se consultan en Supabase con la sesión de cada usuario.</div>
    <p className="text-sm">Se usan hasta tres hilos de cálculo. El modelo se libera tras 90 segundos de inactividad. Los ajustes se aplican en este navegador.</p>
    <button className="btn" disabled={config.activo && (!disponible || (!!config.vision && !datos?.some(m=>m.nombre===config.vision && m.vision)))}
      onClick={()=>{guardarIA(config);setAviso("Configuración guardada.");}}>Guardar configuración</button>
    <span role="status" className="ml-3 text-sm">{aviso}</span>
    </>}
  </section>;
}

export function PanelIA(){
  const panel=useRef<HTMLDialogElement>(null);
  const [abierto,setAbierto]=useState(false);
  const [ampliado,setAmpliado]=useState(false);
  return <>
    <button type="button" className="fixed bottom-24 right-4 z-20 rounded-full border-2 border-white bg-emerald-900 px-4 py-3 font-bold text-white shadow-lg lg:bottom-4 print:hidden"
      aria-haspopup="dialog" onClick={()=>{setAbierto(true);panel.current?.showModal();}}>Asistente IA</button>
    <dialog aria-label="Asistente de campo" ref={panel} onClose={()=>setAbierto(false)}
      className={"fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-dvh w-full overflow-auto bg-stone-100 p-3 shadow-xl backdrop:bg-black/30 "+(ampliado?"max-w-4xl":"max-w-lg")}>
      <div className="mb-2 flex items-center justify-between"><button className="underline" onClick={()=>setAmpliado(!ampliado)}>{ampliado?"Reducir chat":"Ampliar chat"}</button>
        <button className="btn-ghost" onClick={()=>panel.current?.close()}>Cerrar ×</button></div>
      {abierto && <Asistente/>}
    </dialog>
  </>;
}

type Turno={pregunta:string;texto:string;fuente?:string;ruta?:string;plan?:Plan};
export default function Asistente(){
  const {fincas,puedeGestionar,esAdmin}=useAuth();
  const cfg=ajustes();
  const [historia,setHistoria]=useState<Turno[]>([]);
  const [entrada,setEntrada]=useState("");
  const [finca,setFinca]=useState("");
  const [estado,setEstado]=useState("");
  const control=useRef<AbortController|null>(null);
  const final=useRef<HTMLDivElement>(null);
  useEffect(()=>()=>control.current?.abort(),[]);
  useEffect(()=>{if(final.current)final.current.scrollTop=final.current.scrollHeight;},[historia,estado]);
  if(!piloto)return <Navigate to="/ayer"/>;
  if(!cfg.activo)return <section className="card mx-auto max-w-xl space-y-3">
    <h1>Asistente de campo</h1>
    <p>La IA está desactivada en este navegador. El piloto requiere el ordenador con los modelos instalados.</p>
    {esAdmin?<Link to="/ia" className="btn">Configurar IA</Link>:<p>Administración puede activarla en Configuración.</p>}
  </section>;
  async function enviar(pregunta:string){
    if(!pregunta.trim()||control.current||!cfg.activo)return;
    const c=new AbortController();
    control.current=c;
    setEntrada("");
    setEstado("Interpretando la pregunta en este equipo…");
    const anterior=historia.at(-1)?.plan;
    const nombres=fincas.map(f=>f.nombre);
    setHistoria(h=>[...h.slice(-11),{pregunta,texto:""}]);
    function completar(res:Omit<Turno,"pregunta">){
      setHistoria(h=>[...h.slice(0,-1),{pregunta,...res}]);
    }
    try{
      const plan=jornadaDirecta(pregunta,nombres) ?? interpretar(
        await consultarModelo(instrucciones(pregunta,nombres,anterior),esquema(nombres),c.signal),
        pregunta,nombres,anterior);
      if(finca && plan.finca!=="todas" && plan.finca!==finca) throw new Error("La pregunta y el filtro indican fincas distintas. Revisa la finca seleccionada.");
      if(finca)plan.finca=finca;
      c.signal.throwIfAborted();
      setEstado("Consultando los registros disponibles…");
      const respuesta=await responder(plan,fincas,puedeGestionar,c.signal);
      c.signal.throwIfAborted();
      completar({...respuesta,plan});
    }catch(err){
      completar({texto:c.signal.aborted?"Consulta cancelada.":err instanceof Error?err.message:"No se pudieron consultar los registros."});
    }finally{setEstado("");control.current=null;}
  }
  const ejemplos=["¿Quién trabajó ayer y qué hicieron?","¿Qué tareas quedan pendientes?","Horas por tarea esta semana","Kilos y cajas este mes",...(puedeGestionar?["Horas extra de ayer","Gastos de este mes","Cierre del Excel 2025/2026"]:[])];
  return <section className="card mx-auto max-w-3xl space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-xl">Asistente de campo</h1><p className="text-sm text-brand-700">{cfg.activo?cfg.chat:"IA desactivada"} · Local · Solo lectura</p></div>
      <div className="flex items-center gap-3">{esAdmin && <Link to="/ia" className="btn-ghost">Configurar IA</Link>}
      <button className="text-sm underline" disabled={!!estado} onClick={()=>{setHistoria([]);setFinca("");setEntrada("");}}>Nuevo chat</button></div>
    </div>
    <Field label="Finca"><select disabled={!!estado} className="input" value={finca} onChange={e=>{setFinca(e.target.value);setHistoria([]);}}>
      <option value="">Todas las autorizadas o la indicada en la pregunta</option>
      {fincas.map(f=><option key={f.id}>{f.nombre}</option>)}
    </select></Field>
    <div className="max-h-[42vh] min-h-36 space-y-3 overflow-y-auto rounded-xl bg-stone-50 p-3" aria-live="polite" ref={final}>
      {!historia.length && <div className="py-3"><h2 className="mb-2 font-bold">¿Qué quieres revisar?</h2>
        <p>Pregunta por las horas o la cosecha de hoy, ayer, esta semana o este mes. Sin fecha consultaré los últimos siete días. Las tareas pendientes incluyen todas las fechas.</p></div>}
      {historia.map((t,i)=><div key={i} className="space-y-2">
        <p className="ml-auto w-fit max-w-[90%] break-words rounded-xl bg-emerald-900 px-4 py-2 text-white">{t.pregunta}</p>
        {t.texto && <div className="w-fit rounded-xl border bg-white p-3"><p className="whitespace-pre-line">{t.texto}</p>
        {t.fuente && <p className="mt-2 text-xs text-stone-600">{t.fuente} · <Link className="underline" to={t.ruta!}>Ver módulo</Link></p>}</div>}
      </div>)}
      {estado && <p role="status">{estado}</p>}
    </div>
    <div className="flex flex-wrap gap-2">{ejemplos.map(p=><button key={p} disabled={!!estado||!cfg.activo} className="rounded-full border border-emerald-700 px-3 py-1 text-xs font-bold text-emerald-800" onClick={()=>enviar(p)}>{p}</button>)}</div>
    <form className="flex gap-2" onSubmit={e=>{e.preventDefault();enviar(entrada);}}>
      <input className="input min-w-0 flex-1" maxLength={420} placeholder="Pregunta sobre tus fincas…" aria-label="Pregunta" value={entrada} onChange={e=>setEntrada(e.target.value)}/>
      {estado?<button type="button" className="btn-ghost" onClick={()=>control.current?.abort()}>Cancelar</button>:<button className="btn" disabled={!cfg.activo||!entrada.trim()}>Enviar</button>}
    </form>
    <p className="text-xs text-stone-600">El modelo interpreta la pregunta. La app calcula las cifras. Comprueba los filtros de cada respuesta. El chat se borra al salir de esta pantalla.</p>
  </section>;
}
