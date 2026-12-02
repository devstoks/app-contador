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
