import { resumenCajas } from "../lib/cajas";
import { useMemo, useState } from "react";
import { useAuth } from "../auth";
import { db } from "../supabase";
import { Field, useCarga } from "../ui";
import { Link } from "../router";
import { fecha, iso, num } from "../lib/format";
import { partesPeriodo } from "../lib/leer-operativa";
import type { ParteOperativo } from "../lib/operativa";

type Vista = "diario" | "semanal";
type FilaTrabajador = { nombre: string; finca: string; horas: number; cosecha: number; tareas: Map<string, number>; observaciones: string[] };
type FilaTarea = { tarea: string; horas: number; cosecha: number };

const texto = (v: string | null | undefined) => (v ?? "").trim();
const esCosecha = (p: ParteOperativo) => /cosech|recolec|recogid|picking/i.test(`${p.mayor ?? ""} ${p.tipo_trabajo ?? ""} ${p.actividad ?? ""}`);
const tareaDe = (p: ParteOperativo) => texto(p.tipo_trabajo) || texto(p.mayor) || "Sin especificar";
const nombreDe = (p: ParteOperativo) => p.trabajadores?.nombre || texto(p.trabajador_nombre) || "Sin identificar";
const costeDe = (p: ParteOperativo) => p.coste_total == null ? 0 : Number(p.coste_total);

export default function Informes() {
  const { fincas } = useAuth();
  const [vista, setVista] = useState<Vista>("diario");
  const [dia, setDia] = useState(() => { const d = new Date(); d.setDate(d.getDate() - 1); return iso(d); });
  const [fincaId, setFincaId] = useState("");
  const [desde, setDesde] = useState(() => { const d = new Date(); d.setDate(d.getDate() - 6); return iso(d); });
  const [hasta, setHasta] = useState(() => { const d = new Date(); d.setDate(d.getDate() - 1); return iso(d); });
  const periodoDesde = vista === "diario" ? dia : desde;
  const periodoHasta = vista === "diario" ? dia : hasta;
  const finca = fincas.find((f) => f.id === fincaId);
  const { datos, error, cargando } = useCarga(async () => {
    const [partes, tareas, cosechas] = await Promise.all([
      partesPeriodo(periodoDesde, periodoHasta, fincaId || undefined),
      db.from("tareas").select("id,finca_id,titulo,fecha").eq("completada", false).or(`fecha.lte.${periodoHasta},fecha.is.null`).limit(500),
      db.from("cosechas").select("finca_id,fecha,kg,cajas,cultivo").gte("fecha", periodoDesde).lte("fecha", periodoHasta),
    ]);
    if (tareas.error) throw new Error(tareas.error.message);
    if (cosechas.error) throw new Error(cosechas.error.message);
    return { partes, tareas: tareas.data ?? [], cosechas: cosechas.data ?? [] };
  }, [periodoDesde, periodoHasta, fincaId]);

  const partes = datos?.partes ?? [];
  const cosechas = (datos?.cosechas ?? []).filter((c) => !fincaId || c.finca_id === fincaId);
  const tareasPendientes = (datos?.tareas ?? []).filter((t) => !fincaId || !t.finca_id || t.finca_id === fincaId);
  const partesCosecha = partes.filter(esCosecha);
  const horasCosecha = partesCosecha.reduce((s, p) => s + Number(p.horas_totales), 0);
  const costeCosecha = partesCosecha.reduce((s, p) => s + costeDe(p), 0);
  const kg = cosechas.reduce((s, c) => s + Number(c.kg), 0);
  const euroKg = kg > 0 && costeCosecha > 0 ? costeCosecha / kg : null;
  const fincaNombre = finca?.nombre ?? "Todas las fincas";

  const trabajadores = useMemo<FilaTrabajador[]>(() => {
    const mapa = new Map<string, FilaTrabajador>();
    for (const p of partes) {
      const nombre = nombreDe(p), clave = `${p.finca_id}|${p.trabajador_id ?? nombre}`;
      const fila: FilaTrabajador = mapa.get(clave) ?? { nombre, finca: fincas.find((f) => f.id === p.finca_id)?.nombre ?? "", horas: 0, cosecha: 0, tareas: new Map<string, number>(), observaciones: [] };
      const horas = Number(p.horas_totales); fila.horas += horas; if (esCosecha(p)) fila.cosecha += horas;
      fila.tareas.set(tareaDe(p), (fila.tareas.get(tareaDe(p)) ?? 0) + horas); mapa.set(clave, fila);
      if (texto(p.actividad) && !fila.observaciones.includes(texto(p.actividad))) fila.observaciones.push(texto(p.actividad));
    }
    return [...mapa.values()].sort((a, b) => a.finca.localeCompare(b.finca, "es") || a.nombre.localeCompare(b.nombre, "es"));
  }, [partes, fincas]);

  const tareas = useMemo<FilaTarea[]>(() => {
    const mapa = new Map<string, FilaTarea>();
    for (const p of partes) { const tarea = tareaDe(p), fila = mapa.get(tarea) ?? { tarea, horas: 0, cosecha: 0 }; fila.horas += Number(p.horas_totales); if (esCosecha(p)) fila.cosecha += Number(p.horas_totales); mapa.set(tarea, fila); }
    return [...mapa.values()].sort((a, b) => b.horas - a.horas);
  }, [partes]);
  const totalHoras = partes.reduce((s, p) => s + Number(p.horas_totales), 0);

  return <div className="mx-auto max-w-6xl space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="fr-etiqueta">Consultas · Demo</p><h1 className="text-xl font-semibold">Informes del encargado</h1></div><Link to="/ayer" className="btn-ghost !py-1.5 text-sm">Volver a Ayer</Link></div>
    <div className="card grid gap-3 sm:grid-cols-3"><Field label="Finca"><select className="input" value={fincaId} onChange={(e) => setFincaId(e.target.value)}><option value="">Todas las fincas</option>{fincas.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}</select></Field>{vista === "diario" ? <Field label="Día"><input type="date" className="input" max={iso(new Date())} value={dia} onChange={(e) => setDia(e.target.value)} /></Field> : <><Field label="Desde"><input type="date" className="input" value={desde} onChange={(e) => setDesde(e.target.value)} /></Field><Field label="Hasta"><input type="date" className="input" max={iso(new Date())} value={hasta} onChange={(e) => setHasta(e.target.value)} /></Field></>}</div>
    <nav className="flex flex-wrap gap-2" aria-label="Tipos de informe"><button type="button" className={`fr-pestana ${vista === "diario" ? "fr-pestana-activa" : ""}`} onClick={() => setVista("diario")}>Informe diario</button><button type="button" className={`fr-pestana ${vista === "semanal" ? "fr-pestana-activa" : ""}`} onClick={() => setVista("semanal")}>Informe semanal</button></nav>
    {error && <p role="alert" className="card text-red-700">{error}</p>}{cargando && <p role="status">Cargando informe…</p>}
    {datos && !cargando && vista === "diario" && <>
      <div><p className="text-sm font-bold text-stone-600">{fecha(dia)} · {fincaNombre}</p><p className="text-xs text-stone-500">Personas y actividad registrada en la finca durante el día.</p></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><div className="card border-l-8 border-l-brand-600"><p className="text-xs font-bold uppercase text-stone-500">Trabajadores</p><p className="text-3xl font-black text-brand-700">{trabajadores.length}</p></div><div className="card border-l-8 border-l-blue-500"><p className="text-xs font-bold uppercase text-stone-500">Horas totales</p><p className="text-3xl font-black text-blue-700">{num(totalHoras, 1)} h</p></div><div className="card border-l-8 border-l-amber-500"><p className="text-xs font-bold uppercase text-stone-500">Kg cosechados</p><p className="text-3xl font-black text-amber-700">{num(kg, 0)} kg</p><p className="text-sm font-bold">{resumenCajas(cosechas)}</p><p className="text-xs text-stone-500">{num(horasCosecha, 1)} h de cosecha</p></div><div className="card border-l-8 border-l-violet-500"><p className="text-xs font-bold uppercase text-stone-500">€ / kg cosecha</p><p className="text-3xl font-black text-violet-700">{euroKg == null ? "—" : `${num(euroKg, 2)} €`}</p><p className="text-xs text-stone-500">mano de obra de cosecha</p></div></div>
      <section className="card"><div className="mb-3 flex items-center justify-between"><div><p className="text-xs font-bold uppercase text-stone-500">Actividad del día</p><h2 className="text-lg font-extrabold">Qué ha hecho cada trabajador</h2></div><Link to="/ultimos7" className="text-sm font-bold text-brand-700 underline">Ver partes</Link></div><div className="overflow-x-auto"><table className="w-full min-w-[62rem] text-sm"><thead><tr><th className="th text-left">Trabajador</th>{!fincaId && <th className="th text-left">Finca</th>}<th className="th text-left">Tareas realizadas</th><th className="th text-left">Observaciones</th><th className="th">Horas</th><th className="th">Horas cosecha</th></tr></thead><tbody>{trabajadores.map((t) => <tr key={`${t.finca}-${t.nombre}`}><td className="td text-left font-bold">{t.nombre}</td>{!fincaId && <td className="td text-left">{t.finca}</td>}<td className="td text-left">{[...t.tareas.entries()].map(([nombre, horas]) => <span key={nombre} className="mr-1 inline-block rounded-full bg-green-100 px-2 py-1 text-xs">{nombre} <b>{num(horas, 1)} h</b></span>)}</td><td className="td max-w-xs text-left text-stone-600">{t.observaciones.length ? t.observaciones.join(" · ") : <span className="text-stone-400">—</span>}</td><td className="td">{num(t.horas, 1)}</td><td className="td">{num(t.cosecha, 1)}</td></tr>)}</tbody></table>{!trabajadores.length && <p className="p-3 text-sm text-stone-500">No hay partes registrados para este filtro.</p>}</div></section>
      <section className="card"><h2 className="mb-2 font-bold">Partes de tareas pendientes</h2>{tareasPendientes.length ? <div className="grid gap-2 sm:grid-cols-2">{tareasPendientes.map((t) => <p key={t.id} className="rounded-lg bg-amber-50 p-2 text-sm text-amber-950">◷ {t.titulo} <span className="block text-xs text-stone-500">{t.fecha ? fecha(t.fecha) : "Sin fecha"}</span></p>)}</div> : <p className="rounded-lg bg-green-50 p-2 text-sm font-bold text-green-800">✓ No hay tareas pendientes.</p>}</section>
    </>}
    {datos && !cargando && vista === "semanal" && <>
      <div><p className="text-sm font-bold text-stone-600">{fecha(desde)} – {fecha(hasta)} · {fincaNombre}</p><p className="text-xs text-stone-500">Horas agrupadas por tarea y rendimiento de cosecha del periodo.</p></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><div className="card border-l-8 border-l-brand-600"><p className="text-xs font-bold uppercase text-stone-500">Horas totales</p><p className="text-3xl font-black text-brand-700">{num(totalHoras, 1)} h</p></div><div className="card border-l-8 border-l-amber-500"><p className="text-xs font-bold uppercase text-stone-500">Kg cosechados</p><p className="text-3xl font-black text-amber-700">{num(kg, 0)} kg</p><p className="text-sm font-bold">{resumenCajas(cosechas)}</p></div><div className="card border-l-8 border-l-blue-500"><p className="text-xs font-bold uppercase text-stone-500">Horas cosecha</p><p className="text-3xl font-black text-blue-700">{num(horasCosecha, 1)} h</p></div><div className="card border-l-8 border-l-violet-500"><p className="text-xs font-bold uppercase text-stone-500">€ / kg cosecha</p><p className="text-3xl font-black text-violet-700">{euroKg == null ? "—" : `${num(euroKg, 2)} €`}</p><p className="text-xs text-stone-500">mano de obra de cosecha</p></div></div>
      <section className="card"><p className="text-xs font-bold uppercase text-stone-500">Trabajo realizado</p><h2 className="mb-3 text-lg font-extrabold">Horas por tarea</h2><div className="overflow-x-auto"><table className="w-full min-w-[36rem] text-sm"><thead><tr><th className="th text-left">Tarea</th><th className="th">Horas</th><th className="th">% del total</th><th className="th">Horas cosecha</th></tr></thead><tbody>{tareas.map((t) => <tr key={t.tarea}><td className="td text-left font-bold">{t.tarea}</td><td className="td">{num(t.horas, 1)}</td><td className="td">{totalHoras ? `${num(t.horas / totalHoras * 100, 0)} %` : "—"}</td><td className="td">{t.cosecha ? `${num(t.cosecha, 1)} h` : "—"}</td></tr>)}</tbody></table>{!tareas.length && <p className="p-3 text-sm text-stone-500">No hay horas registradas para este periodo.</p>}</div></section>
      <section className="card"><h2 className="mb-2 font-bold">Observaciones del periodo</h2>{partes.filter((p) => texto(p.actividad)).length ? <div className="space-y-2">{partes.filter((p) => texto(p.actividad)).map((p) => <p key={p.id} className="rounded-lg bg-stone-50 p-2 text-sm"><b>{fecha(p.fecha)} · {nombreDe(p)}</b><span className="ml-2 text-stone-600">{texto(p.actividad)}</span></p>)}</div> : <p className="text-sm text-stone-500">No hay observaciones registradas.</p>}</section>
      <section className="card"><h2 className="mb-2 font-bold">Cómo se calcula el KPI</h2><p className="text-sm text-stone-700"><b>Coste de mano de obra de las horas de cosecha ÷ kg cosechados.</b> Si los partes no tienen coste o no hay kilos registrados, aparece “—”.</p></section>
    </>}
    <p className="text-xs text-stone-600">Demo local: informe operativo para el encargado. No incluye costes generales ni nóminas.</p>
  </div>;
}
