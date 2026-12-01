-- Segundo paso: producción puede registrar y editar cosechas en sus fincas asignadas.
begin;
drop policy if exists cosechas_insert on public.cosechas;
create policy cosechas_insert on public.cosechas for insert to authenticated
  with check (public.puede_escribir_finca(finca_id, array['responsable','encargado','produccion']::public.app_rol[]));

drop policy if exists cosechas_update on public.cosechas;
create policy cosechas_update on public.cosechas for update to authenticated
  using (public.puede_escribir_finca(finca_id, array['responsable','encargado','produccion']::public.app_rol[]))
  with check (public.puede_escribir_finca(finca_id, array['responsable','encargado','produccion']::public.app_rol[]));
commit;
