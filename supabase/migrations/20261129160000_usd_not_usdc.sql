-- The venue does not settle in USDC.
--
-- A fill moves JupUSD (JuprjznTrTSp2UFa3ZBUFgwdAmtZCq4MQCwysN55USD) between the wallet and the
-- venue. A chain read that looked for USDC found no USDC at all in those transactions, so every row
-- stayed anonymous, and the column name was the reason: it sent the reader looking for a token the
-- transaction never contains. The figure the tape reports is a dollar notional, which is what the
-- board sums, so the column and the view say USD from here and stop naming a token.

alter table public.trades rename column usdc_delta to usd_delta;

-- A view cannot rename a column in place, so it is rebuilt. Its grants and comments go with it,
-- which is why they are issued again rather than assumed.
drop view public.leaderboard;

create view public.leaderboard
with (security_invoker = true) as
select
  wallet,
  -- Volume moved, not net cash: a buy and a sell are both trading.
  sum(abs(usd_delta))::bigint as usd_micro,
  count(*)::bigint as trades,
  max(block_time) as last_trade
from public.trades
group by wallet;

-- Supabase grants every new object in public to anon and authenticated, so this pair is not
-- decoration: without it the browser's key could select the board.
revoke all on public.leaderboard from anon, authenticated;
grant select on public.leaderboard to service_role;

comment on view public.leaderboard is
  'USDC-denominated volume per wallet, summed from public.trades. Read through the secret key; the publishable key has no grant.';
comment on column public.trades.usd_delta is
  'Micro USD moved by this wallet in this fill, as the venue reports it. Negative when the wallet paid.';
