-- The board is a GROUP BY, so it is a view rather than a request that pulls rows and adds them up
-- in JavaScript. One GET reads at most 25 rows.
--
-- security_invoker means the caller's own permissions apply, so a client read is judged against
-- RLS on public.trades. The server reads with the secret key, which bypasses RLS.
--
-- Note: creating an object in public also grants it to anon and authenticated (Supabase default
-- privileges), so this file's own grant is not what keeps the board server-only. See
-- 20261129140000_leaderboard_grants.sql, which takes the client grant away.

create view public.leaderboard
with (security_invoker = true) as
select
  wallet,
  -- Volume moved, not net cash: a buy and a sell are both trading.
  sum(abs(usdc_delta))::bigint as usdc_micro,
  count(*)::bigint as trades,
  max(block_time) as last_trade
from public.trades
group by wallet;

-- The view is for the server's key only. Nothing else is granted, which is what makes an
-- accidental client read fail loudly instead of quietly returning the whole board.
grant select on public.leaderboard to service_role;

comment on view public.leaderboard is
  'USDC moved per wallet, summed from public.trades. Read by /api/leaderboard through the secret key; the publishable key has no grant.';
