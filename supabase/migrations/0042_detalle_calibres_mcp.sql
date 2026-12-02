begin;

-- Conserva las consultas existentes y añade una consulta específica para el
-- detalle de calibres y destrío de las cosechas autorizadas.
alter function public.consultar_campo_chatgpt(text, jsonb)
  rename to consultar_campo_chatgpt_base;

create or replace function public.consultar_campo_chatgpt(p_consulta text,p_parametros jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_rol public.app_rol; v_fincas uuid[]; v_desde date; v_hasta date; v_sector text; v_resultado jsonb;
begin
 if p_consulta <> 'detalle_cosechas' then
   return public.consultar_campo_chatgpt_base(p_consulta,p_parametros);
 end if;
 select rol into v_rol from public.profiles where id=auth.uid() and activo;
 if v_rol is null then raise exception 'El usuario no tiene un perfil activo' using errcode='42501';end if;
 if p_parametros is null or jsonb_typeof(p_parametros)<>'object' then raise exception 'Filtros no válidos';end if;
 select coalesce(array_agg(f.id),'{}'::uuid[]) into v_fincas from public.fincas f where
 (v_rol='administrador' or exists(select 1 from public.usuarios_fincas uf where uf.user_id=auth.uid() and uf.finca_id=f.id))
 and (coalesce(p_parametros->>'finca','')='' or f.nombre ilike '%'||(p_parametros->>'finca')||'%' or public.grupo_finca_campo(f.nombre)=upper(p_parametros->>'finca'));
 v_desde:=coalesce(nullif(p_parametros->>'desde','')::date,current_date-30);
 v_hasta:=coalesce(nullif(p_parametros->>'hasta','')::date,current_date);
 v_sector:=coalesce(p_parametros->>'sector','');
 if v_desde>v_hasta or v_hasta-v_desde>366 then raise exception 'El periodo debe ser válido y no superar 366 días';end if;
 select jsonb_build_object('desde',v_desde,'hasta',v_hasta,'limite',300,'detalle_cosechas',coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb)) into v_resultado from (
   select d.fecha,f.nombre finca,public.sector_de_observaciones(d.observaciones) sector,d.cultivo,d.variedad,d.kg,d.destrio_kg,d.calibres,d.albaran,d.observaciones
   from public.cosechas_detalle d join public.fincas f on f.id=d.finca_id
   where d.finca_id=any(v_fincas) and d.fecha between v_desde and v_hasta
     and (v_sector='' or public.sector_de_observaciones(d.observaciones) ilike '%'||v_sector||'%')
   order by d.fecha desc,d.id limit 300
 ) x;
 return v_resultado;
end $$;

revoke all on function public.consultar_campo_chatgpt_base(text,jsonb) from public,anon;
revoke all on function public.consultar_campo_chatgpt(text,jsonb) from public,anon;
grant execute on function public.consultar_campo_chatgpt(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
