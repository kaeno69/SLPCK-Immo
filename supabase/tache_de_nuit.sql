-- Synchronise les calendriers et purge les vieilles photos toutes les heures.
-- Remplacez <PROJET> et <CRON_SECRET> puis exécutez dans Supabase › SQL Editor.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('mylaeti-nightly', '7 * * * *', $$
  select net.http_post(
    url := 'https://<PROJET>.supabase.co/functions/v1/api',
    headers := '{"Content-Type":"application/json","x-cron-secret":"<CRON_SECRET>"}'::jsonb,
    body := '{"action":"nightly"}'::jsonb
  );
$$);
