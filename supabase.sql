-- =====================================================================
-- Santorini Concept · Acompanhamento Tirzepatida
-- Rode este arquivo inteiro no Supabase: SQL Editor > New query > Run
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- EQUIPE: quem pode ver todos os pacientes (médico, nutri, gestão)
-- ---------------------------------------------------------------------
create table if not exists public.equipe (
  email      text primary key,
  nome       text not null,
  papel      text not null default 'nutri',  -- medico | nutri | gestao
  criado_em  timestamptz not null default now()
);

-- >>> TROQUE pelos e-mails reais da equipe antes de rodar <<<
insert into public.equipe (email, nome, papel) values
  ('administrativosantoriniconcept@gmail.com', 'Administrativo Santorini Concept', 'gestao')
on conflict (email) do nothing;

-- ---------------------------------------------------------------------
-- PACIENTES
-- ---------------------------------------------------------------------
create table if not exists public.pacientes (
  id               uuid primary key default gen_random_uuid(),
  nome             text not null,
  email            text not null unique,
  celular          text,
  data_nascimento  date,
  sexo             text,                -- F | M
  altura_cm        numeric(5,1),
  inicio           date default current_date,
  peso_inicial     numeric(5,1),
  dose_atual       numeric(4,1),
  medico           text,
  nutri            text,
  ativo            boolean not null default true,
  convite_token    uuid not null default gen_random_uuid() unique,
  user_id          uuid unique references auth.users(id) on delete set null,
  consentimento_em timestamptz,
  criado_em        timestamptz not null default now()
);

-- Observações internas ficam numa tabela separada: o paciente nunca as vê
create table if not exists public.notas_internas (
  paciente_id   uuid primary key references public.pacientes(id) on delete cascade,
  observacoes   text,
  atualizado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- APLICAÇÕES (registradas pelo paciente em casa)
-- ---------------------------------------------------------------------
create table if not exists public.aplicacoes (
  id           uuid primary key default gen_random_uuid(),
  paciente_id  uuid not null references public.pacientes(id) on delete cascade,
  data         date not null default current_date,
  dose_mg      numeric(4,1) not null check (dose_mg > 0 and dose_mg <= 20),
  peso_kg      numeric(5,1) check (peso_kg is null or (peso_kg > 20 and peso_kg < 400)),
  fome         smallint check (fome between 0 and 10),
  saciedade    smallint check (saciedade between 0 and 10),
  efeitos      text[] not null default '{}',
  intensidade  text,                    -- leve | moderado | forte
  obs          text,
  criado_em    timestamptz not null default now()
);
create index if not exists aplicacoes_paciente_data on public.aplicacoes (paciente_id, data);

-- ---------------------------------------------------------------------
-- BIOIMPEDÂNCIAS
-- ---------------------------------------------------------------------
create table if not exists public.bioimpedancias (
  id                 uuid primary key default gen_random_uuid(),
  paciente_id        uuid not null references public.pacientes(id) on delete cascade,
  data               date not null default current_date,
  peso_kg            numeric(5,1) not null,
  gordura_pct        numeric(4,1),
  massa_gorda_kg     numeric(5,1),
  massa_magra_kg     numeric(5,1),
  massa_muscular_kg  numeric(5,1),
  gordura_visceral   numeric(4,1),
  agua_pct           numeric(4,1),
  obs                text,
  criado_em          timestamptz not null default now()
);
create index if not exists bio_paciente_data on public.bioimpedancias (paciente_id, data);

-- ---------------------------------------------------------------------
-- FUNÇÕES AUXILIARES
-- ---------------------------------------------------------------------
create or replace function public.is_equipe() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.equipe e where lower(e.email) = lower(auth.jwt() ->> 'email'));
$$;

create or replace function public.meu_paciente_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.pacientes where user_id = auth.uid();
$$;

-- Link individual: devolve só o primeiro nome e o e-mail mascarado (ex.: an***@gmail.com).
-- Mesmo que o link vaze, ninguém descobre o e-mail completo nem entra sem acesso ao e-mail.
create or replace function public.convite_email(token uuid) returns text
language sql stable security definer set search_path = public as $$
  select split_part(nome, ' ', 1) || '|' ||
         left(split_part(email,'@',1), 2) || '***@' || split_part(email,'@',2)
    from public.pacientes where convite_token = token and ativo;
$$;
grant execute on function public.convite_email(uuid) to anon, authenticated;

-- No primeiro login, liga a conta do paciente ao cadastro feito pela equipe
create or replace function public.vincular_paciente() returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  update public.pacientes
     set user_id = auth.uid()
   where lower(email) = lower(auth.jwt() ->> 'email')
     and user_id is null
  returning id into pid;
  if pid is null then
    select id into pid from public.pacientes where user_id = auth.uid();
  end if;
  return pid;
end $$;
grant execute on function public.vincular_paciente() to authenticated;

create or replace function public.registrar_consentimento() returns void
language sql security definer set search_path = public as $$
  update public.pacientes set consentimento_em = now()
   where user_id = auth.uid() and consentimento_em is null;
$$;
grant execute on function public.registrar_consentimento() to authenticated;

-- ---------------------------------------------------------------------
-- SEGURANÇA (RLS): paciente só vê o que é dele; equipe vê tudo
-- ---------------------------------------------------------------------
alter table public.equipe         enable row level security;
alter table public.pacientes      enable row level security;
alter table public.aplicacoes     enable row level security;
alter table public.bioimpedancias enable row level security;
alter table public.notas_internas enable row level security;

drop policy if exists notas_equipe on public.notas_internas;
create policy notas_equipe on public.notas_internas for all using (public.is_equipe()) with check (public.is_equipe());

drop policy if exists equipe_le on public.equipe;
create policy equipe_le on public.equipe for select using (public.is_equipe());

drop policy if exists pac_equipe on public.pacientes;
create policy pac_equipe on public.pacientes for all using (public.is_equipe()) with check (public.is_equipe());
drop policy if exists pac_proprio on public.pacientes;
create policy pac_proprio on public.pacientes for select using (user_id = auth.uid());

drop policy if exists apl_equipe on public.aplicacoes;
create policy apl_equipe on public.aplicacoes for all using (public.is_equipe()) with check (public.is_equipe());
drop policy if exists apl_le on public.aplicacoes;
create policy apl_le on public.aplicacoes for select using (paciente_id = public.meu_paciente_id());
drop policy if exists apl_insere on public.aplicacoes;
create policy apl_insere on public.aplicacoes for insert with check (paciente_id = public.meu_paciente_id());
drop policy if exists apl_edita on public.aplicacoes;
create policy apl_edita on public.aplicacoes for update using (paciente_id = public.meu_paciente_id()) with check (paciente_id = public.meu_paciente_id());
drop policy if exists apl_apaga on public.aplicacoes;
create policy apl_apaga on public.aplicacoes for delete using (paciente_id = public.meu_paciente_id());

drop policy if exists bio_equipe on public.bioimpedancias;
create policy bio_equipe on public.bioimpedancias for all using (public.is_equipe()) with check (public.is_equipe());
drop policy if exists bio_le on public.bioimpedancias;
create policy bio_le on public.bioimpedancias for select using (paciente_id = public.meu_paciente_id());
drop policy if exists bio_insere on public.bioimpedancias;
create policy bio_insere on public.bioimpedancias for insert with check (paciente_id = public.meu_paciente_id());
drop policy if exists bio_edita on public.bioimpedancias;
create policy bio_edita on public.bioimpedancias for update using (paciente_id = public.meu_paciente_id()) with check (paciente_id = public.meu_paciente_id());
drop policy if exists bio_apaga on public.bioimpedancias;
create policy bio_apaga on public.bioimpedancias for delete using (paciente_id = public.meu_paciente_id());

-- ---------------------------------------------------------------------
-- BLOQUEIO DE CADASTROS ESTRANHOS
-- Só e-mails cadastrados pela equipe (pacientes ativos) ou da tabela equipe
-- conseguem criar login. Ative em: Authentication > Hooks >
-- "Before User Created" > Postgres > função public.hook_permitir_cadastro
-- ---------------------------------------------------------------------
create or replace function public.hook_permitir_cadastro(event jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare em text := lower(event -> 'user' ->> 'email');
begin
  if exists (select 1 from public.pacientes where lower(email) = em and ativo)
     or exists (select 1 from public.equipe where lower(email) = em) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403,
         'message', 'E-mail não cadastrado pela clínica.'));
end $$;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_permitir_cadastro(jsonb) to supabase_auth_admin;
revoke execute on function public.hook_permitir_cadastro(jsonb) from authenticated, anon, public;
grant select on public.pacientes, public.equipe to supabase_auth_admin;

-- Paciente desativado perde o acesso aos dados na hora
create or replace function public.meu_paciente_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.pacientes where user_id = auth.uid() and ativo;
$$;
drop policy if exists pac_proprio on public.pacientes;
create policy pac_proprio on public.pacientes for select using (user_id = auth.uid() and ativo);

-- ---------------------------------------------------------------------
-- FOTOS DE EVOLUÇÃO
-- Arquivos num "bucket" PRIVADO: nada tem link público. Cada foto só abre
-- por um link temporário (2 minutos) gerado para o próprio paciente ou a equipe.
-- ---------------------------------------------------------------------
create table if not exists public.fotos (
  id           uuid primary key default gen_random_uuid(),
  paciente_id  uuid not null references public.pacientes(id) on delete cascade,
  data         date not null default current_date,
  angulo       text not null default 'frente' check (angulo in ('frente','perfil','costas','outro')),
  caminho      text not null unique,
  obs          text,
  criado_em    timestamptz not null default now()
);
create index if not exists fotos_paciente_data on public.fotos (paciente_id, data);
alter table public.fotos enable row level security;

drop policy if exists fotos_equipe on public.fotos;
create policy fotos_equipe on public.fotos for all using (public.is_equipe()) with check (public.is_equipe());
drop policy if exists fotos_le on public.fotos;
create policy fotos_le on public.fotos for select using (paciente_id = public.meu_paciente_id());
drop policy if exists fotos_insere on public.fotos;
create policy fotos_insere on public.fotos for insert with check (paciente_id = public.meu_paciente_id());
drop policy if exists fotos_apaga on public.fotos;
create policy fotos_apaga on public.fotos for delete using (paciente_id = public.meu_paciente_id());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg'];

-- Cada paciente só mexe na própria pasta: fotos/<id do paciente>/arquivo.jpg
drop policy if exists fotos_obj_le on storage.objects;
create policy fotos_obj_le on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and (public.is_equipe() or (storage.foldername(name))[1] = public.meu_paciente_id()::text));
drop policy if exists fotos_obj_insere on storage.objects;
create policy fotos_obj_insere on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (public.is_equipe() or (storage.foldername(name))[1] = public.meu_paciente_id()::text));
drop policy if exists fotos_obj_apaga on storage.objects;
create policy fotos_obj_apaga on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (public.is_equipe() or (storage.foldername(name))[1] = public.meu_paciente_id()::text));

-- Bioimpedância enviada por foto do relatório (a equipe lança os valores depois)
alter table public.bioimpedancias alter column peso_kg drop not null;
alter table public.bioimpedancias add column if not exists foto_caminho text;
