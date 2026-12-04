-- Minhas Finanças — tabela de sincronização (cole no Supabase: SQL Editor → New query → Run)
-- Uma linha por usuária, protegida por RLS: só o dono lê e grava os próprios dados.

create table if not exists public.financas_estado (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.financas_estado enable row level security;

drop policy if exists "financas: dono le"      on public.financas_estado;
drop policy if exists "financas: dono insere"  on public.financas_estado;
drop policy if exists "financas: dono atualiza" on public.financas_estado;
drop policy if exists "financas: dono apaga"   on public.financas_estado;

create policy "financas: dono le"       on public.financas_estado for select using (auth.uid() = user_id);
create policy "financas: dono insere"   on public.financas_estado for insert with check (auth.uid() = user_id);
create policy "financas: dono atualiza" on public.financas_estado for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "financas: dono apaga"    on public.financas_estado for delete using (auth.uid() = user_id);
