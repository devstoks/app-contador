-- Contador — banco na nuvem (Supabase)
-- Rode uma vez: Supabase > SQL Editor > New query > cole tudo > Run.
-- Pode rodar de novo sem problema (não apaga dados).

-- Uma tabela só guarda tudo da conta: pessoas, cartões, gastos, entradas, acertos,
-- pagamentos de fatura e ajustes. Cada linha é um registro do app em JSON.
create table if not exists public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 64),
  kind text not null,
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 300000),
  -- quando foi editado no aparelho (ms). A versão maior vence.
  updated_at bigint not null,
  -- apagado no app (os aparelhos precisam saber que sumiu)
  deleted_at bigint,
  -- quando o servidor recebeu: os aparelhos baixam só o que é mais novo que isso
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

-- tipos de registro que o app conhece (cofrinhos entraram depois: recria a regra)
alter table public.records drop constraint if exists records_kind_check;
alter table public.records add constraint records_kind_check check (
  kind in ('people', 'cards', 'expenses', 'incomes', 'transfers', 'invoicePayments', 'savings', 'savingsMoves', 'settings')
);

create index if not exists records_user_server_updated_idx
  on public.records (user_id, server_updated_at);

-- Uma edição antiga nunca passa por cima de uma mais nova
-- (ex.: o celular ficou offline e volta com uma versão de ontem).
create or replace function public.records_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  limite bigint := (extract(epoch from now()) * 1000)::bigint + 7 * 86400000;
begin
  -- relógio do aparelho muito adiantado não pode "travar" um registro no futuro
  if new.updated_at > limite or new.updated_at < 0 then
    raise exception 'updated_at fora do intervalo permitido';
  end if;
  if tg_op = 'UPDATE' then
    if new.user_id <> old.user_id then
      raise exception 'não é permitido mudar o dono do registro';
    end if;
    if new.updated_at < old.updated_at then
      return old;
    end if;
  end if;
  new.server_updated_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists records_before_write on public.records;
create trigger records_before_write
  before insert or update on public.records
  for each row execute function public.records_before_write();

-- Segurança: cada pessoa só enxerga e altera as próprias linhas.
alter table public.records enable row level security;

drop policy if exists "records: ler os meus" on public.records;
create policy "records: ler os meus" on public.records
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "records: criar os meus" on public.records;
create policy "records: criar os meus" on public.records
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "records: alterar os meus" on public.records;
create policy "records: alterar os meus" on public.records
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Não existe política de DELETE: o app só marca como apagado (deleted_at).

-- o Supabase dá todas as permissões por padrão: deixamos só ler, criar e alterar
revoke all on public.records from anon, authenticated;
grant select, insert, update on public.records to authenticated;
revoke execute on function public.records_before_write() from public, anon, authenticated;

-- ============================================================
-- Painel do app (admin): tempo de uso e números gerais
-- Ninguém lê a tabela activity direto; o app só chama as funções abaixo.
-- ============================================================
create table if not exists public.activity (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  seconds integer not null default 0 check (seconds between 0 and 86400),
  sessions integer not null default 0,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.activity enable row level security;
revoke all on public.activity from anon, authenticated;

-- soma até 120s por chamada no dia de hoje (horário de Brasília)
create or replace function public.touch_activity(secs integer, new_session boolean default false)
 returns void language plpgsql security definer set search_path to ''
as $function$
declare
  uid uuid := auth.uid();
  d date := (now() at time zone 'America/Sao_Paulo')::date;
  s integer := least(greatest(coalesce(secs, 0), 0), 120);
begin
  if uid is null then
    return;
  end if;
  insert into public.activity (user_id, day, seconds, sessions)
  values (uid, d, s, case when new_session then 1 else 0 end)
  on conflict (user_id, day) do update
    set seconds = least(public.activity.seconds + excluded.seconds, 86400),
        sessions = least(public.activity.sessions + excluded.sessions, 10000),
        last_seen = now();
end;
$function$;
revoke execute on function public.touch_activity(integer, boolean) from public, anon;
grant execute on function public.touch_activity(integer, boolean) to authenticated;

-- só a conta do dev pode chamar (checagem pelo id da conta, no servidor)
create or replace function public.admin_stats()
 returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare
  today date := (now() at time zone 'America/Sao_Paulo')::date;
  result jsonb;
begin
  if auth.uid() is distinct from '33e38ccf-987d-493d-ac33-4890c67589d2'::uuid then
    raise exception 'acesso negado' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'generated_at', now(),
    'users_total', (select count(*) from auth.users),
    'users_today', (select count(*) from auth.users where (created_at at time zone 'America/Sao_Paulo')::date = today),
    'users_7d', (select count(*) from auth.users where (created_at at time zone 'America/Sao_Paulo')::date > today - 7),
    'users_30d', (select count(*) from auth.users where (created_at at time zone 'America/Sao_Paulo')::date > today - 30),
    'users_with_data', (select count(distinct user_id) from public.records where deleted_at is null and kind <> 'settings'),
    'online_now', (select count(distinct user_id) from public.activity where last_seen > now() - interval '2 minutes'),
    'active_today', (select count(*) from public.activity where day = today),
    'active_7d', (select count(distinct user_id) from public.activity where day > today - 7),
    'active_30d', (select count(distinct user_id) from public.activity where day > today - 30),
    'avg_seconds_today', (select coalesce(round(avg(seconds)), 0) from public.activity where day = today),
    'avg_seconds_7d', (select coalesce(round(avg(seconds)), 0) from public.activity where day > today - 7),
    'total_seconds_today', (select coalesce(sum(seconds), 0) from public.activity where day = today),
    'sessions_7d', (select coalesce(sum(sessions), 0) from public.activity where day > today - 7),
    'avg_session_seconds_7d', (
      select coalesce(round(sum(seconds)::numeric / nullif(sum(sessions), 0)), 0)
      from public.activity where day > today - 7
    ),
    'by_day', (
      select jsonb_agg(jsonb_build_object(
        'day', g.day,
        'signups', (select count(*) from auth.users u where (u.created_at at time zone 'America/Sao_Paulo')::date = g.day),
        'active', (select count(*) from public.activity a where a.day = g.day),
        'avg_seconds', (select coalesce(round(avg(a.seconds)), 0) from public.activity a where a.day = g.day)
      ) order by g.day)
      from (select generate_series(today - 29, today, interval '1 day')::date as day) g
    ),
    'records', (
      select coalesce(jsonb_object_agg(kind, n), '{}'::jsonb)
      from (select kind, count(*) as n from public.records where deleted_at is null group by kind) k
    )
  ) into result;
  return result;
end;
$function$;
revoke execute on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;

-- lista de contas para o painel do dev: nome, foto e uso (só a conta do dev)
create or replace function public.admin_users()
 returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare
  today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if auth.uid() is distinct from '33e38ccf-987d-493d-ac33-4890c67589d2'::uuid then
    raise exception 'acesso negado' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(row order by (row->>'last_seen') desc nulls last, (row->>'created_at') desc)
    from (
      select jsonb_build_object(
        'id', u.id,
        'email', u.email,
        'name', coalesce(nullif(trim(s.data->>'myName'), ''), nullif(trim(u.raw_user_meta_data->>'name'), ''), split_part(u.email, '@', 1)),
        'photo', nullif(s.data->>'photo', ''),
        'role', nullif(trim(s.data->>'role'), ''),
        'created_at', u.created_at,
        'last_seen', a.last_seen,
        'seconds_7d', coalesce(a.seconds_7d, 0),
        'records', (select count(*) from public.records r where r.user_id = u.id and r.deleted_at is null and r.kind <> 'settings')
      ) as row
      from auth.users u
      left join public.records s on s.user_id = u.id and s.kind = 'settings' and s.id = 'settings' and s.deleted_at is null
      left join lateral (
        select max(x.last_seen) as last_seen,
               sum(x.seconds) filter (where x.day > today - 7) as seconds_7d
        from public.activity x where x.user_id = u.id
      ) a on true
    ) t
  ), '[]'::jsonb);
end;
$function$;
revoke execute on function public.admin_users() from public, anon;
grant execute on function public.admin_users() to authenticated;
