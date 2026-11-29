-- Supabase's default privileges grant every new object in public to anon and authenticated, so
-- `grant select on public.leaderboard to service_role` in the previous migration did NOT make the
-- view server-only: the publishable key could still select it.
--
-- What saved it was security_invoker plus RLS on public.trades, which turned a client read into
-- zero rows. That is the worse failure of the two: an empty board renders as "Nobody on the board
-- yet", so a permissions mistake would read as a quiet app instead of a refusal. Take the grant
-- away, and a client read is a loud 401.

revoke all on public.leaderboard from anon, authenticated;

grant select on public.leaderboard to service_role;
