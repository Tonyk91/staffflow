-- StaffFlow schema + seed data
-- Run in the Supabase SQL editor.

create table if not exists candidates (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  title       text not null,
  skills      text[] not null default '{}',
  years_exp   int  not null default 0,
  location    text,
  available   boolean not null default true,
  hourly_rate int,            -- SEK/h
  created_at  timestamptz not null default now()
);

create table if not exists assignments (
  id              uuid primary key default gen_random_uuid(),
  client          text not null,
  role            text not null,
  required_skills text[] not null default '{}',
  min_years       int  not null default 0,
  location        text,
  max_hourly_rate int,        -- SEK/h
  status          text not null default 'open',  -- open | filled
  created_at      timestamptz not null default now()
);

-- Seed: candidates
insert into candidates (name, title, skills, years_exp, location, available, hourly_rate) values
  ('Alva Lind',     'Fullstack Developer', array['react','typescript','node','postgres'], 6, 'Stockholm', true,  950),
  ('Marcus Berg',   'Backend Developer',   array['go','rust','kubernetes','postgres'],    8, 'Stockholm', true,  1100),
  ('Sofia Nyman',   'Data Engineer',       array['python','airflow','snowflake','sql'],   5, 'Remote',    true,  900),
  ('Jonas Ek',      'Frontend Developer',  array['react','typescript','css','figma'],     3, 'Goteborg',  true,  750),
  ('Priya Sharma',  'DevOps Engineer',     array['aws','terraform','kubernetes','ci/cd'], 7, 'Stockholm', true,  1050),
  ('Erik Holm',     'Fullstack Developer', array['react','node','aws','typescript'],      4, 'Remote',    false, 850);

-- Seed: assignments
insert into assignments (client, role, required_skills, min_years, location, max_hourly_rate, status) values
  ('Klarna',  'Senior Fullstack Developer', array['react','typescript','node'], 5, 'Stockholm', 1000, 'open'),
  ('Spotify', 'Backend Developer (Go)',     array['go','postgres','kubernetes'], 6, 'Stockholm', 1200, 'open');

-- Note: RLS intentionally left off for the PoC. Path-to-enterprise (see SOLUTION.md)
-- adds row-level security, per-tenant isolation, and audit logging.
