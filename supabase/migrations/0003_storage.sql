-- Dhafra Pass · 0003 storage buckets (Phase 1)
-- story-audio: PRIVATE. Played only through short-lived signed URLs that the
--              server creates after checking the visitor has a stamp.
-- host-photos: public read (profile photos are public anyway).
-- No storage.objects policies are added: uploads go through server code with
-- the secret key, so browsers can't write to either bucket. Safe to re-run.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('story-audio', 'story-audio', false, 15728640,
   array['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/x-m4a', 'audio/aac']),
  ('host-photos', 'host-photos', true, 5242880,
   array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
