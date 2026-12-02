begin;

-- El sector se registra actualmente dentro de Observaciones (por ejemplo, "Sector 10").
-- Exponemos solo el identificador del sector al MCP, sin publicar observaciones arbitrarias
-- como si fueran un sector.
create or replace function public.sector_de_observaciones(p_observaciones text)
returns text
language sql immutable set search_path=''
as $$
  select nullif((regexp_match(coalesce(p_observaciones, ''), '(?i)\msector\M\s*[:#-]?\s*([[:alnum:]-]+)'))[1], '');
$$;

create or replace function public.consultar_campo_chatgpt(p_consulta text,p_parametros jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_rol public.app_rol; v_fincas uuid[]; v_desde date; v_hasta date; v_trab text; v_sector text; v_resultado jsonb;
begin
 select rol into v_rol from public.profiles where id=auth.uid() and activo;
 if v_rol is null then raise exception 'El usuario no tiene un perfil activo' using errcode='42501';end if;
 if p_parametros is null or jsonb_typeof(p_parametros)<>'object' then raise exception 'Filtros no válidos';end if;
 select coalesce(array_agg(f.id),'{}'::uuid[]) into v_fincas from public.fincas f where
 (v_rol='administrador' or exists(select 1 from public.usuarios_fincas uf where uf.user_id=auth.uid() and uf.finca_id=f.id))
 and (coalesce(p_parametros->>'finca','')='' or f.nombre ilike '%'||(p_parametros->>'finca')||'%' or public.grupo_finca_campo(f.nombre)=upper(p_parametros->>'finca'));
 v_desde:=coalesce(nullif(p_parametros->>'desde','')::date,current_date-30);
 v_hasta:=coalesce(nullif(p_parametros->>'hasta','')::date,current_date);
 if v_desde>v_hasta or v_hasta-v_desde>366 then raise exception 'El periodo debe ser válido y no superar 366 días';end if;
 v_trab:=coalesce(p_parametros->>'trabajador','');
 v_sector:=coalesce(p_parametros->>'sector','');

 if p_consulta='catalogo' then
   select jsonb_build_object('fincas',coalesce((select jsonb_agg(jsonb_build_object('finca',f.nombre,'grupo',public.grupo_finca_campo(f.nombre))) from public.fincas f where f.id=any(v_fincas) and f.activa),'[]'::jsonb),
     'trabajadores_activos',coalesce((select jsonb_agg(jsonb_build_object('codigo',t.codigo,'nombre',t.nombre,'fincas_activas',coalesce((select jsonb_agg(f.nombre) from public.trabajadores_fincas tf join public.fincas f on f.id=tf.finca_id where tf.trabajador_id=t.id and tf.activo and f.id=any(v_fincas)),'[]'::jsonb)) order by t.nombre) from public.trabajadores t where t.activo and (v_rol='administrador' or exists(select 1 from public.trabajadores_fincas tf where tf.trabajador_id=t.id and tf.finca_id=any(v_fincas)))),'[]'::jsonb),
     'acceso','Solo lectura de datos de campo y costes de mano de obra según el rol, sin tarifas ni administración') into v_resultado;
 elsif p_consulta='resumen_horas' then
   with base as (select p.*,f.nombre finca,public.grupo_finca_campo(f.nombre) grupo,coalesce(t.nombre,p.trabajador_nombre,'Sin identificar') trabajador,t.codigo from public.partes_trabajo p join public.fincas f on f.id=p.finca_id left join public.trabajadores t on t.id=p.trabajador_id where p.finca_id=any(v_fincas) and p.fecha between v_desde and v_hasta and (v_trab='' or t.nombre ilike '%'||v_trab||'%' or t.codigo ilike '%'||v_trab||'%' or p.trabajador_nombre ilike '%'||v_trab||'%')),
   agrupados as (select case coalesce(p_parametros->>'agrupar','grupo') when 'grupo' then grupo when 'finca' then finca when 'trabajador' then coalesce(codigo||' · ','')||trabajador when 'tarea' then coalesce(tipo_trabajo,mayor,'Sin tarea') when 'dia' then fecha::text else grupo end etiqueta,sum(horas_totales) horas,sum(horas_extra_totales) horas_extra,count(*) partes from base group by 1)
   select jsonb_build_object('desde',v_desde,'hasta',v_hasta,'total_horas',(select coalesce(sum(horas_totales),0) from base),'total_extras',(select coalesce(sum(horas_extra_totales),0) from base),'grupos',coalesce((select jsonb_agg(to_jsonb(a) order by a.horas desc,a.etiqueta) from agrupados a),'[]'::jsonb),'nota','Las horas extra están incluidas en el total. El tractor no se suma al personal.') into v_resultado;
 elsif p_consulta='partes' then
   select jsonb_build_object('desde',v_desde,'hasta',v_hasta,'limite',300,'partes',coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb)) into v_resultado from (
     select p.fecha,f.nombre finca,coalesce(t.nombre,p.trabajador_nombre,'Sin identificar') trabajador,t.codigo,p.mayor,p.tipo_trabajo tarea,p.actividad detalle,p.horas_totales horas,p.horas_extra_totales horas_extra
     from public.partes_trabajo p join public.fincas f on f.id=p.finca_id left join public.trabajadores t on t.id=p.trabajador_id
     where p.finca_id=any(v_fincas) and p.fecha between v_desde and v_hasta and (v_trab='' or t.nombre ilike '%'||v_trab||'%' or t.codigo ilike '%'||v_trab||'%' or p.trabajador_nombre ilike '%'||v_trab||'%') order by p.fecha desc,p.id limit 300
   ) x;
 elsif p_consulta='cosechas' then
   select jsonb_build_object('desde',v_desde,'hasta',v_hasta,'limite',300,'cosechas',coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb)) into v_resultado from (
     select c.fecha,f.nombre finca,public.sector_de_observaciones(c.observaciones) sector,c.variedad,c.kg kilos_recolectados,c.cultivo,c.observaciones
     from public.cosechas c join public.fincas f on f.id=c.finca_id
     where c.finca_id=any(v_fincas) and c.fecha between v_desde and v_hasta
       and (v_sector='' or public.sector_de_observaciones(c.observaciones) ilike '%'||v_sector||'%')
     order by c.fecha desc,c.id limit 300
   ) x;
 elsif p_consulta='costes' then
   if v_rol not in ('administrador','responsable') then raise exception 'Tu perfil no tiene permiso para consultar costes' using errcode='42501';end if;
   with base as (select p.*,f.nombre finca,public.grupo_finca_campo(f.nombre) grupo,coalesce(t.nombre,p.trabajador_nombre,'Sin identificar') trabajador,t.codigo from public.partes_trabajo p join public.fincas f on f.id=p.finca_id left join public.trabajadores t on t.id=p.trabajador_id where p.finca_id=any(v_fincas) and p.fecha between v_desde and v_hasta and (v_trab='' or t.nombre ilike '%'||v_trab||'%' or t.codigo ilike '%'||v_trab||'%' or p.trabajador_nombre ilike '%'||v_trab||'%')),
   agrupados as (select case coalesce(p_parametros->>'agrupar','grupo') when 'grupo' then grupo when 'finca' then finca when 'trabajador' then coalesce(codigo||' · ','')||trabajador when 'tarea' then coalesce(tipo_trabajo,mayor,'Sin tarea') when 'dia' then fecha::text else grupo end etiqueta,sum(horas_totales) horas,sum(coste_total) coste_conocido,count(*) filter(where coste_total is null) partes_sin_coste,count(*) partes from base group by 1)
   select jsonb_build_object('desde',v_desde,'hasta',v_hasta,'coste_conocido',(select sum(coste_total) from base),'partes_sin_coste',(select count(*) from base where coste_total is null),'moneda','EUR','grupos',coalesce((select jsonb_agg(to_jsonb(a) order by a.etiqueta) from agrupados a),'[]'::jsonb),'nota','Solo mano de obra histórica. Si hay partes sin coste el importe conocido es parcial; no es cero ni un coste completo. No incluye insumos, maquinaria ni otros gastos.') into v_resultado;
 elsif p_consulta='tareas' then
   select jsonb_build_object('limite',300,'tareas',coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb)) into v_resultado from (
     select t.titulo,t.descripcion,t.tipo,t.fecha,t.semana_inicio,t.completada,f.nombre finca,a.nombre asignada_a from public.tareas t left join public.fincas f on f.id=t.finca_id left join public.profiles a on a.id=t.asignado_a
     where (t.finca_id=any(v_fincas) or (t.finca_id is null and coalesce(p_parametros->>'finca','')=''))
     and (v_rol='administrador' or t.asignado_a=auth.uid())
     and (coalesce(p_parametros->>'estado','todas')='todas' or (p_parametros->>'estado'='pendientes' and not t.completada) or (p_parametros->>'estado'='completadas' and t.completada))
     and ((t.fecha between v_desde and v_hasta) or (t.fecha is null and (t.semana_inicio is null or (t.semana_inicio<=v_hasta and t.semana_inicio+6>=v_desde)))) order by t.fecha nulls last,t.id limit 300
   ) x;
 else raise exception 'Solo se permiten consultas de catálogo, horas, partes, cosechas, costes de mano de obra y calendario' using errcode='42501';
 end if;
 return v_resultado;
end $$;

revoke all on function public.consultar_campo_chatgpt(text,jsonb) from public,anon;
grant execute on function public.consultar_campo_chatgpt(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
