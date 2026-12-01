-- The feed prints a 24h change, and nothing upstream carries one: the venue's payload has today's
-- price and no history at all. So the app keeps its own reference, written every few minutes while
-- the app is being used, and reads back the row nearest to 24 hours ago.
--
-- Cheap on purpose: a feed page is around sixty markets, so a snapshot every five minutes is about
-- seventeen thousand rows a day. That is the only shape that makes the number honest, because
-- comparing against "whatever the writer last managed" would print a delta that claims a window it
-- does not have.

create table if not exists public.price_snapshots (
  market_id text not null,
  price_micro bigint not null check (price_micro >= 0 and price_micro <= 1000000),
  taken_at timestamptz not null default now(),
  primary key (market_id, taken_at)
);

create index if not exists price_snapshots_taken_at on public.price_snapshots (taken_at);

-- Read by the server with the secret key and by nothing else: the numbers are public, but there is
-- no reason for this table to answer an anon key.
alter table public.price_snapshots enable row level security;

-- The reference, resolved in SQL so the app never fetches a day of rows to pick one: for each
-- market, the snapshot closest to 24 hours ago, and only while it is inside a two-hour band around
-- the mark. Outside that band the view has no row for the market, and the screen prints nothing
-- rather than a comparison against a reference that is a day out of date.
create or replace view public.price_24h as
select distinct on (market_id)
  market_id,
  price_micro,
  taken_at,
  abs(extract(epoch from (taken_at - (now() - interval '24 hours')))) as drift_seconds
from public.price_snapshots
where taken_at > now() - interval '25 hours'
  and taken_at < now() - interval '23 hours'
order by market_id, drift_seconds;

comment on view public.price_24h is
  'Per market, the snapshot nearest to 24h ago within a two hour band. No row means no honest delta.';

-- Retention: the view reads one day, so anything older is dead weight. There is no pg_cron here,
-- so a weekly `delete from price_snapshots where taken_at < now() - interval ''14 days''` is the
-- whole of the maintenance.
