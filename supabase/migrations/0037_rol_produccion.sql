-- Primer paso: el valor del enum debe confirmarse antes de usarlo en políticas.
alter type public.app_rol add value if not exists 'produccion';
