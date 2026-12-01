-- Teste de segurança do banco do Contador.
-- Rode no SQL Editor do Supabase. Não deixa nada salvo: no fim ele mostra o resultado como "erro"
-- de propósito, e isso desfaz tudo (os usuários de teste e as linhas somem).
-- Cada item deve dizer "bloqueado" ou "OK". Se aparecer "FALHOU", tem um buraco.
do $$
declare
  a uuid := '00000000-0000-4000-8000-00000000000a';
  b uuid := '00000000-0000-4000-8000-00000000000b';
  out text := '';
  n int;
  v text;
begin
  insert into auth.users (id, email, aud, role, instance_id)
  values (a, 'teste-a@contador.invalid', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
         (b, 'teste-b@contador.invalid', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  insert into public.records (user_id, id, kind, data, updated_at) values (a, 'r1', 'people', '{"name":"Mae"}', 1000);
  out := out || '1 grava o próprio: OK | ';

  begin
    insert into public.records (user_id, id, kind, data, updated_at) values (b, 'r2', 'people', '{}', 1000);
    out := out || '2 gravar em nome de outro: FALHOU | ';
  exception when others then out := out || '2 gravar em nome de outro: bloqueado | '; end;

  begin
    delete from public.records where id = 'r1';
    out := out || '3 apagar de verdade: FALHOU | ';
  exception when others then out := out || '3 apagar de verdade: bloqueado | '; end;

  insert into public.records (user_id, id, kind, data, updated_at) values (a, 'r1', 'people', '{"name":"VELHO"}', 500)
    on conflict (user_id, id) do update set data = excluded.data, updated_at = excluded.updated_at;
  select data->>'name' into v from public.records where id = 'r1';
  out := out || '4 versão velha não sobrescreve: ' || case when v = 'Mae' then 'OK' else 'FALHOU' end || ' | ';

  begin
    update public.records set updated_at = 99999999999999 where id = 'r1';
    out := out || '5 data no futuro: FALHOU | ';
  exception when others then out := out || '5 data no futuro: bloqueado | '; end;

  begin
    insert into public.records (user_id, id, kind, data, updated_at)
    values (a, 'grande', 'settings', jsonb_build_object('x', repeat('a', 400000)), 1000);
    out := out || '6 registro gigante: FALHOU | ';
  exception when others then out := out || '6 registro gigante: bloqueado | '; end;

  begin
    insert into public.records (user_id, id, kind, data, updated_at) values (a, 'r3', 'senhas', '{}', 1000);
    out := out || '7 tipo inventado: FALHOU | ';
  exception when others then out := out || '7 tipo inventado: bloqueado | '; end;

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.records where id = 'r1';
  out := out || '8 ler dados de outra conta: ' || case when n = 0 then 'bloqueado' else 'FALHOU' end || ' | ';
  update public.records set data = '{"name":"hack"}' where id = 'r1';
  get diagnostics n = row_count;
  out := out || '9 alterar dados de outra conta: ' || case when n = 0 then 'bloqueado' else 'FALHOU' end || ' | ';

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin
    select count(*) into n from public.records;
    out := out || '10 ler sem login: FALHOU';
  exception when others then out := out || '10 ler sem login: bloqueado'; end;

  raise exception 'RESULTADO (tudo desfeito): %', out;
end $$;
