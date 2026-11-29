-- One transaction names one fill.
--
-- Enrichment matches a tape row to a transaction by wallet, direction, size and time. A wallet that
-- trades twice inside a minute has two transactions a few seconds apart, and a match made in one
-- refresh cannot see the match made in the one before it: measured on a live wallet, two different
-- fills ended up pointing at the same transaction within four refreshes. The row that claims the
-- transaction second is wrong, and a wrong link is worse than no link.
--
-- So the database enforces it. A second claim arrives as a conflict, the writer leaves that row
-- unnamed, and the next refresh tries again with a transaction that is still free.

create unique index trades_one_fill_per_tx on public.trades (signature) where signature is not null;
