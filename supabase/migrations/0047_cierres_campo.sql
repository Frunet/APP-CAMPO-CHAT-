begin;
create table public.cierres_campo(
 campana_id uuid not null references public.campanas(id),
 finca_id uuid references public.fincas(id),
 etiqueta text not null,
 origen text not null,
 valores jsonb not null check(jsonb_typeof(valores)='object'),
 primary key(campana_id,etiqueta)
);
alter table public.cierres_campo enable row level security;
revoke all on public.cierres_campo from public,anon,authenticated;
grant select on public.cierres_campo to authenticated;
create policy cierres_lectura on public.cierres_campo for select to authenticated using (
 not public.sesion_campo_oauth() and
 (public.es_admin() or (public.mi_rol()='responsable' and finca_id is not null and public.puede_ver_finca(finca_id)))
);
commit;
