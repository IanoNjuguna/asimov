-- The feed writes a snapshot for every market it renders, at most once per five minutes per
-- process. That covers a day in which somebody opens the app. It does not cover the day before a
-- demo when nobody does, which is exactly the day the deltas need to have started.
--
-- So the database asks for the feed itself, every ten minutes. It is the same public URL a reader
-- hits: no endpoint of its own, no secret, no token anywhere. The page does the writing; this only
-- makes sure the page runs.
--
-- Ten minutes and not five because `price_24h` tolerates a reference an hour either side of the
-- mark, so twice the resolution would cost twice the requests and buy nothing.

-- pg_net is the outbound HTTP client; pg_cron is the scheduler. Both are Supabase extensions and
-- both are idempotent here, which matters because the migration runner may replay this file.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Re-scheduling the same name replaces the old job, so this file can be applied twice without
-- leaving two pokes every ten minutes.
select cron.unschedule('snapshot-feed')
where exists (select 1 from cron.job where jobname = 'snapshot-feed');

select cron.schedule(
  'snapshot-feed',
  '*/10 * * * *',
  $$
    select net.http_get(
      url := 'https://asimov.seti-live.workers.dev/markets',
      -- The Worker renders in under ten seconds when its cache is warm and can take longer on a
      -- cold isolate. Timing out is not an error here: the next run is ten minutes away.
      timeout_milliseconds := 25000
    );
  $$
);

comment on extension pg_cron is
  'Schedules the feed poke that keeps price_snapshots accumulating on a day nobody opens the app.';

-- Verify with:
--   select jobname, schedule, active from cron.job;
--   select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
--   select count(distinct taken_at) from public.price_snapshots;
