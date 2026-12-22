import { useState } from "react";
import { db } from "../../supabase";
import { Field,useCarga } from "../../ui";
import { leerCampanas } from "../../lib/leer-resultados";
import { iso } from "../../lib/format";

export default function Campanas(){
  const {datos,error,recargar,cargando}=useCarga(leerCampanas,[]);
  const [tipo,setTipo]=useState("Aguacate");
  const [msg,setMsg]=useState("");
  const [activo,setActivo]=useState(false);
  const hoy=iso(new Date());
  const filas=(datos||[]).filter(c=>c.cultivo_campo===tipo);
  return <section className="card space-y-4">
    <h2 className="font-bold">Campañas por cultivo</h2>
    <p>La campaña actual es la que incluye hoy. Las fechas del mismo cultivo no pueden solaparse. Los partes históricos sin asignación explícita se agrupan por fecha.</p>
    <select aria-label="Cultivo" className="input" value={tipo} onChange={e=>{setTipo(e.target.value);setMsg("");}}>
      <option>Aguacate</option><option>Mango</option><option>Otras</option>
    </select>
    <p role="status">{error || msg}</p>
    {[...filas,null].map(c=><form key={tipo+(c?.id||"alta")+(c?.nombre||"")} className="space-y-2 border-t pt-3" onSubmit={async e=>{
      e.preventDefault();
      const form=e.currentTarget,datos=new FormData(form);
      const fila={nombre:String(datos.get("nombre")).trim(),fecha_inicio:String(datos.get("inicio")),fecha_fin:String(datos.get("fin")),cultivo_campo:tipo};
      if(!fila.nombre || fila.fecha_fin<fila.fecha_inicio) return setMsg("Revisa el nombre y las fechas.");
      setActivo(true);
      const q=db.from("campanas");
      const {error}=await (c?q.update(fila).eq("id",c.id):q.insert(fila)).select("id").single();
      setActivo(false);
      if(error) return setMsg(error.code==="23505"?"El nombre ya existe.":error.message);
      if(!c) form.reset();
      setMsg("Campaña guardada."); recargar();
    }}>
      <b>{!c?"Nueva campaña":c.fecha_inicio>hoy?"Próxima":c.fecha_fin<hoy?"Finalizada":"Actual"}</b>
      <div className="grid items-end gap-2 sm:grid-cols-4">
        <Field label="Nombre"><input required name="nombre" className="input" defaultValue={c?.nombre}/></Field>
        <Field label="Inicio"><input required type="date" name="inicio" className="input" defaultValue={c?.fecha_inicio}/></Field>
        <Field label="Fin"><input required type="date" name="fin" className="input" defaultValue={c?.fecha_fin}/></Field>
        <button className="btn" disabled={activo||cargando}>{c?"Guardar":"Crear"}</button>
      </div>
    </form>)}
  </section>;
}
