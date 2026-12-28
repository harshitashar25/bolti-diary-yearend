// Append-only list. Each entry runs once, in order, inside a transaction (see db.ts).
// Calendar dates are text "YYYY-MM-DD" on purpose: a due date has no timezone.
export const MIGRATIONS: { id: string; sql: string }[] = [
  {
    id: "001_init",
    sql: `
create table orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  village text not null default '',
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create table users (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id) on delete cascade,
  name text not null,
  phone text unique,
  role text not null check (role in ('admin','anm','asha')),
  pin_hash text,
  is_active boolean not null default true,
  failed_logins int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
create index users_org on users(org_id, role);
create table sessions (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_user on sessions(user_id);
create table areas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id) on delete cascade,
  name text not null,
  ward int not null,
  created_at timestamptz not null default now(),
  unique (org_id, ward)
);
create table area_assignments (
  asha_id uuid not null references users(id) on delete cascade,
  area_id uuid not null references areas(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (asha_id, area_id)
);
create index assignments_area on area_assignments(area_id);
-- Visit, household and beneficiary ids are made on the phone (it may be offline), so they are scoped by org.
create table households (
  org_id uuid not null references orgs(id) on delete cascade,
  id text not null,
  area_id uuid not null references areas(id) on delete cascade,
  head_name text not null,
  created_at timestamptz not null default now(),
  primary key (org_id, id)
);
create index households_area on households(area_id);
create table beneficiaries (
  org_id uuid not null,
  id text not null,
  household_id text not null,
  role text not null check (role in ('newborn','pregnant')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  primary key (org_id, id),
  foreign key (org_id, household_id) references households(org_id, id) on delete cascade
);
create index beneficiaries_household on beneficiaries(org_id, household_id);
create table visits (
  org_id uuid not null references orgs(id) on delete cascade,
  id text not null,
  asha_id uuid not null references users(id) on delete cascade,
  beneficiary_id text,
  household_id text,
  visit_type text not null check (visit_type in ('HBNC','ANC')),
  status text not null check (status in ('draft','confirmed')),
  alert_level text not null check (alert_level in ('none','amber','red')),
  payload jsonb not null,
  visited_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (org_id, id),
  foreign key (org_id, beneficiary_id) references beneficiaries(org_id, id) on delete cascade
);
create index visits_recent on visits(org_id, visited_at desc);
create index visits_asha on visits(asha_id, visited_at desc);
create index visits_household on visits(org_id, household_id) where status = 'confirmed';
create table alerts (
  org_id uuid not null,
  visit_id text not null,
  rule_id text not null,
  severity text not null check (severity in ('red','amber')),
  message_hi text not null,
  message_en text not null,
  created_at timestamptz not null default now(),
  primary key (org_id, visit_id, rule_id),
  foreign key (org_id, visit_id) references visits(org_id, id) on delete cascade
);
-- One response per visit: what the ANM decided to do. The ASHA sees this on her phone.
create table responses (
  org_id uuid not null,
  visit_id text not null,
  anm_id uuid not null references users(id) on delete cascade,
  action text not null check (action in ('seen','visiting','refer')),
  created_at timestamptz not null default now(),
  primary key (org_id, visit_id),
  foreign key (org_id, visit_id) references visits(org_id, id) on delete cascade
);
create table due_items (
  org_id uuid not null,
  id text not null,
  beneficiary_id text not null,
  due_date text not null,
  visit_type text not null,
  done_visit_id text,
  completed_date text,
  primary key (org_id, id),
  foreign key (org_id, beneficiary_id) references beneficiaries(org_id, id) on delete cascade
);
create index due_beneficiary on due_items(org_id, beneficiary_id);
-- Generated speech for fixed phrases only. Never names, never patient text.
create table speech_cache (
  key text primary key,
  text text not null,
  audio_b64 text not null,
  created_at timestamptz not null default now()
);
create table ai_usage (
  day text not null,
  org_id uuid not null references orgs(id) on delete cascade,
  calls int not null default 0,
  primary key (day, org_id)
);
`,
  },
  {
    id: "002_outcomes_and_illness",
    sql: `
-- How the mother or baby is after a red alert. The latest answer only.
create table outcomes (
  org_id uuid not null,
  visit_id text not null,
  outcome text not null check (outcome in ('better','same','worse','hospital')),
  noted_at timestamptz not null,
  received_at timestamptz not null default now(),
  primary key (org_id, visit_id),
  foreign key (org_id, visit_id) references visits(org_id, id) on delete cascade
);
-- Sickness in a ward: counts only, never names.
create table illness_reports (
  org_id uuid not null references orgs(id) on delete cascade,
  id text not null,
  asha_id uuid not null references users(id) on delete cascade,
  area_id uuid not null references areas(id) on delete cascade,
  symptom text not null,
  people int not null check (people > 0),
  houses int not null check (houses > 0),
  same_water boolean not null,
  danger boolean not null,
  reported_at timestamptz not null,
  received_at timestamptz not null default now(),
  primary key (org_id, id)
);
create index illness_recent on illness_reports(org_id, reported_at desc);
create table signal_reviews (
  org_id uuid not null references orgs(id) on delete cascade,
  area_id uuid not null references areas(id) on delete cascade,
  symptom text not null,
  anm_id uuid not null references users(id) on delete cascade,
  closed_at timestamptz,
  verified_at timestamptz,
  primary key (org_id, area_id, symptom)
);
`,
  },
  {
    id: "003_area_location",
    sql: `
-- One point per ward, set by the supervisor. Empty until she places it.
alter table areas add column lat double precision, add column lng double precision;
`,
  },
];
