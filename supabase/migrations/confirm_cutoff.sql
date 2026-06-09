-- Horas antes del partido hasta las que se espera a los invitados a confirmar.
-- Pasado ese plazo, los invitados sin confirmar liberan su lugar y entran los de
-- la lista de espera por prioridad. Default 6 h. Correr en el SQL editor de Supabase.
alter table matches add column if not exists confirm_cutoff_hours int not null default 6;

-- También en el evento: al crear un partido del evento, se prefija con este valor
-- (se puede sobrescribir por partido).
alter table events add column if not exists confirm_cutoff_hours int not null default 6;
