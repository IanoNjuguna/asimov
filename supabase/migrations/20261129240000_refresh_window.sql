-- One window, shared by every instance.
--
-- The refresh guard was two module-level variables. On Workers that is one window per isolate, and
-- isolates are many and short-lived: a cold one starts its clock at zero, so it polls the venue
-- immediately, and the serialiser that keeps one process under the venue's 0.5 req/s keyless limit
-- does nothing for the fleet as a whole.
--
-- Claiming the window is one UPDATE whose WHERE clause IS the ten seconds. Postgres serialises the
-- candidates on the row, so the loser re-checks the condition against the winner's value and updates
-- nothing: the returned row is the verdict, and no separate lock or second statement is needed.

create table public.refresh_window (
  -- Which clock. "trades" is the venue poll; a second poller gets its own row, not a second column.
  id text primary key,

  -- When the winner last took the window. Seeded at the epoch so the first reader after a deploy polls.
  last_attempt timestamptz not null default to_timestamp(0)
);

comment on table public.refresh_window is
  'One row per shared clock. The instance that moves last_attempt owns the next window; every other instance reads the stored board and leaves the venue alone.';

-- Deny by default, as with trades: the server writes with the secret key, which bypasses RLS.
alter table public.refresh_window enable row level security;

insert into public.refresh_window (id) values ('trades');
