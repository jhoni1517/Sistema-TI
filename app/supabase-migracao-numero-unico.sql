-- =====================================================================
-- Sistema TI · NÚMERO DE VENDA E DE OS QUE NÃO REPETE
-- ---------------------------------------------------------------------
-- Rode no SQL Editor do Supabase. É seguro repetir.
--
-- Balcão e celular abrindo uma OS no mesmo instante calculavam o mesmo
-- número. Na venda, o cupom repete. Na OS é pior: o cliente acompanha o
-- conserto PELO NÚMERO e pode ver o aparelho de outra pessoa.
--
-- O sistema continua sugerindo o número. Se ele já existir na loja, o banco
-- põe o próximo. Só vale para registro NOVO: o que já está gravado não muda
-- de número, porque o papel já está na mão do cliente.
-- =====================================================================

create or replace function numero_sem_repetir()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_repetido boolean;
begin
  if new."lojaId" is null then
    return new;
  end if;

  -- Uma loja por vez: sem a trava, as duas gravações olham ao mesmo tempo,
  -- as duas não acham nada e as duas gravam o mesmo número.
  perform pg_advisory_xact_lock(hashtext('numero-' || tg_table_name || new."lojaId"::text));

  if tg_table_name = 'vendas' then
    -- A gravação da tela é um upsert, e o gatilho de inserir dispara também
    -- quando a linha já existe. Essa fica com o número que tem.
    if exists (select 1 from vendas where id = new.id) then
      return new;
    end if;
    select exists (
      select 1 from vendas where "lojaId" = new."lojaId" and numero = new.numero
    ) into v_repetido;
    if v_repetido or new.numero is null then
      select coalesce(max(numero), 0) + 1 into new.numero from vendas where "lojaId" = new."lojaId";
    end if;
  else
    if exists (select 1 from ordens where id = new.id) then
      return new;
    end if;
    select exists (
      select 1 from ordens where "lojaId" = new."lojaId" and numero = new.numero
    ) into v_repetido;
    if v_repetido or new.numero is null then
      select coalesce(max(numero), 0) + 1 into new.numero from ordens where "lojaId" = new."lojaId";
    end if;
  end if;

  return new;
end $$;

drop trigger if exists numero_sem_repetir on vendas;
create trigger numero_sem_repetir before insert on vendas
  for each row execute function numero_sem_repetir();

drop trigger if exists numero_sem_repetir on ordens;
create trigger numero_sem_repetir before insert on ordens
  for each row execute function numero_sem_repetir();

create index if not exists vendas_numero_idx on vendas ("lojaId", numero);
create index if not exists ordens_numero_idx on ordens ("lojaId", numero);

-- Confere: têm que aparecer DUAS linhas, "ordens" e "vendas".
select event_object_table as tabela, trigger_name as gatilho
  from information_schema.triggers
 where trigger_name = 'numero_sem_repetir'
 order by 1;
