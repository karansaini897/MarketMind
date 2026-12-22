
-- Atomic paper trade execution for the authenticated user.
create or replace function public.execute_paper_trade(
  p_client_order_id text,
  p_symbol text,
  p_side text,
  p_quantity numeric,
  p_fill_price numeric,
  p_fees numeric default 0,
  p_slippage_bps numeric default 0,
  p_source text default 'demo'
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_account public.paper_accounts%rowtype;
  v_existing public.paper_trades%rowtype;
  v_available numeric(14,4);
  v_cost numeric(14,2);
  v_new_balance numeric(14,2);
  v_trade public.paper_trades%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_client_order_id is null or
     char_length(trim(p_client_order_id)) not between 1 and 80 then
    raise exception 'Invalid order ID';
  end if;

  if p_symbol is null or
     p_symbol !~ '^[A-Z0-9^._&-]{1,22}$' then
    raise exception 'Invalid stock symbol';
  end if;

  if p_side not in ('BUY', 'SELL') then
    raise exception 'Invalid trade side';
  end if;

  if p_quantity is null or p_quantity <= 0 or
     p_fill_price is null or p_fill_price <= 0 or
     p_fees is null or p_fees < 0 or
     p_slippage_bps is null or p_slippage_bps < 0 then
    raise exception 'Invalid trade values';
  end if;

  if p_source not in ('live', 'delayed', 'demo') then
    raise exception 'Invalid price source';
  end if;

  -- Lock the account so concurrent orders cannot spend the same cash.
  select *
  into v_account
  from public.paper_accounts
  where user_id = v_user_id
  for update;

  if not found then
    raise exception 'Paper account not found';
  end if;

  -- Idempotency: do not execute the same order twice.
  select *
  into v_existing
  from public.paper_trades
  where user_id = v_user_id
    and client_order_id = p_client_order_id;

  if found then
    return jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'trade', to_jsonb(v_existing),
      'cashBalance', v_account.cash_balance
    );
  end if;

  v_cost := round(p_quantity * p_fill_price, 2);

  if p_side = 'BUY' then
    v_new_balance := v_account.cash_balance - v_cost - p_fees;

    if v_new_balance < 0 then
      raise exception 'Insufficient cash balance';
    end if;

  else
    -- Calculate shares currently owned from the trade history.
    select coalesce(sum(
      case when side = 'BUY' then quantity else -quantity end
    ), 0)
    into v_available
    from public.paper_trades
    where user_id = v_user_id
      and account_id = v_account.id
      and symbol = p_symbol;

    if v_available < p_quantity then
      raise exception 'Insufficient shares to sell';
    end if;

    v_new_balance := v_account.cash_balance + v_cost - p_fees;
  end if;

  insert into public.paper_trades (
    user_id, account_id, client_order_id,
    symbol, side, quantity, fill_price,
    fees, slippage_bps, source
  )
  values (
    v_user_id, v_account.id, p_client_order_id,
    p_symbol, p_side, p_quantity, p_fill_price,
    p_fees, p_slippage_bps, p_source
  )
  returning * into v_trade;

  update public.paper_accounts
  set cash_balance = v_new_balance
  where id = v_account.id;

  return jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'trade', to_jsonb(v_trade),
    'cashBalance', v_new_balance
  );
end;
$$;

revoke all on function public.execute_paper_trade(
  text, text, text, numeric, numeric, numeric, numeric, text
) from public, anon;

grant execute on function public.execute_paper_trade(
  text, text, text, numeric, numeric, numeric, numeric, text
) to authenticated;
