import { useMemo, useState } from "react";
import { useAuth } from "../auth";
import { db } from "../supabase";
import { Field, msgError, useCarga } from "../ui";
import { iso, fecha, num } from "../lib/format";

type FilaCosecha = { id: string; fecha: string; finca_id: string; finca: string; cultivo: string; variedad: string | null; kg: number; observaciones: string | null };
const decimal = (v: string) => Number(v.trim().replace(",", "."));

export default function Cosechas() {
  const { fincas, puedeRegistrar, cargando: authCargando } = useAuth();
  const hoy = iso(new Date());
  const [desde, setDesde] = useState(`${hoy.slice(0, 7)}-01`), [hasta, setHasta] = useState(hoy), [finca, setFinca] = useState(""), [cultivo, setCultivo] = useState("");
  const [editando, setEditando] = useState<string | null>(null), [kgEditado, setKgEditado] = useState(""), [mensaje, setMensaje] = useState(""), [errorGuardar, setErrorGuardar] = useState("");
  const { datos, error, cargando, recargar } = useCarga(async () => {
    if (!desde || !hasta || hasta < desde) throw new Error("Revisa el periodo.");
    let q = db.from("cosechas").select("id,fecha,finca_id,cultivo,variedad,kg,observaciones,fincas(nombre)").gte("fecha", desde).lte("fecha", hasta).order("fecha", { ascending: false }).order("cultivo");
    if (finca) q = q.eq("finca_id", finca);
    const r = await q;
    if (r.error) throw new Error(r.error.message);
    return (r.data ?? []).map((x: any) => ({ id: x.id, fecha: x.fecha, finca_id: x.finca_id, finca: x.fincas?.nombre ?? "", cultivo: x.cultivo, variedad: x.variedad, kg: Number(x.kg), observaciones: x.observaciones })) as FilaCosecha[];
  }, [desde, hasta, finca]);
  const cultivos = [...new Set((datos ?? []).map((x) => x.cultivo))].sort((a, b) => a.localeCompare(b, "es"));
  const filas = useMemo(() => (datos ?? []).filter((x) => !cultivo || x.cultivo === cultivo), [datos, cultivo]);
  const total = filas.reduce((s, x) => s + x.kg, 0);

  async function guardar(f: FilaCosecha) {
    const kg = decimal(kgEditado);
    if (!Number.isFinite(kg) || kg <= 0 || kg > 10_000_000) { setErrorGuardar("Los kilos deben ser mayores que cero."); return; }
    setErrorGuardar(""); setMensaje(""); setEditando(f.id);
    const r = await db.from("cosechas").update({ kg }).eq("id", f.id).select("id");
    if (r.error || !r.data?.length) setErrorGuardar(r.error ? msgError(r.error) : "No se pudo actualizar la cosecha.");
    else { setMensaje("Kilos actualizados."); setEditando(null); recargar(); }
    setEditando(null);
  }

  if (authCargando) return null;
  return <div className="mx-auto max-w-6xl space-y-4">
    <h1 className="text-xl font-semibold">Cosechas</h1>
    <p className="text-sm text-stone-500">Tabla independiente de kilos cosechados por fecha, finca, cultivo y variedad.</p>
    <div className="card grid gap-3 sm:grid-cols-4">
      <Field label="Desde"><input type="date" className="input" value={desde} onChange={(e) => setDesde(e.target.value)} /></Field>
      <Field label="Hasta"><input type="date" className="input" value={hasta} onChange={(e) => setHasta(e.target.value)} /></Field>
      <Field label="Finca"><select className="input" value={finca} onChange={(e) => setFinca(e.target.value)}><option value="">Todas</option>{fincas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></Field>
      <Field label="Cultivo"><select className="input" value={cultivo} onChange={(e) => setCultivo(e.target.value)}><option value="">Todos</option>{cultivos.map((x) => <option key={x}>{x}</option>)}</select></Field>
    </div>
    {error && <p role="alert" className="card text-red-700">{error}</p>}
    {errorGuardar && <p role="alert" className="card text-red-700">{errorGuardar}</p>}
    {mensaje && <p role="status" className="card text-green-800">{mensaje}</p>}
    <div className="flex flex-wrap items-center gap-3 text-sm text-stone-600"><span>{cargando ? "Cargando…" : `${filas.length} registro(s)`} · <b>{num(total, 2)} kg</b></span></div>
    <div className="card overflow-x-auto p-0">
      <table className="w-full min-w-[42rem]"><thead><tr>{["Fecha", "Finca", "Cultivo", "Variedad", "Kg", "Observaciones", "Acción"].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
        <tbody>{filas.map((f) => <tr key={f.id}><td className="td">{fecha(f.fecha)}</td><td className="td">{f.finca}</td><td className="td">{f.cultivo}</td><td className="td">{f.variedad ?? "—"}</td><td className="td text-right">{editando === f.id ? <input autoFocus inputMode="decimal" className="input input-sm !w-28 text-right" value={kgEditado} onChange={(e) => setKgEditado(e.target.value)} /> : num(f.kg, 2)}</td><td className="td">{f.observaciones ?? ""}</td><td className="td whitespace-nowrap">{puedeRegistrar && (editando === f.id ? <><button type="button" className="text-green-800 underline" onClick={() => guardar(f)}>Guardar</button> · <button type="button" className="underline" onClick={() => setEditando(null)}>Cancelar</button></> : <button type="button" className="text-green-800 underline" onClick={() => { setEditando(f.id); setKgEditado(String(f.kg)); setErrorGuardar(""); }}>Editar kg</button>)}</td></tr>)}</tbody>
      </table>
      {!filas.length && !cargando && <p className="p-4 text-sm text-stone-500">No hay cosechas para estos filtros.</p>}
    </div>
  </div>;
}
