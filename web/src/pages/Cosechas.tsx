import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth";
import { db } from "../supabase";
import { Field, msgError, useCarga } from "../ui";
import { iso, fecha, num } from "../lib/format";

type FilaCosecha = { id: string; fecha: string; finca_id: string; finca: string; cultivo: string; variedad: string | null; kg: number; observaciones: string | null };
type OpcionCultivo = { id: string; cultivo: string; variedad: string | null };
type FilaDetalle = { id: string; fecha: string; finca: string; cultivo: string; variedad: string | null; kg: number; destrio_kg: number; calibres: Record<string, number>; albaran: string | null };
const decimal = (v: string) => Number(v.trim().replace(",", "."));

export default function Cosechas() {
  const { fincas, puedeGestionarCosechas, cargando: authCargando } = useAuth();
  const hoy = iso(new Date());
  const [desde, setDesde] = useState(`${hoy.slice(0, 7)}-01`), [hasta, setHasta] = useState(hoy), [finca, setFinca] = useState(""), [cultivo, setCultivo] = useState("");
  const [editando, setEditando] = useState<string | null>(null), [kgEditado, setKgEditado] = useState(""), [obsEditada, setObsEditada] = useState(""), [mensaje, setMensaje] = useState(""), [errorGuardar, setErrorGuardar] = useState("");
  const [nueva, setNueva] = useState({ fecha: hoy, finca_id: fincas[0]?.id ?? "", cultivo: "", variedad: "", kg: "", observaciones: "" });
  const [catalogo, setCatalogo] = useState<OpcionCultivo[]>([]);
  useEffect(() => {
    if (!nueva.finca_id && fincas[0]) setNueva((x) => ({ ...x, finca_id: fincas[0].id }));
  }, [fincas, nueva.finca_id]);
  useEffect(() => {
    db.from("cultivos_maestro").select("id,cultivo,variedad").eq("activo", true).order("cultivo").order("variedad")
      .then(({ data }) => setCatalogo((data ?? []) as OpcionCultivo[]));
  }, []);
  const { datos, error, cargando, recargar } = useCarga(async () => {
    if (!desde || !hasta || hasta < desde) throw new Error("Revisa el periodo.");
    let q = db.from("cosechas").select("id,fecha,finca_id,cultivo,variedad,kg,observaciones,fincas(nombre)").gte("fecha", desde).lte("fecha", hasta).order("fecha", { ascending: false }).order("cultivo");
    if (finca) q = q.eq("finca_id", finca);
    const r = await q;
    if (r.error) throw new Error(r.error.message);
    return (r.data ?? []).map((x: any) => ({ id: x.id, fecha: x.fecha, finca_id: x.finca_id, finca: x.fincas?.nombre ?? "", cultivo: x.cultivo, variedad: x.variedad, kg: Number(x.kg), observaciones: x.observaciones })) as FilaCosecha[];
  }, [desde, hasta, finca]);
  const { datos: detalles, error: errorDetalles, cargando: cargandoDetalles } = useCarga(async () => {
    let q = db.from("cosechas_detalle").select("id,fecha,cultivo,variedad,kg,destrio_kg,calibres,albaran,fincas(nombre)").gte("fecha", desde).lte("fecha", hasta).order("fecha", { ascending: false }).order("albaran");
    if (finca) q = q.eq("finca_id", finca);
    const r = await q;
    if (r.error) throw new Error(r.error.message);
    return (r.data ?? []).map((x: any) => ({ id: x.id, fecha: x.fecha, finca: x.fincas?.nombre ?? "", cultivo: x.cultivo, variedad: x.variedad, kg: Number(x.kg), destrio_kg: Number(x.destrio_kg ?? 0), calibres: x.calibres ?? {}, albaran: x.albaran })) as FilaDetalle[];
  }, [desde, hasta, finca]);
  const cultivos = [...new Set((datos ?? []).map((x) => x.cultivo))].sort((a, b) => a.localeCompare(b, "es"));
  const productos = [...new Set(catalogo.map((x) => x.cultivo))].sort((a, b) => a.localeCompare(b, "es"));
  const variedades = catalogo.filter((x) => x.cultivo === nueva.cultivo && x.variedad).map((x) => x.variedad as string);
  const filas = useMemo(() => (datos ?? []).filter((x) => !cultivo || x.cultivo === cultivo), [datos, cultivo]);
  const total = filas.reduce((s, x) => s + x.kg, 0);
  const totalDetalle = (detalles ?? []).reduce((s, x) => s + x.kg, 0);
  const calibreTexto = (x: Record<string, number>) => Object.entries(x).map(([k, v]) => `${k}: ${num(v, 1)}%`).join(" · ");

  async function guardar(f: FilaCosecha) {
    const kg = decimal(kgEditado);
    if (!Number.isFinite(kg) || kg <= 0 || kg > 10_000_000) { setErrorGuardar("Los kilos deben ser mayores que cero."); return; }
    setErrorGuardar(""); setMensaje(""); setEditando(f.id);
    const r = await db.from("cosechas").update({ kg, observaciones: obsEditada.trim() || null }).eq("id", f.id).select("id");
    if (r.error || !r.data?.length) setErrorGuardar(r.error ? msgError(r.error) : "No se pudo actualizar la cosecha.");
    else { setMensaje("Kilos actualizados."); setEditando(null); recargar(); }
    setEditando(null);
  }

  async function crear(ev: React.FormEvent) {
    ev.preventDefault(); setErrorGuardar(""); setMensaje("");
    const kg = decimal(nueva.kg);
    if (!nueva.fecha || !nueva.finca_id || !nueva.cultivo.trim() || !Number.isFinite(kg) || kg <= 0 || kg > 10_000_000) { setErrorGuardar("Completa finca, cultivo y unos kilos válidos."); return; }
    const r = await db.from("cosechas").insert({ fecha: nueva.fecha, finca_id: nueva.finca_id, cultivo: nueva.cultivo.trim(), variedad: nueva.variedad.trim() || null, kg, observaciones: nueva.observaciones.trim() || null, origen: "manual" }).select("id");
    if (r.error) setErrorGuardar(msgError(r.error));
    else { setMensaje("Cosecha añadida."); setNueva((x) => ({ ...x, cultivo: "", variedad: "", kg: "", observaciones: "" })); recargar(); }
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
    {puedeGestionarCosechas && <details className="card" open>
      <summary className="cursor-pointer font-medium text-brand-700">＋ Añadir cosecha</summary>
      <form onSubmit={crear} className="mt-3 grid gap-3 sm:grid-cols-3">
        <Field label="Fecha *"><input type="date" className="input" value={nueva.fecha} onChange={(e) => setNueva((x) => ({ ...x, fecha: e.target.value }))} /></Field>
        <Field label="Finca *"><select className="input" value={nueva.finca_id} onChange={(e) => setNueva((x) => ({ ...x, finca_id: e.target.value }))}><option value="">Elige…</option>{fincas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></Field>
        <Field label="Producto *"><select required className="input" value={nueva.cultivo} onChange={(e) => setNueva((x) => ({ ...x, cultivo: e.target.value, variedad: "" }))}><option value="">Elige…</option>{productos.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Variedad"><select className="input" value={nueva.variedad} onChange={(e) => setNueva((x) => ({ ...x, variedad: e.target.value }))}><option value="">Sin variedad</option>{variedades.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Kg *"><input inputMode="decimal" className="input" value={nueva.kg} onChange={(e) => setNueva((x) => ({ ...x, kg: e.target.value }))} placeholder="0" /></Field>
        <Field label="Observaciones"><input className="input" value={nueva.observaciones} onChange={(e) => setNueva((x) => ({ ...x, observaciones: e.target.value }))} placeholder="Sector 10…" /></Field>
        <div className="col-span-full"><button className="btn">Guardar cosecha</button></div>
      </form>
    </details>}
    {error && <p role="alert" className="card text-red-700">{error}</p>}
    {errorGuardar && <p role="alert" className="card text-red-700">{errorGuardar}</p>}
    {mensaje && <p role="status" className="card text-green-800">{mensaje}</p>}
    <div className="flex flex-wrap items-center gap-3 text-sm text-stone-600"><span>{cargando ? "Cargando…" : `${filas.length} registro(s)`} · <b>{num(total, 2)} kg</b></span></div>
    <div className="card overflow-x-auto p-0">
      <table className="w-full min-w-[42rem]"><thead><tr>{["Fecha", "Finca", "Cultivo", "Variedad", "Kg", "Observaciones", "Acción"].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
        <tbody>{filas.map((f) => <tr key={f.id}><td className="td">{fecha(f.fecha)}</td><td className="td">{f.finca}</td><td className="td">{f.cultivo}</td><td className="td">{f.variedad ?? "—"}</td><td className="td text-right">{editando === f.id ? <input autoFocus inputMode="decimal" className="input input-sm !w-28 text-right" value={kgEditado} onChange={(e) => setKgEditado(e.target.value)} /> : num(f.kg, 2)}</td><td className="td">{editando === f.id ? <input className="input input-sm min-w-48" value={obsEditada} onChange={(e) => setObsEditada(e.target.value)} /> : f.observaciones ?? ""}</td><td className="td whitespace-nowrap">{puedeGestionarCosechas && (editando === f.id ? <><button type="button" className="text-green-800 underline" onClick={() => guardar(f)}>Guardar</button> · <button type="button" className="underline" onClick={() => setEditando(null)}>Cancelar</button></> : <button type="button" className="text-green-800 underline" onClick={() => { setEditando(f.id); setKgEditado(String(f.kg)); setObsEditada(f.observaciones ?? ""); setErrorGuardar(""); }}>Editar</button>)}</td></tr>)}</tbody>
      </table>
      {!filas.length && !cargando && <p className="p-4 text-sm text-stone-500">No hay cosechas para estos filtros.</p>}
    </div>
    {(errorDetalles || (detalles ?? []).length > 0) && <section className="card space-y-4 border-2 border-brand-600 bg-emerald-50/70 p-4 sm:p-5">
      <div><h2 className="text-xl font-extrabold text-brand-900">📊 Detalle de calibres</h2><p className="mt-1 text-sm text-stone-700">Los calibres se expresan en porcentaje y el destrío en kilos.</p></div>
      {!errorDetalles && <div className="grid grid-cols-2 gap-2 sm:grid-cols-3"><div className="rounded-xl bg-white p-3 shadow-sm"><div className="text-xs font-medium text-stone-500">Líneas</div><div className="text-xl font-bold text-brand-900">{detalles?.length ?? 0}</div></div><div className="rounded-xl bg-white p-3 shadow-sm"><div className="text-xs font-medium text-stone-500">Kg detallados</div><div className="text-xl font-bold text-brand-900">{num(totalDetalle, 2)}</div></div><div className="rounded-xl bg-white p-3 shadow-sm"><div className="text-xs font-medium text-stone-500">Destrío kg</div><div className="text-xl font-bold text-red-700">{num((detalles ?? []).reduce((s, x) => s + x.destrio_kg, 0), 2)}</div></div></div>}
      {cargandoDetalles && <p className="text-sm text-stone-600">Cargando detalle…</p>}
      {errorDetalles ? <p role="alert" className="text-red-700">{errorDetalles}</p> : <>
        <div className="grid gap-3 md:hidden">{(detalles ?? []).map((x) => <article key={x.id} className="rounded-xl border border-emerald-200 bg-white p-3 shadow-sm"><div className="flex items-start justify-between gap-3"><div><div className="font-bold text-brand-900">{x.cultivo} · {x.variedad ?? "Sin variedad"}</div><div className="text-sm text-stone-600">{fecha(x.fecha)} · {x.albaran ?? "Sin albarán"}</div></div><div className="text-right"><div className="text-lg font-extrabold">{num(x.kg, 2)} kg</div><div className="text-sm font-semibold text-red-700">Destrío: {num(x.destrio_kg, 2)} kg</div></div></div><div className="mt-3 rounded-lg bg-emerald-50 p-2 text-sm font-medium leading-6 text-stone-800"><span className="font-bold text-brand-900">Calibres:</span> {calibreTexto(x.calibres) || "Sin datos"}</div></article>)}</div>
        <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[58rem] text-sm"><thead><tr>{["Fecha", "Finca", "Albarán", "Producto", "Variedad", "Kg", "Destrío kg", "Calibres (%)"].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead><tbody>{(detalles ?? []).map((x) => <tr key={x.id}><td className="td">{fecha(x.fecha)}</td><td className="td">{x.finca}</td><td className="td">{x.albaran ?? "—"}</td><td className="td">{x.cultivo}</td><td className="td">{x.variedad ?? "—"}</td><td className="td text-right font-semibold">{num(x.kg, 2)}</td><td className="td text-right font-semibold text-red-700">{num(x.destrio_kg, 2)}</td><td className="td font-medium">{calibreTexto(x.calibres) || "—"}</td></tr>)}</tbody></table></div>
      </>}
    </section>}
  </div>;
}
