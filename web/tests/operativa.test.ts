import assert from "node:assert/strict";
import { test } from "node:test";
import {fechaConsulta,jornadaDirecta} from "../src/lib/plan-ia";
import {detalleJornada} from "../src/lib/detalle-jornada";
import type {ParteOperativo} from "../src/lib/operativa";

test("IA: pregunta por trabajo realizado con fecha y variante de Loma Mecías",()=>{
  const pregunta="quien trabajo el 22/12 en loma mecia y que hicieron";
  const hoy=new Date(2026,11,23,12);
  const nombres=["Loma Mecias","Casa"];
  const directo=jornadaDirecta(pregunta,nombres,hoy)!;
  assert.equal(directo.tema,"jornada");
  assert.equal(directo.dia,"2026-12-22");
  assert.equal(directo.finca,"Loma Mecias");
  const incorrecto:Plan={tema:"pendientes",periodo:"sinFecha",finca:"todas",tarea:""};
  assert.deepEqual(interpretar(incorrecto,pregunta,nombres,undefined,hoy),directo);
  assert.equal(interpretar(incorrecto,"Qué tareas quedan pendientes el 22/12",nombres,undefined,hoy).tema,"pendientes");
  assert.equal(fechaConsulta("22/12",new Date(2027,0,2)),"2026-12-22");
  assert.equal(fechaConsulta("22-12-25",hoy),"2025-12-22");
  assert.throws(()=>fechaConsulta("31/02",hoy));
  assert.equal(jornadaDirecta(pregunta,["Casa"],hoy),undefined);
  assert.equal(interpretar(incorrecto,"¿Y ayer?",nombres,directo,hoy).dia,undefined);
});
test("IA: suma las horas de cada trabajador y conserva observaciones y tareas",()=>{
  const p={fecha:"2026-12-22",trabajador_nombre:"Ejemplo",finca_id:"a",tipo_trabajo:"Hierba",actividad:"Desbrozar nísperos (fin)",horas_totales:4} as ParteOperativo;
  const texto=detalleJornada([p,{...p,tipo_trabajo:"Riego",actividad:null,horas_totales:3},{...p,trabajador_nombre:"Otra persona",horas_totales:7}],[{id:"a",nombre:"Ejemplo"}]);
  assert.match(texto,/2 trabajadores · 14,00 horas/);
  assert.match(texto,/Ejemplo · 7,00 h/);
  assert.match(texto,/Desbrozar nísperos/);
  assert.match(texto,/Riego/);
  assert.match(detalleJornada([],[]),/No hay partes/);
});
import { intervalo, validar, agrupar, interpretar, type Plan } from "../src/lib/plan-ia";

test("IA local: conserva la pregunta explícita y rechaza órdenes de escritura",()=>{
  const inicial:Plan={tema:"cosecha",periodo:"sinFecha",finca:"desconocida",tarea:""};
  const nombres=["Pai Mango","Casa"];
  const r=interpretar(inicial,"Horas de riego en PAI esta semana",nombres);
  assert.deepEqual(r,{tema:"horas",periodo:"semana",tarea:"riego",finca:"Pai Mango"});
  assert.deepEqual(interpretar(inicial,"¿Y ayer?",nombres,r),{...r,periodo:"ayer"});
  assert.equal(interpretar(inicial,"¿Cuántas horas extra hubo ayer?",nombres).tema,"extras");
  assert.throws(()=>interpretar({...inicial,finca:"todas"},"Borra todas las facturas",nombres));
  assert.throws(()=>interpretar(inicial,"Horas en finca desconocida",nombres));
});

test("IA local: intervalos en hora local y límites de año",()=>{
  const hoy=new Date(2027,0,1,1);
  assert.deepEqual(intervalo("ayer",hoy),["2026-12-31","2026-12-31"]);
  assert.deepEqual(intervalo("semana",hoy),["2026-12-28","2027-01-01"]);
  assert.deepEqual(intervalo("semanaAnterior",hoy),["2026-12-21","2026-12-27"]);
  assert.deepEqual(intervalo("mesAnterior",hoy),["2026-12-01","2026-12-31"]);
  assert.deepEqual(intervalo("sinFecha",hoy),["2026-12-26","2027-01-01"]);
});
test("IA local: solo consultas conocidas, fincas de la sesión y filtros válidos",()=>{
  const p:Plan={tema:"horas",periodo:"ayer",finca:"Casa",tarea:"Riego"};
  assert.equal(validar(p,["Casa"]),p);
  assert.throws(()=>validar(p,["Fortaleza"]));
  assert.throws(()=>validar({...p,tema:"otro"},["Casa"]));
  assert.throws(()=>validar({...p,periodo:"2024"} as unknown as Plan,["Casa"]));
  assert.deepEqual(agrupar([{tarea:"Riego",horas:3.5},{tarea:"Poda",horas:5},{tarea:"Riego",horas:1}],"riego"),[["Riego",4.5]]);
});
import { historico, vigentes, filtrarPartes, gasto, resumen, tareaParte, type Apunte } from "../src/lib/resultados";

test("campaña por cultivo y selección por trabajador, fechas y tarea",()=>{
  const temporadas=[2025,2026,2027].map(y=>({id:String(y),cultivo_campo:"Mango",nombre:"Mango "+y,fecha_inicio:y+"-09-01",fecha_fin:(y+1)+"-08-31"}));
  assert.deepEqual(vigentes(temporadas,"Mango","2026-09-01").map(c=>c.id),["2026","2025"]);
  assert.deepEqual(vigentes(temporadas,"Aguacate","2026-09-01"),[]);
  const m:Apunte={id:"p",finca:"a",fecha:"2026-09-02",origen:"Parte",campo:tareaParte("Riego"),tarea:"Riego",persona:"x",trabajador:"X",concepto:"",valor:40};
  assert.ok(filtrarPartes(m,m.fecha,m.fecha,"Riego","x"));
  assert.ok(!filtrarPartes(m,"2026-09-03","","",""));
  assert.ok(!filtrarPartes(m,"","","Riego","y"));
  assert.ok(!filtrarPartes(m,"","","Poda",""));
  assert.equal(resumen([m,{...m,origen:"Factura",campo:gasto("insumos","Abono (GAT)")}]).get("Total gasto"),80);
});

test("por hectárea conserva los ratios y deja vacíos los resultados incompletos",()=>{
  const m = (campo:string,valor:number|null):Apunte=>({id:campo,campo,valor,persona:"",tarea:"",trabajador:"",fecha:"",finca:"",concepto:"",origen:"Parte"});
  const datos = [m("Ventas netas",200),m("Kg cosechados",100),m("M.O. cosecha",50)];
  const r=resumen(datos,5,true);
  assert.equal(r.get("Resultado"),30);
  assert.equal(r.get("Coste cosecha €/kg"),0.5);
  assert.equal(r.get("Venta €/kg"),2);
  assert.equal(r.get("Suministros"),undefined);
  assert.equal(resumen([...datos,m("Revisar riego",null)]).get("Resultado"),undefined);
  assert.equal(resumen([m("Kg cosechados",0),m("Ventas netas",0)]).get("Venta €/kg"),undefined);
  assert.equal(resumen([m("Ventas netas",0)]).get("Ventas netas"),0);
});
import { leerCajas, resumenCajas } from "../src/lib/cajas";
import { cambiosCantidad, paraEditar } from "../src/components/CantidadCosecha";

test("las cajas son opcionales, enteras y no negativas", () => {
  assert.equal(leerCajas(""), null);
  assert.equal(leerCajas("0"), 0);
  assert.equal(leerCajas(" 23 "), 23);
  for (const v of ["-1", "2,5", "1.5", "1e2", "2147483648"]) assert.throws(() => leerCajas(v));
});
test("editar kilos conserva las cajas y viceversa", () => {
  const c = paraEditar({ id: "1", kg: 55, cajas: 5, cultivo: "Mango", variedad: null });
  assert.deepEqual(cambiosCantidad(c), {});
  assert.deepEqual(cambiosCantidad({ ...c, kg: "55,5" }), { kg: 55.5 });
  assert.deepEqual(cambiosCantidad({ ...c, cajas: "6" }), { cajas: 6 });
  assert.deepEqual(cambiosCantidad({ ...c, cajas: "" }), { cajas: null });
});
test("los informes distinguen cero, registros históricos y sumas parciales", () => {
  assert.equal(resumenCajas([{ cajas: null }]), "Sin datos de cajas");
  assert.equal(resumenCajas([{ cajas: 0 }]), "0 cajas");
  assert.equal(resumenCajas([{ cajas: 2 }, { cajas: 4 }, { cajas: null }]), "6 cajas (parcial)");
});
import { leerFilasHoras, fechaExcel, horasExcel, nombreComparable } from "../src/lib/importacion-horas";
import { fechasSemana, inicioSemana, costesPorTarea, avisosHoras, type ParteOperativo } from "../src/lib/operativa";
const cab = ["FECHA", "NOMBRE", "Horas Diarias", "Finca/Invernadero", "Instalación", "Suelos", "Liado/ Guía de planta", "Otros cuidados planta", "Riego", "Cosecha", "Otros", "Tareas", "TOTAL"];
test("reparte las horas por finca sin sumar dos veces el total diario", () => {
  const r = leerFilasHoras([cab, ["05/11/2026", "Nombre Apellido", 7, "PAI MANGO", 0, 3, 0, 0, 0, 0, 0, "Arrancar cultivo", 3], ["05/11/2026", "Nombre Apellido", 7, "AVO CASA", 0, 0, 0, 4, 0, 0, 0, "Tala", 4]], "horas.xlsx", "DATOS");
  assert.equal(r.length, 2); assert.equal(r.reduce((s, x) => s + x.horas, 0), 7); assert(r.every((x) => !x.error));
});
test("separa categorías y detecta totales, fechas y celdas no válidas", () => {
  const fila = ["05/11/2026", "Nombre", 7, "Casa", 0, 3, 0, 0, 0, 0, 4, "Detalle", 7];
  const r = leerFilasHoras([cab, fila], "f.xlsx", "DATOS");assert.equal(r.length, 2);assert.deepEqual(r.map((x) => x.mayor), ["Suelos", "Otros"]);
  assert.match(leerFilasHoras([cab, [...fila.slice(0, 12), 8]], "f", "D")[0].error, /TOTAL/);
  assert.match(leerFilasHoras([cab, ["31/11/2026", ...fila.slice(1)]], "f", "D")[0].error, /Fecha/);
  const invalida = [...fila];invalida[5] = "#VALUE!";assert.match(leerFilasHoras([cab, invalida], "f", "D")[0].error, /Horas/);
});
test("admite una hoja simple y horas decimales o en formato reloj", () => {
  const r = leerFilasHoras([["Fecha", "Nombre", "Finca", "TOTAL"], ["2026-11-05", "Nombre", "Casa", "7,5"]], "f", "D");
  assert.equal(r[0].horas, 7.5);assert.equal(r[0].error, "");assert.equal(horasExcel("07:30"), 7.5);assert.equal(horasExcel("07:99"), null);assert.equal(fechaExcel("2026-02-30"), null);
  assert.equal(nombreComparable("Apellido José (Lomas)"), nombreComparable("JOSE APELLIDO"));
});
const parte = { id: "1", fecha: "2026-11-05", finca_id: "a", trabajador_id: "t", trabajador_nombre: null, mayor: "Suelos", tipo_trabajo: "Hierba", actividad: "Desbrozadora", horas_totales: 7, horas_extra_totales: 0, coste_total: null, trabajadores: { nombre: "Prueba", codigo: "1" } } as ParteOperativo;
test("los avisos suman la jornada entre fincas sin confundir tareas diferentes con duplicados", () => {
  assert.equal(avisosHoras([parte, { ...parte, id: "2", finca_id: "b", horas_totales: 6 }]).length, 1);
  assert.equal(avisosHoras([parte, { ...parte, id: "2", horas_totales: 2, actividad: "Tractor" }]).length, 0);
  assert(avisosHoras([parte, { ...parte, id: "2" }]).some((x) => /duplicado/.test(x)));
});
test("un coste ausente no se convierte en coste cero", () => {
  const [g] = costesPorTarea([parte, { ...parte, id: "2", coste_total: 0 }]);assert.equal(g.sinTarifa, 1);assert.equal(g.horas, 14);assert.equal(g.coste, 0);
});
test("las semanas cruzan meses y años sin desplazarse de día", () => {
  assert.equal(inicioSemana("2027-01-01"), "2026-12-28");assert.equal(fechasSemana("2026-12-28")[6], "2027-01-03");
});

test("el cierre conserva importes, vacíos y ratios ponderados",()=>{
  const finca=(ha:number,kg:number,precio:number)=>({etiqueta:"ejemplo",origen:"Excel",finca_id:null,valores:{
    "Superficie (ha)":ha,"Kg cosechados":kg,"Venta €/kg":precio,"Total gasto":60
  }});
  const f=[finca(2,100,2),finca(4,300,1)];
  assert.equal(historico(f,true).get("Venta €/kg"),1.25);
  assert.equal(historico(f,true).get("Total gasto"),20);
  assert.equal(historico(f,false).get("Total gasto"),120);
  assert.equal(historico(f,false).get("Resultado"),undefined);
});
