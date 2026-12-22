import { useState } from "react";
import { useAuth } from "../auth";
import { Field, useCarga } from "../ui";
import { Link } from "../router";
import { leerResultados } from "../lib/leer-resultados";
import { historico,diferencias,cultivo, grupos, normal, resumen, superficies, vigentes, titulo, filtrarPartes } from "../lib/resultados";
import { leerCampanas } from "../lib/leer-resultados";
import { iso } from "../lib/format";
import { db } from "../supabase";

const formato = new Intl.NumberFormat("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2});
const mostrar = (v?:number|null) => v == null ? "" : formato.format(v);
const indicadores = ["Resultado","Ventas netas","Total gasto"];
function arbol(k:string,n=0):[string,number][] {
  return [[k,n],...(grupos[k] || []).flatMap(h=>arbol(h,n+1))];
}
const filas = ["Superficie (ha)",...indicadores,"Kg cosechados","Coste cosecha €/kg","Venta €/kg"].flatMap(k=>arbol(k));

export default function Resultados() {
  const {fincas} = useAuth();
  const calendario=useCarga(leerCampanas,[]);
  const [tipo,setTipo]=useState("Aguacate");
  const [seleccion,setSeleccion]=useState("");
  const [finca,setFinca]=useState("");
  const [ha,setHa]=useState(false);
  const [filtro,setFiltro]=useState("Parte");
  const [texto,setTexto]=useState("");
  const [desde,setDesde]=useState("");
  const [hasta,setHasta]=useState("");
  const [tarea,setTarea]=useState("");
  const [persona,setPersona]=useState("");
  const [marcas,setMarcas]=useState<string[]>([]);
  const [aviso,setAviso]=useState("");
  const [ocupado,setOcupado]=useState(false);
  const [limite,setLimite]=useState(30);
  const hoy=iso(new Date());
  const temporadas=vigentes(calendario.datos||[],tipo,hoy);
  const camp=temporadas.find(c=>c.id===seleccion) || temporadas[0];
  const id=camp?.id || "";
  const otra=temporadas.find(c=>c.id!==id);
  const {datos,cargando,error,recargar}=useCarga(()=>leerResultados(id),[id]);
  function limpiar(){
    setMarcas([]); setLimite(30); setAviso("");
  }
  async function mover(ids:string[]){
    if(!otra || !ids.length || ocupado || !confirm("¿Mover "+ids.length+" "+(filtro==="Parte"?"partes":"facturas")+" de "+camp.nombre+" a "+otra.nombre+"?")) return;
    setOcupado(true);
    const {error}=await db.rpc("repartir_campana",{ids,anterior:id,destino:otra.id,origen_tipo:filtro});
    setOcupado(false);
    if(error) {setAviso(error.message);return;}
    limpiar(); setAviso(ids.length+" registros movidos a "+otra.nombre); recargar();
  }
  async function documento(ruta:string){
    const {data,error}=await db.storage.from("documentos").createSignedUrl(ruta,120);
    if(error) return setAviso(error.message);
    window.location.assign(data.signedUrl);
  }
  const [modoApp,setModoApp]=useState(false);
  const cierres=datos?.id===id?datos.cierres||[]:[];
  const excel=!!cierres.length && !modoApp;
  const clave=(f:typeof cierres[number])=>f.finca_id || "excel-"+f.etiqueta;
  const opciones=excel?cierres.map(f=>({id:clave(f),nombre:f.etiqueta})):fincas.filter(f=>cultivo(f.nombre)===tipo);
  const seleccionados=cierres.filter(f=>!finca||clave(f)===finca);
  const avisos=seleccionados.flatMap(diferencias);
  const visibles = opciones.filter(f=>!finca || f.id===finca);
  const nombres = new Map(visibles.map(f=>[f.id,f.nombre]));
  const movimientos=(datos?.id===id?datos.lista:[]).filter(m=>nombres.has(m.finca));
  const partes=movimientos.filter(m=>m.origen==="Parte");
  const personas=new Map(partes.map(m=>[m.persona,m.trabajador]));
  const tareas=[...new Set(partes.map(m=>m.tarea))].sort();
  const lista=movimientos.filter(m=>(filtro==="Parte"?filtrarPartes(m,desde,hasta,tarea,persona):m.origen===filtro)
    && normal(m.fecha+" "+m.concepto+" "+m.campo).includes(normal(texto)));
  const marcados=new Set(marcas);
  const ids=lista.filter(m=>marcados.has(m.id)).map(m=>m.id);
  const areas = visibles.map(f=>superficies[normal(f.nombre)]);
  const area = areas.every(Boolean) ? areas.reduce((a,b)=>a+b,0) : undefined;
  const total = excel?historico(seleccionados,ha):resumen(movimientos,area,ha);
  const columnas = excel?seleccionados.map(f=>({titulo:f.etiqueta,valores:historico([f],ha)})):visibles.map((f,i)=>({titulo:f.nombre,valores:resumen(movimientos.filter(m=>m.finca===f.id),areas[i],ha)}));
  if (!excel && tipo==="Aguacate" && !finca && !opciones.some(f=>normal(f.nombre)==="melilla")) columnas.push({titulo:"Melilla",valores:new Map()});
  const sinCoste = movimientos.filter(m=>m.valor==null).length;
  const unidad = ha ? "€/ha" : "€";
  const selector=temporadas.map(c=><option key={c.id} value={c.id}>{titulo(c,hoy)}</option>);
  return <div className="space-y-4">
    <header className="card flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-xl">Resultados por campaña</h1>
        <p className="text-sm">{camp && camp.fecha_inicio+" a "+camp.fecha_fin}</p></div>
      <Link to="/facturas" className="btn">+ Factura</Link>
    </header>
    <section className="card space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Campaña"><select className="input" value={id} onChange={e=>{limpiar();setModoApp(false);setFinca("");setSeleccion(e.target.value);setPersona('');setTarea('');}}>{selector}</select></Field>
        <Field label="Cultivo"><select className="input" value={tipo} onChange={e=>{limpiar();setModoApp(false);setSeleccion("");setPersona("");setTarea("");setTipo(e.target.value); setFinca("");}}>
          <option>Aguacate</option><option>Mango</option><option>Otras</option></select></Field>
        <Field label="Finca"><select className="input" value={finca} onChange={e=>{limpiar();setPersona("");setTarea("");setFinca(e.target.value);}}>
          <option value="">Todas las fincas</option>{opciones.map(f=><option key={f.id} value={f.id}>{f.nombre}</option>)}</select></Field>
        <Field label="Vista"><select className="input" value={+ha} onChange={e=>setHa(e.target.value==="1")}>
          <option value="0">Importes totales</option><option value="1">Por hectárea</option></select></Field>
      </div>
      {!!cierres.length && <div className="flex flex-wrap gap-2">
        <button className={excel?"btn":"btn-ghost"} onClick={()=>{limpiar();setFinca("");setModoApp(false);}}>Cierre Excel</button>
        <button className={!excel?"btn":"btn-ghost"} onClick={()=>{limpiar();setFinca("");setModoApp(true);}}>Apuntes de la app</button>
      </div>}
    </section>
    {(cargando||calendario.cargando) && <p role="status">Consultando datos…</p>}
    {(error||calendario.error) && <p className="card" role="alert">{error||calendario.error} <button className="underline" onClick={()=>{recargar();calendario.recargar();}}>Reintentar</button></p>}
    {!camp && !calendario.cargando && <p className="card">Revisa Maestros → Campañas.</p>}
    {camp && !error && !calendario.error && datos?.id===id && <>
      <div className="grid gap-2 sm:grid-cols-3">{indicadores.map((k,i)=>
        <div key={k} className={i?"card":"rounded-xl bg-emerald-900 p-4 text-white"}>
          <div className="text-sm">{k} · {unidad}</div><div className="min-h-8 text-2xl font-bold tabular-nums">{mostrar(total.get(k))}</div>
        </div>)}</div>
      <section className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{camp.nombre}</h2>
          {!excel && <button className="cursor-pointer text-sm font-bold text-brand-700 underline" onClick={()=>document.getElementById("reparto")?.scrollIntoView()}>Asignar facturas y mano de obra ↓</button>}</div>
        {excel?<div className="space-y-2 text-sm"><p><b>Cierre histórico</b> · {cierres[0].origen}</p>
          <p>Los apuntes de la app se consultan aparte. Las celdas vacías indican datos no disponibles. {ha && "Importes en €/ha y producción en kg/ha."}</p>
          {!!avisos.length && <p className="rounded-lg bg-amber-50 p-2 text-amber-900">El desglose no coincide con los subtotales en {avisos.join(", ")}. Se mantienen los subtotales del Excel. El detalle de tareas se interpreta por hectárea.</p>}
        </div>:<p className="text-sm">Cálculo provisional con los apuntes disponibles. Las celdas vacías indican falta de datos. {ha && "Importes en €/ha y producción en kg/ha."}
          {tipo==="Aguacate" && !finca && " Melilla queda sin datos si no figura en tus fincas."}</p>}
        {!excel && !!sinCoste && <p className="text-sm text-amber-800">{sinCoste} apuntes sin valorar. Los totales afectados quedan vacíos.
          {" "}Gasto conocido en euros (parcial) {mostrar(resumen(movimientos.filter(m=>m.valor!=null)).get("Total gasto"))}</p>}
        <div className="max-h-[62vh] overflow-auto">
          <table className="w-full text-right text-sm tabular-nums">
            <thead className="sticky top-0 z-[2] bg-emerald-900 text-white"><tr>
              <th className="sticky left-0 bg-emerald-900 p-2 text-left">Concepto</th>
              {columnas.map(c=><th key={c.titulo} className="min-w-28 p-2">{c.titulo}</th>)}
              <th className="min-w-28 p-2">Total</th></tr></thead>
            <tbody>{filas.map(([k,n])=>{
              const banda = !n ? "bg-emerald-100 font-bold" : grupos[k] ? "bg-stone-100 font-semibold" : "bg-white";
              return <tr key={k} className={banda+" border-b border-stone-200"}>
                <th scope="row" style={{paddingLeft:8+10*n}} className={"sticky left-0 min-w-36 p-2 text-left font-[inherit] "+banda}>{k==="Kg cosechados" && ha ? "Kg/ha" : k}</th>
                {columnas.map(c=><td className="p-2" key={c.titulo}>{mostrar(c.valores.get(k))}</td>)}
                <td className="p-2 font-bold">{mostrar(total.get(k))}</td></tr>;
            })}</tbody>
          </table>
        </div>
      </section>
      {!excel && <section id="reparto" className="card scroll-mt-40 space-y-3">
        <h2 className="font-bold">Asignación de campaña · {lista.length} apuntes</h2>
        <div className="grid gap-2 sm:grid-cols-2" onChange={limpiar}>
          <Field label="Tipo de apunte"><select className="input" value={filtro} onChange={e=>{setFiltro(e.target.value);setTexto("");}}>
            <option value="Parte">Mano de obra</option><option>Factura</option><option>Movimiento</option><option>Venta</option><option>Kilos</option>
          </select></Field>
          <Field label="Buscar"><input className="input" placeholder="Concepto, proveedor…" value={texto} onChange={e=>setTexto(e.target.value)}/></Field>
          {filtro==="Parte" && <>
            <Field label="Desde"><input className="input" type="date" value={desde} onChange={e=>setDesde(e.target.value)}/></Field>
            <Field label="Hasta"><input className="input" type="date" value={hasta} onChange={e=>setHasta(e.target.value)}/></Field>
            <Field label="Tarea"><select className="input" value={tarea} onChange={e=>setTarea(e.target.value)}>
              <option value="">Todas</option>{tareas.map(t=><option key={t}>{t}</option>)}</select></Field>
            <Field label="Trabajador"><select className="input" value={persona} onChange={e=>setPersona(e.target.value)}>
              <option value="">Todos</option>{[...personas].sort((a,b)=>a[1].localeCompare(b[1])).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Field>
          </>}
        </div>
        {aviso && <p role="status" className="font-bold">{aviso}</p>}
        {otra && ["Parte","Factura"].includes(filtro) && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-green-50 p-3">
          <label><input type="checkbox" checked={!!lista.length && ids.length===lista.length} onChange={e=>setMarcas(e.target.checked?lista.map(m=>m.id):[])}/> Seleccionar los {lista.length} filtrados</label>
          <button className="btn" disabled={!ids.length||ocupado||cargando} onClick={()=>mover(ids)}>Mover {ids.length} a {otra.nombre}</button>
        </div>}
        {lista.slice(0,limite).map(m=><div key={m.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2 text-sm">
          <label className="flex items-center gap-2">
            {otra && ["Parte","Factura"].includes(filtro) && <input type="checkbox" checked={marcados.has(m.id)}
              onChange={e=>setMarcas(e.target.checked?[...marcas,m.id]:marcas.filter(k=>k!==m.id))}/>}
            <span><b>{m.fecha} · {nombres.get(m.finca)} · {m.campo}</b><br/>{m.concepto} {m.horas!=null && " · "+m.horas+" h"}</span>
          </label>
          {m.ruta && <button className="underline" onClick={()=>documento(m.ruta!)}>Ver documento</button>}
          <b>{m.valor!=null && mostrar(m.valor)+(m.origen==="Kilos"?" kg":" €")}</b>
        </div>)}
        {!lista.length && <p>Sin apuntes para esta selección.</p>}
        {lista.length>limite && <button className="btn-ghost" onClick={()=>setLimite(limite+30)}>Ver más</button>}
      </section>}
    </>}
  </div>;
}
