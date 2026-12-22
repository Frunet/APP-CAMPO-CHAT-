import { leerCajas, resumenCajas } from "../lib/cajas";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth";
import { db } from "../supabase";
import { Field, msgError, useCarga } from "../ui";
import { iso, fecha, num } from "../lib/format";

type FilaCosecha = { id: string; fecha: string; finca_id: string; finca: string; cultivo: string; variedad: string | null; kg: number; cajas: number | null; observaciones: string | null };
type OpcionCultivo = { id: string; cultivo: string; variedad: string | null };
type FilaDetalle = { id: string; fecha: string; finca: string; cultivo: string; variedad: string | null; kg: number; destrio_kg: number; calibres: Record<string, number>; albaran: string | null };
type LineaExcel = { fecha: string; kg: number; destrio_kg: number; calibres: Record<string, number>; albaran: string | null; variedad: string | null };
const decimal = (v: string) => Number(v.trim().replace(",", "."));
const clavesCalibre = ["14+", "16", "18", "20", "22", "24", "26-28", "30-32"];
const limpio = (v: unknown) => String(v ?? "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function fechaExcel(v: unknown): string {
  if (typeof v === "number") return new Date(Date.UTC(1899, 11, 30) + v * 86400000).toISOString().slice(0, 10);
  if (v instanceof Date) return `${v.getUTCFullYear()}-${String(v.getUTCMonth() + 1).padStart(2, "0")}-${String(v.getUTCDate()).padStart(2, "0")}`;
  const s = String(v ?? "").trim();
  const m = /^(\d{1,2})[-\/]([0-9]{1,2})[-\/]?(\d{2,4})?$/.exec(s);
  if (!m) return "";
  const y = (m[3] ?? "2026").length === 2 ? `20${m[3]}` : (m[3] ?? "2026");
  return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

export default function Cosechas() {
  const { fincas, puedeGestionarCosechas, cargando: authCargando } = useAuth();
  const hoy = iso(new Date());
  const inicio30Dias = iso(new Date(Date.now() - 30 * 86400000));
  const [desde, setDesde] = useState(inicio30Dias), [hasta, setHasta] = useState(hoy), [finca, setFinca] = useState(""), [cultivo, setCultivo] = useState("");
  const [editando, setEditando] = useState<string | null>(null), [cajasEditadas, setCajasEditadas] = useState(""), [kgEditado, setKgEditado] = useState(""), [obsEditada, setObsEditada] = useState(""), [mensaje, setMensaje] = useState(""), [errorGuardar, setErrorGuardar] = useState("");
  const [editandoDetalle, setEditandoDetalle] = useState<string | null>(null), [kgDetalleEditado, setKgDetalleEditado] = useState(""), [destrioDetalleEditado, setDestrioDetalleEditado] = useState(""), [albaranDetalleEditado, setAlbaranDetalleEditado] = useState("");
  const [nueva, setNueva] = useState({ fecha: hoy, finca_id: fincas[0]?.id ?? "", cultivo: "", variedad: "", kg: "", cajas: "", observaciones: "" });
  const [catalogo, setCatalogo] = useState<OpcionCultivo[]>([]);
  const [excel, setExcel] = useState<LineaExcel[]>([]), [excelNombre, setExcelNombre] = useState(""), [excelError, setExcelError] = useState(""), [subiendoExcel, setSubiendoExcel] = useState(false);
  useEffect(() => {
    if (!nueva.finca_id && fincas[0]) setNueva((x) => ({ ...x, finca_id: fincas[0].id }));
  }, [fincas, nueva.finca_id]);
  useEffect(() => {
    db.from("cultivos_maestro").select("id,cultivo,variedad").eq("activo", true).order("cultivo").order("variedad")
      .then(({ data }) => setCatalogo((data ?? []) as OpcionCultivo[]));
  }, []);
  const { datos, error, cargando, recargar } = useCarga(async () => {
    if (!desde || !hasta || hasta < desde) throw new Error("Revisa el periodo.");
    let q = db.from("cosechas").select("id,fecha,finca_id,cultivo,variedad,kg,cajas,observaciones,fincas(nombre)").gte("fecha", desde).lte("fecha", hasta).order("fecha", { ascending: false }).order("cultivo");
    if (finca) q = q.eq("finca_id", finca);
    const r = await q;
    if (r.error) throw new Error(r.error.message);
    return (r.data ?? []).map((x: any) => ({ id: x.id, fecha: x.fecha, finca_id: x.finca_id, finca: x.fincas?.nombre ?? "", cultivo: x.cultivo, variedad: x.variedad, kg: Number(x.kg), cajas: x.cajas, observaciones: x.observaciones })) as FilaCosecha[];
  }, [desde, hasta, finca]);
  const { datos: detalles, error: errorDetalles, cargando: cargandoDetalles, recargar: recargarDetalles } = useCarga(async () => {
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
  const totalDestrio = (detalles ?? []).reduce((s, x) => s + x.destrio_kg, 0);
  const porcentajeDestrio = totalDetalle > 0 ? (totalDestrio / totalDetalle) * 100 : 0;
  const calibreTexto = (x: Record<string, number>) => Object.entries(x).map(([k, v]) => `${k}: ${num(v, 1)}%`).join(" · ");

  async function guardar(f: FilaCosecha) {
    const kg = decimal(kgEditado);
    let cajas: number | null;
    try { cajas = leerCajas(cajasEditadas); }
    catch (e) { setErrorGuardar((e as Error).message); return; }
    if (!Number.isFinite(kg) || kg <= 0 || kg > 10_000_000) { setErrorGuardar("Los kilos deben ser mayores que cero."); return; }
    setErrorGuardar(""); setMensaje(""); setEditando(f.id);
    const r = await db.from("cosechas").update({ kg, cajas, observaciones: obsEditada.trim() || null }).eq("id", f.id).select("id");
    if (r.error || !r.data?.length) setErrorGuardar(r.error ? msgError(r.error) : "No se pudo actualizar la cosecha.");
    else { setMensaje("Kilos y cajas actualizados."); setEditando(null); recargar(); }
    setEditando(null);
  }

  async function eliminar(f: FilaCosecha) {
    if (!window.confirm(`¿Eliminar la línea de ${num(f.kg, 2)} kg del ${fecha(f.fecha)} en ${f.finca}?`)) return;
    setErrorGuardar(""); setMensaje("");
    const r = await db.from("cosechas").delete().eq("id", f.id).select("id");
    if (r.error || !r.data?.length) setErrorGuardar(r.error ? msgError(r.error) : "No se pudo eliminar la cosecha.");
    else { setMensaje("Línea de cosecha eliminada."); recargar(); }
  }

  async function guardarDetalle(f: FilaDetalle) {
    const kg = decimal(kgDetalleEditado), destrio = decimal(destrioDetalleEditado);
    if (!Number.isFinite(kg) || kg <= 0 || kg > 10_000_000) { setErrorGuardar("Los kilos deben ser mayores que cero."); return; }
    if (!Number.isFinite(destrio) || destrio < 0 || destrio > kg) { setErrorGuardar("El destrío debe estar entre cero y los kilos de la línea."); return; }
    setErrorGuardar(""); setMensaje("");
    const r = await db.from("cosechas_detalle").update({ kg, destrio_kg: destrio, albaran: albaranDetalleEditado.trim() || null }).eq("id", f.id).select("id");
    if (r.error || !r.data?.length) setErrorGuardar(r.error ? msgError(r.error) : "No se pudo actualizar la línea de detalle.");
    else { setMensaje("Línea de detalle actualizada."); setEditandoDetalle(null); recargarDetalles(); }
  }

  async function eliminarDetalle(f: FilaDetalle) {
    if (!window.confirm(`¿Eliminar la línea ${f.albaran ?? "sin albarán"} de ${num(f.kg, 2)} kg del ${fecha(f.fecha)}?`)) return;
    setErrorGuardar(""); setMensaje("");
    const r = await db.from("cosechas_detalle").delete().eq("id", f.id).select("id");
    if (r.error || !r.data?.length) setErrorGuardar(r.error ? msgError(r.error) : "No se pudo eliminar la línea de detalle.");
    else { setMensaje("Línea de detalle eliminada."); recargarDetalles(); }
  }

  async function crear(ev: React.FormEvent) {
    ev.preventDefault(); setErrorGuardar(""); setMensaje("");
    const kg = decimal(nueva.kg);
    let cajas: number | null;
    try { cajas = leerCajas(nueva.cajas); }
    catch (e) { setErrorGuardar((e as Error).message); return; }
    if (!nueva.fecha || !nueva.finca_id || !nueva.cultivo.trim() || !Number.isFinite(kg) || kg <= 0 || kg > 10_000_000) { setErrorGuardar("Completa finca, cultivo y unos kilos válidos."); return; }
    const r = await db.from("cosechas").insert({ fecha: nueva.fecha, finca_id: nueva.finca_id, cultivo: nueva.cultivo.trim(), variedad: nueva.variedad.trim() || null, kg, cajas, observaciones: nueva.observaciones.trim() || null, origen: "manual" }).select("id");
    if (r.error) setErrorGuardar(msgError(r.error));
    else { setMensaje("Cosecha añadida."); setNueva((x) => ({ ...x, cultivo: "", variedad: "", kg: "", cajas: "", observaciones: "" })); recargar(); }
  }

  async function leerExcel(file: File | undefined) {
    if (!file) return;
    setExcelError(""); setExcel([]); setExcelNombre(file.name);
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error("El archivo supera 20 MB.");
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: false });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null });
      if (!raw.length) throw new Error("El Excel está vacío.");
      const cab = (raw[0] ?? []).map(limpio);
      const col = (nombre: string) => cab.findIndex((x) => x === nombre || x.startsWith(nombre));
      const iFecha = col("fecha"), iKg = col("kg"), iAlb = col("alb"), iVar = col("var"), iDestrio = col("destrio");
      if (iFecha < 0 || iKg < 0) throw new Error("No encuentro las columnas fecha y kg.");
      const lineas = raw.slice(1).map((fila) => {
        const kg = Number(fila[iKg]);
        const calibres: Record<string, number> = {};
        for (const k of clavesCalibre) { const i = col(k); const n = Number(fila[i]); if (i >= 0 && Number.isFinite(n)) calibres[k] = n; }
        return { fecha: fechaExcel(fila[iFecha]), kg, destrio_kg: iDestrio >= 0 && Number.isFinite(Number(fila[iDestrio])) ? Number(fila[iDestrio]) : 0, calibres, albaran: iAlb >= 0 && fila[iAlb] != null ? String(fila[iAlb]).trim() : null, variedad: iVar >= 0 && fila[iVar] != null ? String(fila[iVar]).trim() : null };
      }).filter((x) => x.fecha && Number.isFinite(x.kg) && x.kg > 0);
      if (!lineas.length) throw new Error("No hay líneas válidas con fecha y kilos.");
      if (lineas.length > 1000) throw new Error("El archivo supera 1.000 líneas.");
      setExcel(lineas);
    } catch (e) { setExcelError((e as Error).message); }
  }

  async function importarExcel() {
    if (!excel.length || !nueva.finca_id) { setExcelError("Selecciona la finca y un Excel válido."); return; }
    setSubiendoExcel(true); setExcelError(""); setMensaje("");
    try {
      const existentes = await db.from("cosechas_detalle").select("fecha,albaran").eq("finca_id", nueva.finca_id);
      if (existentes.error) throw existentes.error;
      const vistos = new Set((existentes.data ?? []).map((x) => `${x.fecha}|${x.albaran ?? ""}`));
      const payload = excel.filter((x) => !vistos.has(`${x.fecha}|${x.albaran ?? ""}`)).map((x) => ({ fecha: x.fecha, finca_id: nueva.finca_id, cultivo: nueva.cultivo || "Aguacate", variedad: x.variedad || nueva.variedad || null, kg: x.kg, destrio_kg: x.destrio_kg, calibres: x.calibres, albaran: x.albaran, origen: "importacion_excel" }));
      if (!payload.length) throw new Error("Todas las líneas de este Excel ya están cargadas.");
      const r = await db.from("cosechas_detalle").insert(payload);
      if (r.error) throw r.error;
      setMensaje(`${payload.length} líneas de calibres cargadas.`); setExcel([]); setExcelNombre(""); recargarDetalles();
    } catch (e) { setExcelError(e instanceof Error ? e.message : "No se pudo cargar el Excel."); }
    setSubiendoExcel(false);
  }

  if (authCargando) return null;
  return <div className="mx-auto max-w-6xl space-y-4">
    <h1 className="text-xl font-semibold">Cosechas</h1>
    <p className="text-sm text-stone-500">Tabla independiente de kilos y cajas por fecha, finca, cultivo y variedad.</p>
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
        <Field label="Cajas"><input inputMode="numeric" pattern="[0-9]*" className="input" placeholder="Opcional" value={nueva.cajas} onChange={e => setNueva(x => ({ ...x, cajas: e.target.value }))} /></Field>
        <Field label="Observaciones"><input className="input" value={nueva.observaciones} onChange={(e) => setNueva((x) => ({ ...x, observaciones: e.target.value }))} placeholder="Sector 10…" /></Field>
        <div className="col-span-full"><button className="btn">Guardar cosecha</button></div>
      </form>
    </details>}
    {puedeGestionarCosechas && <section className="card border-2 border-dashed border-brand-600 bg-amber-50/60 space-y-3">
      <div><h2 className="text-lg font-extrabold text-brand-900">📥 Subir Excel de calibres</h2><p className="text-sm text-stone-700">Elige la finca y sube un Excel con columnas fecha, kg, destrío y calibres en %. Las líneas repetidas no se vuelven a cargar.</p></div>
      <div className="grid gap-3 sm:grid-cols-3"><Field label="Finca del Excel *"><select className="input" value={nueva.finca_id} onChange={(e) => setNueva((x) => ({ ...x, finca_id: e.target.value }))}><option value="">Elige…</option>{fincas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></Field><Field label="Producto por defecto"><select className="input" value={nueva.cultivo} onChange={(e) => setNueva((x) => ({ ...x, cultivo: e.target.value }))}><option value="">Aguacate</option>{productos.map((x) => <option key={x}>{x}</option>)}</select></Field><Field label="Archivo Excel"><input className="input" type="file" accept=".xlsx,.xls" disabled={subiendoExcel} onChange={(e) => { leerExcel(e.target.files?.[0]); e.target.value = ""; }} /></Field></div>
      {excelNombre && <p className="text-sm font-medium text-brand-900">{excelNombre}: {excel.length} línea(s) listas para cargar.</p>}
      {excelError && <p role="alert" className="text-sm text-red-700">{excelError}</p>}
      {excel.length > 0 && <button type="button" className="btn" disabled={subiendoExcel} onClick={importarExcel}>{subiendoExcel ? "Cargando…" : `Cargar ${excel.length} líneas`}</button>}
    </section>}
    {error && <p role="alert" className="card text-red-700">{error}</p>}
    {errorGuardar && <p role="alert" className="card text-red-700">{errorGuardar}</p>}
    {mensaje && <p role="status" className="card text-green-800">{mensaje}</p>}
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <div className="card"><div className="text-xs font-medium text-stone-500">Registros</div><div className="text-2xl font-black text-brand-900">{cargando ? "…" : filas.length}</div></div>
      <div className="card"><div className="text-xs font-medium text-stone-500">Kg cosechados</div><div className="text-2xl font-black text-brand-900">{num(total, 2)} <span className="text-sm font-bold">kg</span></div><p className="text-sm font-bold">{cargando ? "…" : resumenCajas(filas)}</p></div>
      <div className="card col-span-2 sm:col-span-1"><div className="text-xs font-medium text-stone-500">Destrío sobre el total</div><div className="text-3xl font-black text-red-700">{num(porcentajeDestrio, 2)}<span className="text-lg">%</span></div><div className="text-xs text-stone-500">{num(totalDestrio, 2)} kg de {num(totalDetalle, 2)} kg detallados</div></div>
    </div>
    <div className="card overflow-x-auto p-0">
      <table className="w-full min-w-[42rem]"><thead><tr>{["Fecha", "Finca", "Cultivo", "Variedad", "Kg", "Cajas", "Observaciones", "Acción"].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
        <tbody>{filas.map((f) => <tr key={f.id}><td className="td">{fecha(f.fecha)}</td><td className="td">{f.finca}</td><td className="td">{f.cultivo}</td><td className="td">{f.variedad ?? "—"}</td><td className="td text-right">{editando === f.id ? <input autoFocus inputMode="decimal" className="input input-sm !w-28 text-right" value={kgEditado} onChange={(e) => setKgEditado(e.target.value)} /> : num(f.kg, 2)}</td><td className="td">{editando === f.id ? <input aria-label="Cajas" inputMode="numeric" className="input input-sm !w-24" value={cajasEditadas} onChange={e => setCajasEditadas(e.target.value)} /> : f.cajas ?? "—"}</td><td className="td">{editando === f.id ? <input className="input input-sm min-w-48" value={obsEditada} onChange={(e) => setObsEditada(e.target.value)} /> : f.observaciones ?? ""}</td><td className="td whitespace-nowrap">{puedeGestionarCosechas && (editando === f.id ? <><button type="button" className="text-green-800 underline" onClick={() => guardar(f)}>Guardar</button> · <button type="button" className="underline" onClick={() => setEditando(null)}>Cancelar</button></> : <><button type="button" className="text-green-800 underline" onClick={() => { setEditando(f.id); setKgEditado(String(f.kg)); setCajasEditadas(String(f.cajas ?? '')); setObsEditada(f.observaciones ?? ""); setErrorGuardar(""); }}>Editar</button> · <button type="button" className="text-red-700 underline" onClick={() => eliminar(f)}>Eliminar</button></>)}</td></tr>)}</tbody>
      </table>
      {!filas.length && !cargando && <p className="p-4 text-sm text-stone-500">No hay cosechas para estos filtros.</p>}
    </div>
    {(errorDetalles || (detalles ?? []).length > 0) && <section className="card space-y-4 border-2 border-brand-600 bg-emerald-50/70 p-4 sm:p-5">
      <div><h2 className="text-xl font-extrabold text-brand-900">📊 Detalle de calibres</h2><p className="mt-1 text-sm text-stone-700">Los calibres se expresan en porcentaje y el destrío en kilos.</p></div>
      {!errorDetalles && <div className="grid grid-cols-2 gap-2 sm:grid-cols-3"><div className="rounded-xl bg-white p-3 shadow-sm"><div className="text-xs font-medium text-stone-500">Líneas</div><div className="text-xl font-bold text-brand-900">{detalles?.length ?? 0}</div></div><div className="rounded-xl bg-white p-3 shadow-sm"><div className="text-xs font-medium text-stone-500">Kg detallados</div><div className="text-xl font-bold text-brand-900">{num(totalDetalle, 2)}</div></div><div className="rounded-xl bg-white p-3 shadow-sm"><div className="text-xs font-medium text-stone-500">Destrío kg</div><div className="text-xl font-bold text-red-700">{num((detalles ?? []).reduce((s, x) => s + x.destrio_kg, 0), 2)}</div></div></div>}
      {cargandoDetalles && <p className="text-sm text-stone-600">Cargando detalle…</p>}
      {errorDetalles ? <p role="alert" className="text-red-700">{errorDetalles}</p> : <div className="grid gap-4 lg:grid-cols-2">{(detalles ?? []).map((x) => <article key={x.id} className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm"><div className="flex items-start justify-between gap-3 border-b border-emerald-100 pb-3"><div><div className="text-lg font-extrabold text-brand-900">{x.cultivo} · {x.variedad ?? "Sin variedad"}</div>{editandoDetalle === x.id ? <div className="mt-2 grid gap-2 sm:grid-cols-3"><label className="text-xs font-bold text-stone-600">Albarán<input className="input input-sm mt-1" value={albaranDetalleEditado} onChange={(e) => setAlbaranDetalleEditado(e.target.value)} /></label><label className="text-xs font-bold text-stone-600">Kg<input inputMode="decimal" className="input input-sm mt-1" value={kgDetalleEditado} onChange={(e) => setKgDetalleEditado(e.target.value)} /></label><label className="text-xs font-bold text-stone-600">Destrío kg<input inputMode="decimal" className="input input-sm mt-1" value={destrioDetalleEditado} onChange={(e) => setDestrioDetalleEditado(e.target.value)} /></label></div> : <div className="mt-1 text-sm text-stone-600">{fecha(x.fecha)} · {x.albaran ?? "Sin albarán"}</div>}</div><div className="text-right">{editandoDetalle === x.id ? <div className="flex flex-wrap justify-end gap-2"><button type="button" className="text-green-800 underline" onClick={() => guardarDetalle(x)}>Guardar</button><button type="button" className="underline" onClick={() => setEditandoDetalle(null)}>Cancelar</button></div> : <>{puedeGestionarCosechas && <div className="mb-2 flex flex-wrap justify-end gap-2 text-sm"><button type="button" className="text-green-800 underline" onClick={() => { setEditandoDetalle(x.id); setKgDetalleEditado(String(x.kg)); setDestrioDetalleEditado(String(x.destrio_kg)); setAlbaranDetalleEditado(x.albaran ?? ""); setErrorGuardar(""); }}>Editar</button><button type="button" className="text-red-700 underline" onClick={() => eliminarDetalle(x)}>Eliminar</button></div>}<div className="text-2xl font-black text-stone-900">{num(x.kg, 2)} <span className="text-sm font-bold">kg</span></div><div className="text-sm font-bold text-red-700">Destrío {num(x.destrio_kg, 2)} kg</div></>}</div></div>{Object.keys(x.calibres).length ? <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">{Object.entries(x.calibres).map(([k, v]) => <div key={k}><div className="mb-1 flex justify-between text-xs font-bold text-stone-700"><span>{k}</span><span>{num(v, 1)}%</span></div><div className="h-2 overflow-hidden rounded-full bg-emerald-100"><div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.min(100, Math.max(0, v))}%` }} /></div></div>)}</div> : <p className="mt-3 rounded-lg bg-stone-50 p-2 text-sm text-stone-500">Sin desglose de calibres en esta línea.</p>}</article>)}</div>}
    </section>}
  </div>;
}
