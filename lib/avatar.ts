// Server only: the avatar rows, read and written with the secret key.
//
// No SDK, one table, and the browser never talks to Supabase. Same shape as lib/leaderboard:
// a read that returns a state rather than throwing, because the screen has to render either way.

export type Avatar = {
  /** The Metaplex Core asset the wallet owns. */
  asset: string;
  /** The PNG in the bucket, also the image inside the metadata JSON. */
  imageUrl: string;
};

const COLUMNS = "asset,image_url";

const rest = (suffix: string) => {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return { href: `${url.replace(/\/+$/, "")}/rest/v1/${suffix}`, key };
};

/** One wallet's picture, or null. An unconfigured build answers null rather than throwing. */
export async function getAvatar(wallet: string): Promise<Avatar | null> {
  const target = rest(`avatar?wallet=eq.${encodeURIComponent(wallet)}&select=${COLUMNS}&limit=1`);
  if (!target) return null;

  try {
    const res = await fetch(target.href, {
      headers: { apikey: target.key, Authorization: `Bearer ${target.key}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return parseAvatars(await res.json())[0] ?? null;
  } catch {
    return null;
  }
}

/**
 * Every picture for a list of wallets, in one query. The leaderboard paints 25 rows and
 * asking per row would be 25 requests for something nobody is going to be charged for.
 */
export async function getAvatars(wallets: readonly string[]): Promise<Map<string, Avatar>> {
  const found = new Map<string, Avatar>();
  if (wallets.length === 0) return found;

  const list = wallets.map((wallet) => `"${wallet}"`).join(",");
  const target = rest(`avatar?wallet=in.(${encodeURIComponent(list)})&select=wallet,${COLUMNS}`);
  if (!target) return found;

  try {
    const res = await fetch(target.href, {
      headers: { apikey: target.key, Authorization: `Bearer ${target.key}` },
      cache: "no-store",
    });
    if (!res.ok) return found;
    const raw = (await res.json()) as unknown;
    if (!Array.isArray(raw)) return found;
    for (const row of raw) {
      if (typeof row !== "object" || row === null) continue;
      const record = row as Record<string, unknown>;
      const wallet = record.wallet;
      const avatar = parseAvatar(record);
      if (typeof wallet === "string" && avatar) found.set(wallet, avatar);
    }
    return found;
  } catch {
    return found;
  }
}

/**
 * Records the mint. Called only after the transaction confirmed, so a row means money moved
 * and the NFT exists. A second mint for one wallet is refused by the primary key.
 */
export async function recordAvatar(wallet: string, avatar: Avatar): Promise<boolean> {
  const target = rest("avatar");
  if (!target) return false;

  const res = await fetch(target.href, {
    method: "POST",
    headers: {
      apikey: target.key,
      Authorization: `Bearer ${target.key}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    cache: "no-store",
    body: JSON.stringify([{ wallet, asset: avatar.asset, image_url: avatar.imageUrl }]),
  });
  return res.ok;
}

export function parseAvatars(input: unknown): Avatar[] {
  if (!Array.isArray(input)) return [];
  const rows: Avatar[] = [];
  for (const raw of input) {
    if (typeof raw !== "object" || raw === null) continue;
    const avatar = parseAvatar(raw as Record<string, unknown>);
    if (avatar) rows.push(avatar);
  }
  return rows;
}

function parseAvatar(record: Record<string, unknown>): Avatar | null {
  const asset = record.asset;
  const imageUrl = record.image_url;
  if (typeof asset !== "string" || !asset) return null;
  if (typeof imageUrl !== "string" || !imageUrl) return null;
  return { asset, imageUrl };
}
