-- Identity comes in two stages, because the venue's tape and the chain answer different halves.
--
-- GET /prediction/v1/trades names the wallet, the market, the side, the size and its own order id,
-- and nothing else: no transaction signature, no slot. The table required both, so nothing could
-- ever be written to it. Key the row on what the venue does give us, and let the chain fill the
-- rest in a second pass.

alter table public.trades
  add column trade_id text,
  alter column signature drop not null,
  alter column slot drop not null;

-- A keeper may fill one order in parts, each with its own timestamp, so the order id alone is not a
-- key: (trade_id, block_time) is. NULLS DISTINCT is the default, so this index never collides with
-- a row written by some future signature-first path.
alter table public.trades drop constraint trades_once_per_wallet_per_tx;
create unique index trades_once_per_fill on public.trades (trade_id, block_time);

-- Enrichment finds the row it is completing by the transaction it matched, so this is a lookup
-- rather than a key: one transaction can fill two rows for two wallets.
create index trades_by_signature on public.trades (signature) where signature is not null;

-- A row with neither identifier cannot be deduplicated by anything, so it must not exist.
alter table public.trades
  add constraint trades_identified check (trade_id is not null or signature is not null);

comment on column public.trades.trade_id is
  'The venue''s own order id ("order-5167255"). Not a transaction signature; it is what the tape deduplicates on.';
comment on column public.trades.signature is
  'The Solana transaction that moved the money, when the chain read has found it. Null on a fill the tape reported and the chain has not matched yet.';

-- The first version of this table described itself as filled by a "per-market tape read". There is
-- no such read: the tape ignores every filter and returns one global window of twenty fills. Say
-- what is true, because that comment is the only spec this table has.
comment on table public.trades is
  'One row per fill, keyed on the venue''s own order id. Written from the venue tape, named with the transaction later; the leaderboard is a GROUP BY over it.';
