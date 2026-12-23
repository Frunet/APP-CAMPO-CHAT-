import { useEffect, useRef, useState } from "react";
import LecturaLocal from "../components/LecturaLocal";
import { ajustes,piloto } from "../lib/ia-local";
import { useAuth } from "../auth";
import { Field,useCarga } from "../ui";
import { Link, Navigate } from "../router";
import { gastosFactura, sugerirGasto } from "../lib/gastos-factura";
import { iso } from "../lib/format";
import { cultivo,titulo,vigentes } from "../lib/resultados";
import { leerCampanas } from "../lib/leer-resultados";
import { db } from "../supabase";

const grupos:Record<string,string> = {
  Insumos:"insumos", Suministros:"suministros", Consumibles:"consumibles", "Mano de obra":"mano_obra",
  "Reparaciones y mantenimiento":"reparaciones", "Otros gastos":"otros_gastos",
  "Personal fijo":"personal_fijo","Servicios profesionales":"servicios_profesionales"
};

export default function Facturas() {
  const { fincas, puedeRegistrar, perfil, puedeGestionar } = useAuth();
  const usuario = perfil!.id;
  const formulario=useRef<HTMLFormElement>(null);
  const lectura=piloto && ajustes().activo && !!ajustes().vision;
  const {datos,error:fallo,cargando}=useCarga(leerCampanas,[]);
  const [temporada,setTemporada]=useState("");
  const [subido,setSubido]=useState(false);
  const [ocupado,setOcupado]=useState(false);
  const [id, setId] = useState("");
  const [error, setError] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [imagen, setImagen] = useState("");
  const [guardada, setGuardada] = useState(false);
  const [finca, setFinca] = useState(fincas.length === 1 ? fincas[0].id : "");
  const [concepto, setConcepto] = useState("");
  const [manual, setManual] = useState<{ tarea: string; subtarea: string } | null>(null);
  const hoy=iso(new Date());
  const opcionesCampana=vigentes(datos||[],cultivo(fincas.find(f=>f.id===finca)?.nombre||""),hoy);
  const campana=temporada || opcionesCampana.find(c=>c.fecha_fin>=hoy)?.id || "";
  const propuesta = sugerirGasto(concepto);
  const { tarea, subtarea } = manual ?? propuesta ?? { tarea: "", subtarea: "" };
  const opciones = gastosFactura.find(g => g.tarea === tarea)?.opciones ?? [];

  useEffect(() => {
    const url = archivo ? URL.createObjectURL(archivo) : "";
    setImagen(url);
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [archivo]);

  if (!puedeRegistrar) return <Navigate to="/ayer" />;

  function cambiarDocumento(file: File | null) {
    setArchivo(file);
    setId(crypto.randomUUID());
    setError("");
    setTemporada("");
    setSubido(false);
    setGuardada(false);
    setConcepto("");
    setManual(null);
    setFinca(fincas.length === 1 ? fincas[0].id : "");
  }

  return <div className="mx-auto max-w-3xl space-y-4">
    <div className="flex items-center justify-between gap-3">
      <h1 className="text-xl">Facturas de campo</h1>
      <Link to="/ayer" className="btn-ghost">Volver</Link>
    </div>
    <section className="card space-y-3">
      <p className="text-sm">Se guardarán el gasto y el documento en la finca seleccionada. Revisa la clasificación antes de confirmar.</p>
      {lectura && <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-950">La lectura con IA se hace en este ordenador. Para probarla, elige una foto y pulsa «Leer foto con IA local». El botón «Guardar factura» registra un gasto real en la base compartida.</p>}
      {!archivo ? <div className="flex flex-wrap gap-2">
        <label className="btn cursor-pointer">Hacer foto<input className="sr-only" type="file" accept="image/*" capture="environment" onChange={e => cambiarDocumento(e.target.files?.[0] ?? null)} /></label>
        <label className="btn-ghost cursor-pointer">Elegir foto o PDF<input className="sr-only" type="file" accept="image/*,.pdf" onChange={e => cambiarDocumento(e.target.files?.[0] ?? null)} /></label>
      </div> : <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <a className="break-all font-bold text-brand-700 underline" href={imagen} target="_blank" rel="noreferrer">{archivo.name}</a>
          <button type="button" className="btn-ghost" disabled={ocupado} onClick={() => cambiarDocumento(null)}>{guardada?"Nueva factura":"Cambiar documento"}</button>
        </div>
        {imagen && archivo.type.startsWith("image/") && <img src={imagen} alt="Factura" className="max-h-80 w-full object-contain" />}
      </>}
    </section>
    <form ref={formulario} className="card space-y-4" onSubmit={async e=>{
      e.preventDefault();
      if(!archivo || !campana || ocupado || guardada) return;
      const form=new FormData(e.currentTarget);
      const importe=Number(String(form.get("importe")).replace(",","."));
      const proveedor=String(form.get("proveedor")).trim(),numero=String(form.get("numero")).trim();
      if(!proveedor || !numero || !Number.isFinite(importe) || importe<=0) return setError("Revisa proveedor, número e importe.");
      if(!/^(image\/(jpeg|png|webp|heic|heif)|application\/pdf)$/.test(archivo.type) || !archivo.size || archivo.size>20*1024*1024)
        return setError("Usa una foto JPG, PNG, WebP, HEIC o un PDF de hasta 20 MB.");
      setOcupado(true); setError("");
      try {
        if(!subido){
          const literal=(s:string)=>s.replace(/[\\%_]/g,"\\$&");
          const {data,error:consulta}=await db.from("gastos").select("id").ilike("numero_factura",literal(numero)).ilike("proveedor",literal(proveedor)).limit(1);
          if(consulta) throw consulta;
          if(data?.length) throw new Error("Ya existe esa factura del proveedor.");
          const {error}=await db.storage.from("documentos").upload("campo/"+usuario+"/"+id,archivo,{upsert:false});
          if(error) throw error;
          setSubido(true);
        }
        const {error}=await db.rpc("factura_campo",{datos:{
          id,proveedor,numero,fecha:form.get("fecha"),importe,finca,campana,grupo:grupos[tarea],subtarea,
          concepto:concepto.trim() || subtarea || tarea,nombre:archivo.name,mime:archivo.type,bytes:archivo.size
        }});
        if(error) throw error;
        setGuardada(true);
      } catch(err) {
        const fallo=err as {code?:string;message?:string};
        setError(fallo.code==="23505"?"Ya existe esa factura.":fallo.message || "No se pudo guardar la factura.");
      } finally { setOcupado(false); }
    }}>
      <fieldset disabled={ocupado||guardada} className="min-w-0 space-y-4">
      <h2 className="font-extrabold">Clasificación del gasto</h2>
      {lectura && archivo?.type.startsWith("image/") && !guardada && <LecturaLocal key={id} archivo={archivo} aplicar={r=>{
        for(const k of ["numero","proveedor","fecha","importe"] as const){
          const input=formulario.current?.elements.namedItem(k);
          if(input instanceof HTMLInputElement && !input.value && r[k]) input.value=r[k];
        }
        if(!concepto)setConcepto(r.concepto);
      }}/>}
      <Field label="Concepto de la factura">
        <input className="input" placeholder="Ej. Reparación de tractor" value={concepto}
          onChange={e => setConcepto(e.target.value)} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Tarea *">
          <select className="input" required value={tarea} onChange={e => setManual({ tarea: e.target.value, subtarea: "" })}>
            <option value="">Elige la tarea</option>
            {gastosFactura.map(g => <option key={g.tarea}>{g.tarea}</option>)}
          </select>
        </Field>
        <Field label={opciones.length ? "Subtarea *" : "Subtarea"}>
          <select className="input" required={!!opciones.length} disabled={!opciones.length} value={subtarea}
            onChange={e => setManual({ tarea, subtarea: e.target.value })}>
            <option value="">{!tarea ? "Elige primero la tarea" : opciones.length ? "Elige la subtarea" : "Sin subtareas"}</option>
            {opciones.map(([nombre]) => <option key={nombre}>{nombre}</option>)}
          </select>
        </Field>
      </div>
      <p role="status" className="rounded-lg bg-green-50 p-2 text-sm text-brand-900">
        {manual ? "Selección manual" : propuesta ? "Sugerencia según el concepto" : "Selecciona la clasificación del gasto"}
        {tarea && <b> · {[tarea, subtarea].filter(Boolean).join(" → ")}</b>}
        {manual && propuesta && <button type="button" className="ml-2 underline" onClick={() => { setManual(null); setGuardada(false); }}>Usar sugerencia</button>}
      </p>
      {archivo && <>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Finca *"><select className="input" required value={finca} onChange={e => {setFinca(e.target.value); setTemporada("");}}>
            <option value="">Selecciona finca</option>
            {fincas.map(f => <option key={f.id} value={f.id}>{f.nombre}</option>)}
          </select></Field>
          <Field label="Número de factura *"><input required name="numero" className="input"/></Field>
          <Field label="Proveedor *"><input required name="proveedor" className="input" /></Field>
          <Field label="Fecha"><input required name="fecha" type="date" className="input" defaultValue={lectura && archivo.type.startsWith("image/")?"":iso(new Date())} /></Field>
          <Field label="Base sin IVA (€) *"><input name="importe" required inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" className="input" placeholder="0,00" /></Field>
          <Field label="Campaña de cosecha"><select required disabled={!finca || cargando} className="input" value={campana} onChange={e=>setTemporada(e.target.value)}>
            <option value="" disabled>{!finca?"Elige finca":cargando?"Cargando…":"Elige campaña"}</option>
            {finca && opcionesCampana.map(c=><option key={c.id} value={c.id}>{titulo(c,hoy)}</option>)}
          </select></Field>
        </div>
        {fallo && <p role="alert">{fallo}</p>}
        {finca && !cargando && !campana && <p>No hay campaña activa. Revisa Maestros → Campañas.</p>}
        <button type="submit" className="btn" disabled={!campana}>{ocupado?"Guardando…":guardada?"Guardada":"Guardar factura"}</button>
      </>}
      </fieldset>
        {error && <p role="alert">{error}</p>}
        {guardada && puedeGestionar && <Link className="ml-3 underline" to="/resultados">Ver resultados</Link>}
        {guardada && <p role="status" className="text-sm font-bold text-brand-700">Factura guardada · {opcionesCampana.find(c=>c.id===campana)?.nombre} · {fincas.find(f => f.id === finca)?.nombre} · {[tarea, subtarea].filter(Boolean).join(" → ")}</p>}
    </form>
    <details className="card">
      <summary className="cursor-pointer font-bold text-brand-700">Ver catálogo de tareas y subtareas</summary>
      {gastosFactura.map(g => <div key={g.tarea} className="mt-3 border-t border-stone-200 pt-2 text-sm">
        <b>{g.tarea}</b>
        <p>{g.opciones.map(([nombre]) => nombre).join(" · ") || "Sin subtareas"}</p>
      </div>)}
    </details>
  </div>;
}
