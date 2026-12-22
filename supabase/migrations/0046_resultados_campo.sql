begin;
alter table public.campanas add column cultivo_campo text check(cultivo_campo in ('Aguacate','Mango','Otras'));
alter table public.campanas add constraint temporada_fechas check(cultivo_campo is null or (fecha_fin is not null and length(trim(nombre))>0));
create function public.comprobar_tanda_campo() returns trigger language plpgsql set search_path='' as $$
begin
  if new.cultivo_campo is not null then
    perform pg_advisory_xact_lock(hashtext(new.cultivo_campo));
    if exists(select from public.campanas c where c.cultivo_campo=new.cultivo_campo and c.id<>new.id
      and c.fecha_inicio<=new.fecha_fin and c.fecha_fin>=new.fecha_inicio) then
      raise exception 'Las fechas se solapan con otra campaña del cultivo';
    end if;
  end if;
  return new;
end $$;
create trigger campanas_comprobar before insert or update on public.campanas for each row execute function public.comprobar_tanda_campo();
insert into public.campanas(cultivo_campo,nombre,fecha_inicio,fecha_fin)
select c,c||' '||y||'/'||(y+1),make_date(y,9,1),make_date(y+1,8,31)
from unnest(array['Aguacate','Mango','Otras']) c cross join generate_series(2025,2027) y;

create function public.cultivo_resultado(n text) returns text language sql immutable set search_path='' as $$
  select case when lower(trim(n)) in ('rio seco','rioseco','rio velez','río vélez','riovélez','loma mecias','loma mecías','lomas','frunet','melilla') then 'Aguacate'
    when lower(trim(n)) in ('pai','pai mango','casa','casilla','avo casa','fortaleza','avo forta') then 'Mango' else 'Otras' end
$$;
create function public.campana_de_finca(f uuid,d date) returns uuid language sql stable set search_path='' as $$
  select c.id from public.fincas x join public.campanas c on c.cultivo_campo=public.cultivo_resultado(x.nombre)
  where x.id=f and d between c.fecha_inicio and c.fecha_fin
$$;

-- Mantener las imputaciones fuera del circuito de cálculo de nóminas.
create table public.imputacion_parte(
 parte_id uuid primary key references public.partes_trabajo(id) on delete cascade,
 campana_id uuid not null references public.campanas(id),
 modificado_por uuid default auth.uid(), modificado_en timestamptz not null default now()
);
alter table public.imputacion_parte enable row level security;
revoke all on public.imputacion_parte from anon, authenticated;
grant select on public.imputacion_parte to authenticated;
create policy imputacion_lectura on public.imputacion_parte for select to authenticated using (
 not public.sesion_campo_oauth() and exists(select from public.partes_trabajo p where p.id=parte_id));
create function public.imputar_al_registrar() returns trigger language plpgsql security definer set search_path='' as $$
declare destino uuid;
begin
  if tg_op='UPDATE' then
    if old.finca_id=new.finca_id then return new; end if;
    if (select public.cultivo_resultado(nombre) from public.fincas where id=old.finca_id)=
       (select public.cultivo_resultado(nombre) from public.fincas where id=new.finca_id) then return new; end if;
    delete from public.imputacion_parte where parte_id=new.id;
  end if;
  destino:=public.campana_de_finca(new.finca_id,new.fecha);
  if destino is not null then
    insert into public.imputacion_parte(parte_id,campana_id) values(new.id,destino);
  end if;
  return new;
end $$;
revoke execute on function public.imputar_al_registrar() from public,anon,authenticated;
create trigger parte_campana after insert or update of finca_id on public.partes_trabajo for each row execute function public.imputar_al_registrar();

alter table public.gastos add column subtarea_campo text;
create view public.resultados_campo with (security_invoker=true) as
 select p.id,p.finca_id,p.fecha,'Parte'::text origen,p.coste_total valor,p.horas_totales horas,
 coalesce(t.nombre,p.trabajador_nombre,'Sin identificar') trabajador,p.trabajador_id,
 coalesce(p.tipo_trabajo,p.mayor,'Sin tarea') tarea,p.actividad concepto,null::text subtarea,
 coalesce(i.campana_id, public.campana_de_finca(p.finca_id,p.fecha)) campana_id,null::text ruta
 from public.partes_trabajo p left join public.trabajadores t on t.id=p.trabajador_id left join public.imputacion_parte i on i.parte_id=p.id
 union all select g.id,g.finca_id,g.fecha,'Factura',g.importe,null,null,null,g.categoria_resultado,
 concat_ws(' · ',g.proveedor,g.numero_factura,g.concepto),g.subtarea_campo,
 coalesce(g.campana_id,public.campana_de_finca(g.finca_id,g.fecha)),d.storage_path
 from public.gastos g left join public.documentos d on d.id=g.documento_id where g.tipo_importe='registrado' and g.moneda='EUR'
 union all select v.id,v.finca_id,v.fecha,'Venta',v.importe,null,null,null,'Ventas netas',v.cliente,null,
 coalesce(v.campana_id,public.campana_de_finca(v.finca_id,v.fecha)),null from public.ventas v
 union all select k.id,k.finca_id,k.fecha,'Kilos',k.kg,null,null,null,'Kg cosechados',k.cultivo,null,
 coalesce(k.campana_id,public.campana_de_finca(k.finca_id,k.fecha)),null from public.cosechas k
 union all select m.id,m.finca_id,m.fecha,'Movimiento',m.importe,null,null,null,m.categoria,m.concepto,null,
 public.campana_de_finca(m.finca_id,m.fecha),null from public.movimientos_resultado m;
grant select on public.resultados_campo to authenticated;

create function public.repartir_campana(ids uuid[],origen_tipo text,anterior uuid,destino uuid)
returns void language plpgsql security definer set search_path='' as $$
declare n integer; cultivo text;
begin
 if auth.uid() is null or public.sesion_campo_oauth() or not coalesce(public.mi_rol() in ('administrador','responsable'),false)
 or coalesce(cardinality(ids),0) not between 1 and 20000 then raise exception 'Selección no permitida'; end if;
 select c.cultivo_campo into cultivo from public.campanas c join public.campanas a on a.cultivo_campo=c.cultivo_campo where c.id=destino and a.id=anterior;
 if cultivo is null then raise exception 'Campañas incompatibles'; end if;
 if origen_tipo='Parte' then
   perform 1 from public.partes_trabajo where id=any(ids) order by id for update;
   insert into public.imputacion_parte(parte_id,campana_id)
    select p.id,destino from public.partes_trabajo p join public.fincas f on f.id=p.finca_id
    left join public.imputacion_parte i on i.parte_id=p.id
    where p.id=any(ids) and public.cultivo_resultado(f.nombre)=cultivo
    and coalesce(i.campana_id,public.campana_de_finca(p.finca_id,p.fecha))=anterior
    and public.puede_escribir_finca(p.finca_id,array['responsable']::public.app_rol[])
    on conflict(parte_id) do update set campana_id=excluded.campana_id,modificado_por=auth.uid(),modificado_en=now();
   get diagnostics n=row_count;
 elsif origen_tipo='Factura' then
   update public.gastos g set campana_id=destino from public.fincas f where g.id=any(ids) and f.id=g.finca_id
   and public.cultivo_resultado(f.nombre)=cultivo and coalesce(g.campana_id,public.campana_de_finca(g.finca_id,g.fecha))=anterior
   and public.puede_escribir_finca(g.finca_id,array['responsable']::public.app_rol[]);
   get diagnostics n=row_count;
   update public.documentos d set campana_id=destino from public.gastos g where g.id=any(ids) and d.id=g.documento_id and d.finca_id=g.finca_id and d.storage_path like 'campo/%';
 else raise exception 'Tipo no válido'; end if;
 if n<>cardinality(ids) then raise exception 'Hay cambios recientes o faltan permisos. Actualiza y vuelve a seleccionar.'; end if;
end $$;
revoke all on function public.repartir_campana(uuid[],text,uuid,uuid) from public,anon;
grant execute on function public.repartir_campana(uuid[],text,uuid,uuid) to authenticated;

create function public.factura_campo(datos jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare
 clave uuid:=(datos->>'id')::uuid;
 finca uuid:=(datos->>'finca')::uuid;
 camp uuid:=(datos->>'campana')::uuid;
 fecha_doc date:=(datos->>'fecha')::date;
 ruta text:='campo/'||auth.uid()||'/'||clave;
 grupo text:=datos->>'grupo';
 categoria public.categoria_gasto;
begin
 if exists(select from public.gastos where id=clave and created_by=auth.uid()) then return clave; end if;
 if not exists(select from public.fincas f join public.campanas c on public.cultivo_resultado(f.nombre)=c.cultivo_campo where f.id=finca and c.id=camp and f.activa)
 or coalesce(trim(datos->>'proveedor'),'')='' or coalesce(trim(datos->>'numero'),'')='' or (datos->>'importe')::numeric<=0
 then raise exception 'Revisa la finca, la campaña y los datos de factura'; end if;
 categoria:=(case grupo when 'insumos' then 'insumos' when 'suministros' then
 case when datos->>'subtarea'='Carburante' then 'combustible' else 'riego_agua' end
 when 'consumibles' then 'herramientas' when 'mano_obra' then 'mano_obra' when 'reparaciones' then 'maquinaria' else 'otros' end)::public.categoria_gasto;
 insert into public.documentos(id,nombre,tipo,mime,tamano_bytes,storage_path,finca_id,campana_id,fecha_documento,estado)
 values(clave,datos->>'nombre','factura',datos->>'mime',(datos->>'bytes')::bigint,ruta,finca,camp,fecha_doc,'importado');
 insert into public.gastos(id,fecha,proveedor,numero_factura,categoria,categoria_resultado,subtarea_campo,concepto,importe,finca_id,campana_id,documento_id)
 values(clave,fecha_doc,trim(datos->>'proveedor'),trim(datos->>'numero'),categoria,grupo,datos->>'subtarea',datos->>'concepto',(datos->>'importe')::numeric,finca,camp,clave);
 return clave;
end $$;
revoke all on function public.factura_campo(jsonb) from public,anon;
grant execute on function public.factura_campo(jsonb) to authenticated;
commit;
