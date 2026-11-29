-- A profile picture is an NFT the wallet minted from this app.
--
-- The chain owns the NFT; this table only holds what a server render needs to paint
-- the avatar without a chain call. One row per wallet, because one picture per wallet
-- is the product rule and the primary key is what enforces it.

create table public.avatar (
  wallet text primary key,
  asset text not null unique,
  image_url text not null,
  minted_at timestamptz not null default now()
);

alter table public.avatar enable row level security;

-- Supabase hands every new object in public to anon and authenticated by default. The
-- row is read with the secret key from a route, so the publishable key must be blind.
revoke all on public.avatar from anon, authenticated;
grant select, insert, update on public.avatar to service_role;

comment on table public.avatar is
  'One row per wallet that minted a profile picture. Written after the mint confirms; the asset address is the proof, this is the cache.';
comment on column public.avatar.asset is
  'The Metaplex Core asset address, owned by the wallet. Unique, so one asset cannot back two rows.';
comment on column public.avatar.image_url is
  'The PNG in the Supabase bucket. Also baked into the metadata JSON the asset points at.';
