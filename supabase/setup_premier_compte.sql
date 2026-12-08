-- À exécuter UNE fois dans Supabase › SQL Editor après la migration.
-- Crée votre compte propriétaire et affiche votre lien gestionnaire.
with acc as (
  insert into accounts (name, owner_name, is_owner, emergency_name)
  values ('My Laeti', 'Matthis', true, 'Matthis')
  returning id
)
insert into access_tokens (account_id, role)
select id, 'admin' from acc
returning token as "votre_jeton_gestionnaire";
-- Votre lien : https://<votre-site>/?t=<votre_jeton_gestionnaire>
