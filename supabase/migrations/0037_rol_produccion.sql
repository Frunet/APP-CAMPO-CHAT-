-- Usuario de producción: solo consulta y registra cosechas en sus fincas asignadas.
alter type public.app_rol add value if not exists 'produccion';

begin;
drop policy if exists cosechas_insert on public.cosechas;
create policy cosechas_insert on public.cosechas for insert to authenticated
  with check (public.puede_escribir_finca(finca_id, array['responsable','encargado','produccion']::public.app_rol[]));

drop policy if exists cosechas_update on public.cosechas;
create policy cosechas_update on public.cosechas for update to authenticated
  using (public.puede_escribir_finca(finca_id, array['responsable','encargado','produccion']::public.app_rol[]))
  with check (public.puede_escribir_finca(finca_id, array['responsable','encargado','produccion']::public.app_rol[]));
commit;
