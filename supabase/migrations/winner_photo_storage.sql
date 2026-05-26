-- Posición vertical del recorte del banner (0-100, % de object-position)
alter table matches add column if not exists winner_photo_pos smallint;

-- ============================================================================
-- Permisos de Storage para la foto del equipo ganador.
-- Las fotos se guardan en el bucket público "avatars" bajo la carpeta
-- "match-winners/". Las policies de avatar suelen exigir que la carpeta sea el
-- user-id, por eso subir a "match-winners/" falla ("No se pudo subir la foto").
-- Estas policies (aditivas) permiten a usuarios autenticados subir/reemplazar
-- ahí. Correr en el SQL editor de Supabase.
-- ============================================================================

-- Subir (insertar) foto del equipo ganador
create policy "winner photos insert"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = 'match-winners'
);

-- Reemplazar (update, necesario por upsert cuando ya existe el archivo)
create policy "winner photos update"
on storage.objects for update to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = 'match-winners'
)
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = 'match-winners'
);

-- Nota: la lectura ya es pública porque el bucket "avatars" es público.
-- (Beta) El control de quién puede subir/cambiar se hace por ahora en la UI.
