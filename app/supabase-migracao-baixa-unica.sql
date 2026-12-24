-- =====================================================================
-- Sistema TI · BAIXA DE ESTOQUE QUE NÃO REPETE
-- ---------------------------------------------------------------------
-- Rode no SQL Editor do Supabase. É seguro repetir. Precisa do
-- supabase-migracao-estoque-atomico.sql, que já roda antes.
--
-- A venda manda a baixa, o banco grava, e a internet cai antes de a
-- resposta chegar. O aparelho entende que não gravou, guarda na fila e
-- manda de novo quando a rede volta: saem 2 peças do estoque numa venda
-- de 1.
--
-- Agora cada baixa tem um id. O banco anota os que já fez, e o id repetido
-- só devolve o saldo, sem mexer em nada.
--
-- O nome é outro, e não uma versão nova de mover_estoque: duas funções com
-- o mesmo nome confundem a API, e ela recusa as duas.
-- =====================================================================

create table if not exists estoque_movidos (
  "lojaId" uuid not null references lojas(id) on delete cascade,
  id text not null,
  "produtoId" text not null,
  quantidade numeric not null,
  "criadoEm" timestamptz not null default now(),
  primary key ("lojaId", id)
);

create index if not exists estoque_movidos_data_idx on estoque_movidos ("lojaId", "criadoEm");

alter table estoque_movidos enable row level security;
grant select, insert, delete on estoque_movidos to authenticated;

drop policy if exists "loja_ler" on estoque_movidos;
create policy "loja_ler" on estoque_movidos
  for select to authenticated using ("lojaId" = loja_atual());

drop policy if exists "loja_inserir" on estoque_movidos;
create policy "loja_inserir" on estoque_movidos
  for insert to authenticated
  with check ("lojaId" = loja_atual() and loja_pode_gravar());

-- Só para a limpeza dos antigos, feita pela função abaixo.
drop policy if exists "loja_apagar" on estoque_movidos;
create policy "loja_apagar" on estoque_movidos
  for delete to authenticated
  using ("lojaId" = loja_atual() and "criadoEm" < now() - interval '90 days');

create or replace function mover_estoque_uma_vez(p_id text, p_produto text, p_qtd numeric)
returns numeric
language plpgsql
set search_path = public
as $$
declare
  v_saldo numeric;
begin
  -- Anota antes de mexer. Se a baixa falhar, a anotação volta atrás junto.
  -- Duas tentativas ao mesmo tempo: a segunda espera a primeira terminar.
  insert into estoque_movidos ("lojaId", id, "produtoId", quantidade)
  values (loja_atual(), p_id, p_produto, p_qtd)
  on conflict do nothing;

  if not found then
    select quantidade into v_saldo from produtos where id = p_produto;
    return v_saldo;
  end if;

  -- Nenhuma fila espera três meses. Sem isto a tabela cresceria para sempre.
  delete from estoque_movidos
   where "lojaId" = loja_atual() and "criadoEm" < now() - interval '90 days';

  return mover_estoque(p_produto, p_qtd);
end $$;

grant execute on function mover_estoque_uma_vez(text, text, numeric) to authenticated;

-- Confere: deve aparecer uma linha, "mover_estoque_uma_vez".
select proname as funcao, pg_get_function_arguments(oid) as argumentos
  from pg_proc where proname = 'mover_estoque_uma_vez';
