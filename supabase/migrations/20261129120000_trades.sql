-- One row per wallet per transaction: what a wallet actually did on chain.
--
-- The leaderboard is a GROUP BY over this table, so the shape is chosen for the two rankings it
-- has to answer: per market, and per period. Nothing ranks from the venue's numbers.

create table public.trades (
  -- IDENTITY rather than serial: SQL standard, and the sequence cannot be orphaned by a rollback.
  id bigint generated always as identity primary key,

  -- Base58, so text. A signature is up to 88 characters, a wallet 44.
  signature text not null,
  wallet text not null,

  -- Which prediction market, as the venue names it.
  market_id text not null,

  -- Which outcome the wallet took, when the transaction makes it visible. Null is honest here:
  -- a deposit or a payout moves USDC without taking a side.
  side text check (side in ('yes', 'no')),

  -- Micro USDC as a big integer. Never a float: money in binary floating point rounds, and this
  -- column is summed for a ranking.
  usdc_delta bigint not null,

  -- The slot the transaction landed in, and when. timestamptz, because a "monthly" ranking is a
  -- time range and a timezone-less column turns that into a different question.
  slot bigint not null,
  block_time timestamptz not null,

  created_at timestamptz not null default now(),

  constraint trades_usdc_delta_not_zero check (usdc_delta <> 0),
  -- The indexer re-reads overlapping windows. This key makes that an upsert target instead of
  -- duplicate history.
  constraint trades_once_per_wallet_per_tx unique (signature, wallet)
);

-- Per-market ranking: filter to one market, group by wallet. usdc_delta rides along so the sum
-- never touches the heap.
create index trades_market_wallet_idx
  on public.trades (market_id, wallet)
  include (usdc_delta);

-- Period ranking: everything since the start of the month, newest first for any "recent" view.
create index trades_block_time_idx
  on public.trades (block_time desc);

-- Deny by default. The server reads with the secret key, which bypasses RLS. If the read ever
-- moves to the browser, the policy is one line and it should be written deliberately, not by
-- accident because RLS was off.
alter table public.trades enable row level security;

comment on table public.trades is
  'One row per fill, keyed on the venue''s own order id. Written from the venue tape, named with the transaction later; the leaderboard is a GROUP BY over it.';
comment on column public.trades.usdc_delta is
  'Micro USDC moved by this wallet in this transaction. Negative when USDC left the wallet.';
comment on column public.trades.side is
  'The outcome taken, when the transaction shows one. Null for deposits and payouts.';
