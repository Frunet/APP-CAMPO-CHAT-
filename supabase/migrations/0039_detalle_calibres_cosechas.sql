-- Detalle de confección/calibres: una o varias líneas por día de cosecha.
create table if not exists public.cosechas_detalle (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  finca_id uuid not null references public.fincas(id),
  cultivo text not null,
  variedad text,
  kg numeric(12,2) not null check (kg > 0),
  destrio_kg numeric(12,2) not null default 0 check (destrio_kg >= 0),
  calibres jsonb not null default '{}'::jsonb,
  albaran text,
  cor text,
  observaciones text,
  origen text not null default 'manual',
  created_by uuid default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cosechas_detalle_finca_fecha on public.cosechas_detalle(finca_id, fecha);
alter table public.cosechas_detalle enable row level security;

drop policy if exists cosechas_detalle_select on public.cosechas_detalle;
create policy cosechas_detalle_select on public.cosechas_detalle for select to authenticated
  using (public.puede_ver_finca(finca_id));

drop policy if exists cosechas_detalle_insert on public.cosechas_detalle;
create policy cosechas_detalle_insert on public.cosechas_detalle for insert to authenticated
  with check (public.puede_escribir_finca(finca_id, array['responsable','encargado','produccion']::public.app_rol[]));

drop policy if exists cosechas_detalle_update on public.cosechas_detalle;
create policy cosechas_detalle_update on public.cosechas_detalle for update to authenticated
  using (public.puede_escribir_finca(finca_id, array['responsable','encargado','produccion']::public.app_rol[]))
  with check (public.puede_escribir_finca(finca_id, array['responsable','encargado','produccion']::public.app_rol[]));

drop policy if exists cosechas_detalle_delete on public.cosechas_detalle;
create policy cosechas_detalle_delete on public.cosechas_detalle for delete to authenticated
  using (public.puede_escribir_finca(finca_id, array['responsable']::public.app_rol[]));
