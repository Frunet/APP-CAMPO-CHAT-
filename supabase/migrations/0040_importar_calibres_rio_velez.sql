-- Importación del Excel calibres.xlsx: Río Vélez, noviembre de 2026.
-- Los calibres son porcentajes; el destrío se conserva en kilos.
insert into public.cosechas_detalle
  (fecha, finca_id, cultivo, variedad, kg, destrio_kg, calibres, albaran, origen)
select v.fecha, 'b03521b0-0434-47f6-a658-18c48df03a49'::uuid, 'Aguacate', 'Hass',
       v.kg, v.destrio_kg, v.calibres::jsonb, v.albaran, 'importacion_calibres'
from (values
  ('2026-11-19'::date, 5543.00::numeric, 400.00::numeric, '{"14+":5,"16":25.8,"18":17,"20":10.1,"22":18.3,"24":12.2,"26-28":7.8,"30-32":3.8}', 'E-1146'),
  ('2026-11-20'::date, 5303.00::numeric, 640.00::numeric, '{"14+":4.1,"16":29.4,"18":20.5,"20":8.2,"22":17.7,"24":11.1,"26-28":6.2,"30-32":2.8}', 'E-1149'),
  ('2026-11-23'::date, 4376.06::numeric, 420.00::numeric, '{"14+":4,"16":31.1,"18":15.1,"20":14.1,"22":17.2,"24":9,"26-28":6.2,"30-32":2.7}', 'E-1152'),
  ('2026-11-24'::date, 5758.00::numeric, 840.00::numeric, '{"14+":4.4,"16":29.2,"18":24.4,"20":4,"22":18.1,"24":11.1,"26-28":6.1,"30-32":2.7}', 'E-1154'),
  ('2026-11-25'::date, 1651.00::numeric, 0.00::numeric, '{}', 'E-1155'),
  ('2026-11-25'::date, 978.00::numeric, 120.00::numeric, '{"14+":9.1,"16":20.5,"18":18.9,"20":8.4,"22":20,"24":12.9,"26-28":7.4,"30-32":2.8}', 'E-1156'),
  ('2026-11-25'::date, 4245.00::numeric, 580.00::numeric, '{"14+":3.6,"16":23.5,"18":25,"20":10.1,"22":17.6,"24":11.2,"26-28":6.2,"30-32":2.8}', 'E-1157'),
  ('2026-11-25'::date, 6724.00::numeric, 240.00::numeric, '{"14+":3.7,"16":27.6,"18":24,"20":11,"22":16.2,"24":9.5,"26-28":5.3,"30-32":2.7}', 'E-1161'),
  ('2026-11-27'::date, 1885.00::numeric, 0.00::numeric, '{}', 'E-1163'),
  ('2026-11-27'::date, 3607.00::numeric, 0.00::numeric, '{}', 'E-1164')
) as v(fecha, kg, destrio_kg, calibres, albaran)
where not exists (
  select 1 from public.cosechas_detalle d
  where d.finca_id = 'b03521b0-0434-47f6-a658-18c48df03a49'::uuid
    and d.fecha = v.fecha and d.albaran = v.albaran
);
