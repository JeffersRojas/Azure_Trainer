-- bAzure Trainer · Migración inicial F0+F2
-- Esquema de contenido, repaso espaciado (FSRS), gatekeeper y progreso.

create extension if not exists "pgcrypto";

-- ============== CATÁLOGO DE CONTENIDO (global, versionado) ==============
create table if not exists public.tracks (
  id text primary key,
  exam_code text not null,
  title_es text not null,
  pass_score int default 700
);

create table if not exists public.domains (
  id uuid primary key default gen_random_uuid(),
  track_id text not null references public.tracks(id) on delete cascade,
  code text not null,
  name_es text not null,
  weight_pct numeric(5,2) not null
);

create table if not exists public.modules (
  id uuid primary key default gen_random_uuid(),
  domain_id uuid not null references public.domains(id) on delete cascade,
  order_idx int not null,
  title_es text not null,
  content_version int default 1,
  translation_status text default 'pending',
  sources jsonb not null default '[]'::jsonb
);

create table if not exists public.lesson_blocks (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules(id) on delete cascade,
  order_idx int not null,
  block_type text not null,
  payload jsonb not null,
  lang text
);

-- ============== BANCO DE PREGUNTAS Y REPASO ESPACIADO (FSRS) ==============
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules(id) on delete cascade,
  q_type text not null,
  stem_es text not null,
  options jsonb,
  answer_key jsonb not null,
  explanation_es text,
  difficulty int default 2
);

create table if not exists public.fsrs_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  question_id uuid not null references public.questions(id) on delete cascade,
  stability real default 0,
  difficulty real default 0,
  reps int default 0,
  lapses int default 0,
  state text default 'new',
  due_at timestamptz default now(),
  last_review_at timestamptz,
  unique(user_id, question_id)
);
create index if not exists idx_fsrs_due on public.fsrs_cards(user_id, due_at);

create table if not exists public.review_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  question_id uuid not null references public.questions(id) on delete cascade,
  is_correct boolean,
  rating text,
  latency_ms int,
  created_at timestamptz default now()
);
create index if not exists idx_attempts_user on public.review_attempts(user_id, created_at desc);

-- ============== CASOS DE ESTUDIO MULTIPESTAÑA ==============
create table if not exists public.case_studies (
  id uuid primary key default gen_random_uuid(),
  track_id text not null references public.tracks(id) on delete cascade,
  title_es text not null,
  scenario_es text not null
);

create table if not exists public.case_tabs (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.case_studies(id) on delete cascade,
  order_idx int,
  tab_key text not null,
  title_es text,
  body_md text not null
);

create table if not exists public.case_questions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.case_studies(id) on delete cascade,
  order_idx int not null,
  stem_es text not null,
  depends_on jsonb default '[]'::jsonb,
  answer_key jsonb,
  is_open boolean default false
);

-- ============== CALCULADORA DE SLA COMPUESTO ==============
create table if not exists public.sla_exercises (
  id uuid primary key default gen_random_uuid(),
  track_id text not null references public.tracks(id) on delete cascade,
  title_es text not null,
  business_requirement numeric(6,4) not null,
  topology jsonb not null,
  expected_sla numeric(8,5) not null,
  steps_es jsonb not null
);

-- ============== RÚBRICA FEYNMAN ==============
create table if not exists public.feynman_challenges (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules(id) on delete cascade,
  audience_es text not null,
  prompt_es text not null,
  rubric jsonb not null,
  min_score int default 80
);

-- ============== EVALUACIONES (resultado estructurado del Eval Engine) ==============
create table if not exists public.evaluations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  ref_type text not null,
  ref_id uuid not null,
  user_answer text not null,
  score numeric(5,2) not null,
  approved boolean not null,
  breakdown jsonb not null,
  critical_errors jsonb default '[]'::jsonb,
  feedback_es text,
  verifier_adjustment numeric(5,2) default 0,
  created_at timestamptz default now()
);

-- ============== PROGRESO / SESIÓN DIARIA / GAMIFICACIÓN ==============
create table if not exists public.user_progress (
  user_id uuid not null,
  domain_id uuid not null references public.domains(id) on delete cascade,
  mastery numeric(5,4) default 0,
  primary key (user_id, domain_id)
);

create table if not exists public.daily_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  session_date date not null,
  gate_passed boolean default false,
  review_mastery numeric(5,4),
  stage text default 'checkpoint',
  completed_at timestamptz,
  unique(user_id, session_date)
);

create table if not exists public.streaks (
  user_id uuid primary key,
  current int default 0,
  longest int default 0,
  last_day date
);

-- ============== RLS ==============
alter table public.tracks enable row level security;
alter table public.domains enable row level security;
alter table public.modules enable row level security;
alter table public.lesson_blocks enable row level security;
alter table public.questions enable row level security;
alter table public.fsrs_cards enable row level security;
alter table public.review_attempts enable row level security;
alter table public.case_studies enable row level security;
alter table public.case_tabs enable row level security;
alter table public.case_questions enable row level security;
alter table public.sla_exercises enable row level security;
alter table public.feynman_challenges enable row level security;
alter table public.evaluations enable row level security;
alter table public.user_progress enable row level security;
alter table public.daily_sessions enable row level security;
alter table public.streaks enable row level security;

-- Catálogo público (lectura para usuarios autenticados)
create policy "contenido legible por autenticados"
  on public.tracks for select using (auth.uid() is not null);
create policy "dominios legibles por autenticados"
  on public.domains for select using (auth.uid() is not null);
create policy "modulos legibles por autenticados"
  on public.modules for select using (auth.uid() is not null);
create policy "bloques legibles por autenticados"
  on public.lesson_blocks for select using (auth.uid() is not null);
create policy "preguntas legibles por autenticados"
  on public.questions for select using (auth.uid() is not null);
create policy "casos legibles por autenticados"
  on public.case_studies for select using (auth.uid() is not null);
create policy "tabs legibles por autenticados"
  on public.case_tabs for select using (auth.uid() is not null);
create policy "preguntas_caso legibles por autenticados"
  on public.case_questions for select using (auth.uid() is not null);
create policy "sla legibles por autenticados"
  on public.sla_exercises for select using (auth.uid() is not null);
create policy "feynman legibles por autenticados"
  on public.feynman_challenges for select using (auth.uid() is not null);

-- Datos por usuario (solo su propio usuario)
create policy "mis tarjetas fsrs"
  on public.fsrs_cards for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "mis intentos"
  on public.review_attempts for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "mis evaluaciones"
  on public.evaluations for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "mi progreso"
  on public.user_progress for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "mis sesiones"
  on public.daily_sessions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "mi racha"
  on public.streaks for all using (user_id = auth.uid()) with check (user_id = auth.uid());
