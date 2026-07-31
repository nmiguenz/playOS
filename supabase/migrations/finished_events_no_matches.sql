-- ============================================================================
-- Un evento finalizado (is_active = false) no acepta partidos nuevos.
--
-- Esconder el botón en la UI no alcanza: el formulario acepta ?event_id= por
-- URL, y el rol `authenticated` usa la anon key, que es pública. La regla tiene
-- que vivir en la base.
--
-- Va como trigger y no como policy de RLS a propósito: una policy de UPDATE
-- solo puede mirar la fila nueva, así que bloquearía TODA actualización de un
-- partido que pertenece a un evento archivado — incluido finalizar el partido
-- que quedó abierto cuando se archivó el evento. El trigger compara el valor
-- viejo contra el nuevo, así que solo corta lo que tiene que cortar: crear un
-- partido en un evento finalizado, o mudar uno existente hacia él.
-- ============================================================================

create or replace function matches_block_finished_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.event_id is not null
     and (tg_op = 'INSERT' or new.event_id is distinct from old.event_id)
     and not exists (select 1 from events e where e.id = new.event_id and e.is_active)
  then
    raise exception 'El evento está finalizado y no acepta partidos nuevos.';
  end if;
  return new;
end;
$$;

drop trigger if exists matches_no_finished_event on matches;
create trigger matches_no_finished_event
  before insert or update on matches
  for each row execute function matches_block_finished_event();
