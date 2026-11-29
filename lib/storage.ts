// Server only: Supabase Storage, which is where a profile picture's PNG and metadata live.
//
// The NFT points at a URL on our own project rather than at an uploader: the picture is
// reachable by any wallet or explorer, and there is no second account to hold.

const BUCKET = "avatars";

const project = () => {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return { url: url.replace(/\/+$/, ""), key };
};

export const storageConfigured = (): boolean => project() !== null;

/** The permanent URL a token's metadata points at. */
export function publicUrl(path: string): string | null {
  const target = project();
  if (!target) return null;
  return `${target.url}/storage/v1/object/public/${BUCKET}/${path}`;
}

/**
 * A public bucket, created once, idempotent on every later call. Supabase answers 400 when the
 * bucket already exists, which is not a failure: the upload that follows is the real test.
 */
async function ensureBucket(target: { url: string; key: string }): Promise<void> {
  const res = await fetch(`${target.url}/storage/v1/bucket`, {
    method: "POST",
    headers: {
      apikey: target.key,
      Authorization: `Bearer ${target.key}`,
      "Content-Type": "application/json",
    },
    cache: "no-store",
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true }),
  });
  if (!res.ok && res.status !== 400 && res.status !== 409) {
    throw new Error(`Storage would not open a bucket (${res.status}).`);
  }
}

/** Writes one object, overwriting. Returns false rather than throwing so a caller can answer. */
export async function putPublic(path: string, body: Blob | string, contentType: string): Promise<boolean> {
  const target = project();
  if (!target) return false;
  await ensureBucket(target);

  const res = await fetch(`${target.url}/storage/v1/object/${BUCKET}/${path}`, {
    method: "POST",
    headers: {
      apikey: target.key,
      Authorization: `Bearer ${target.key}`,
      "Content-Type": contentType,
      "x-upsert": "true",
    },
    cache: "no-store",
    body,
  });
  return res.ok;
}

/** Whether an object is already there, without downloading it. */
export async function exists(path: string): Promise<boolean> {
  const href = publicUrl(path);
  if (!href) return false;
  try {
    const res = await fetch(href, { method: "HEAD", cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}
