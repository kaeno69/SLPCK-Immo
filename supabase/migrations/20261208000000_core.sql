-- =====================================================================
-- My Laeti · socle de données commun à toutes les applications
-- =====================================================================
-- Les tables "socle" (accounts, access_tokens, cleaners, properties,
-- push_subscriptions) sont partagées par toutes les futures applis.
-- Les tables "ménage" (reservations, missions, photos, reports) sont
-- propres à l'appli Ménage. Une future appli (ex. finances, voyageurs,
-- maintenance) ajoutera ses propres tables reliées à properties.id.
--
-- Aucune table n'est lisible directement depuis le navigateur : tout
-- passe par la fonction Edge "api", qui vérifie le lien d'accès (token).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- socle

create table if not exists accounts (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  owner_name      text not null default '',
  contact         text not null default '',
  notes           text not null default '',
  is_owner        boolean not null default false,   -- le compte du propriétaire de la plateforme (Matthis)
  active          boolean not null default true,
  emergency_name  text not null default '',
  emergency_phone text not null default '',
  created_at      timestamptz not null default now()
);
create unique index if not exists accounts_single_owner on accounts (is_owner) where is_owner;

create table if not exists cleaners (
  id          uuid primary key default gen_random_uuid(),
  account_id  uuid not null references accounts(id) on delete cascade,
  name        text not null,
  phone       text not null default '',
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists cleaners_account on cleaners (account_id);

-- Un lien d'accès = un jeton. role 'admin' : gestionnaire du compte,
-- role 'cleaner' : agent. Le champ apps permet plus tard de limiter
-- un jeton à certaines applis (null = toutes).
create table if not exists access_tokens (
  token       text primary key default encode(gen_random_bytes(24), 'hex'),
  account_id  uuid not null references accounts(id) on delete cascade,
  role        text not null check (role in ('admin','cleaner')),
  cleaner_id  uuid references cleaners(id) on delete cascade,
  apps        text[],
  revoked     boolean not null default false,
  created_at  timestamptz not null default now(),
  check ((role = 'cleaner') = (cleaner_id is not null))
);
create index if not exists access_tokens_account on access_tokens (account_id);

create table if not exists properties (
  id               uuid primary key default gen_random_uuid(),
  account_id       uuid not null references accounts(id) on delete cascade,
  name             text not null,
  address          text not null default '',
  photo_path       text,
  ical_urls        text[] not null default '{}',
  default_start    time not null default '10:00',
  default_end      time not null default '16:00',
  cleaner_id       uuid references cleaners(id) on delete set null,
  checklist        text[] not null default '{}',
  consumables      text[] not null default '{}',
  notes            text not null default '',
  access_info      text not null default '',
  equipment        text not null default '',
  stock            jsonb not null default '{}'::jsonb,
  active           boolean not null default true,
  last_sync_at     timestamptz,
  last_sync_error  text,
  created_at       timestamptz not null default now()
);
create index if not exists properties_account on properties (account_id);

create table if not exists push_subscriptions (
  endpoint      text primary key,
  account_id    uuid not null references accounts(id) on delete cascade,
  role          text not null check (role in ('admin','cleaner')),
  cleaner_id    uuid references cleaners(id) on delete cascade,
  subscription  jsonb not null,
  created_at    timestamptz not null default now()
);
create index if not exists push_account on push_subscriptions (account_id);

-- ---------------------------------------------------------------- ménage

-- Séjours lus dans les calendriers iCal (Airbnb, Booking…)
create table if not exists reservations (
  id           uuid primary key default gen_random_uuid(),
  property_id  uuid not null references properties(id) on delete cascade,
  uid          text not null,
  start_date   date not null,   -- arrivée
  end_date     date not null,   -- départ = jour du ménage
  summary      text not null default '',
  seen_at      timestamptz not null default now(),
  unique (property_id, uid)
);
create index if not exists reservations_prop_start on reservations (property_id, start_date);

create table if not exists missions (
  id               uuid primary key default gen_random_uuid(),
  account_id       uuid not null references accounts(id) on delete cascade,
  property_id      uuid not null references properties(id) on delete cascade,
  cleaner_id       uuid references cleaners(id) on delete set null,
  date             date not null,
  start_time       time,
  end_time         time,
  status           text not null default 'a_faire'
                   check (status in ('a_faire','en_cours','terminee','validee','annulee')),
  kind             text not null default 'menage' check (kind in ('menage','speciale')),
  title            text,
  description      text not null default '',
  checklist        text[] not null default '{}',     -- vide = checklist du logement
  checklist_state  jsonb not null default '{}'::jsonb,
  require_photo    boolean not null default true,
  source           text not null default 'manuel' check (source in ('ical','manuel')),
  reservation_uid  text,
  guest_label      text,
  comment          text not null default '',
  started_at       timestamptz,
  finished_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists missions_account_date on missions (account_id, date);
create index if not exists missions_cleaner_date on missions (cleaner_id, date);
create unique index if not exists missions_ical_unique on missions (property_id, reservation_uid) where source = 'ical';

create table if not exists photos (
  id          uuid primary key default gen_random_uuid(),
  mission_id  uuid not null references missions(id) on delete cascade,
  kind        text not null check (kind in ('avant','apres')),
  room        text,
  path        text not null,
  created_at  timestamptz not null default now()
);
create index if not exists photos_mission on photos (mission_id);

create table if not exists reports (
  id           uuid primary key default gen_random_uuid(),
  account_id   uuid not null references accounts(id) on delete cascade,
  property_id  uuid references properties(id) on delete set null,
  mission_id   uuid references missions(id) on delete set null,
  cleaner_id   uuid references cleaners(id) on delete set null,
  type         text not null,
  title        text not null default '',
  comment      text not null default '',
  items        text[] not null default '{}',
  photo_paths  text[] not null default '{}',
  status       text not null default 'nouveau' check (status in ('nouveau','traite')),
  created_at   timestamptz not null default now()
);
create index if not exists reports_account on reports (account_id, created_at desc);

-- Prochaine arrivée de voyageurs dans le logement à partir d'une date
create or replace function next_checkin(p_property uuid, p_date date)
returns date language sql stable as $$
  select min(start_date) from reservations where property_id = p_property and start_date >= p_date
$$;

create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists missions_touch on missions;
create trigger missions_touch before update on missions for each row execute function touch_updated_at();

-- ---------------------------------------------------------------- sécurité
-- RLS activé sans aucune policy : seule la clé service_role (utilisée par
-- la fonction Edge) peut lire et écrire.
alter table accounts           enable row level security;
alter table cleaners           enable row level security;
alter table access_tokens      enable row level security;
alter table properties         enable row level security;
alter table push_subscriptions enable row level security;
alter table reservations       enable row level security;
alter table missions           enable row level security;
alter table photos             enable row level security;
alter table reports            enable row level security;

-- Stockage des photos (privé, lu via des URL signées)
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;
