// Server only: the leaderboard reads the trades table with the secret key.
//
// No SDK. This is one GET against a view, at most 25 rows, and the browser never talks to
// Supabase, so nothing from it belongs in the app bundle.
//
// The three outcomes are deliberately distinct. A board with no rows and a board that cannot be
// read look the same in a table and mean opposite things to the person looking at the screen.

export type RankingRow = {
  wallet: string;
  /** USD notional moved, in micro units, as PostgREST returns a bigint. */
  usdMicro: string;
  trades: number;
  lastTrade: string | null;
};

export type Board =
  | { kind: "ready"; rows: RankingRow[] }
  | { kind: "unconfigured"; rows: [] }
  | { kind: "unreadable"; rows: []; note: string };

const LIMIT = 25;
const COLUMNS = "wallet,usd_micro,trades,last_trade";

/** The board, or the reason there is none. Never throws: the screen has to render either way. */
export async function getLeaderboard(): Promise<Board> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { kind: "unconfigured", rows: [] };

  const query = `${url.replace(/\/+$/, "")}/rest/v1/leaderboard?select=${COLUMNS}&order=usd_micro.desc&limit=${LIMIT}`;

  try {
    const res = await fetch(query, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
    });
    if (!res.ok) return { kind: "unreadable", rows: [], note: `The board answered ${res.status}.` };
    return { kind: "ready", rows: parseRows(await res.json()) };
  } catch (e) {
    return {
      kind: "unreadable",
      rows: [],
      note: e instanceof Error ? e.message : "The board could not be read.",
    };
  }
}

/**
 * A row that cannot be trusted is dropped rather than rendered as a zero. PostgREST sends a bigint
 * as a JSON number, which loses precision above 2^53, so a string is the shape to expect first.
 */
export function parseRows(input: unknown): RankingRow[] {
  if (!Array.isArray(input)) return [];

  const rows: RankingRow[] = [];
  for (const raw of input) {
    if (typeof raw !== "object" || raw === null) continue;
    const record = raw as Record<string, unknown>;

    const wallet = record.wallet;
    if (typeof wallet !== "string" || !wallet) continue;

    const micro = asDigits(record.usd_micro);
    if (micro === null) continue;

    rows.push({
      wallet,
      usdMicro: micro,
      trades: asCount(record.trades),
      lastTrade: typeof record.last_trade === "string" ? record.last_trade : null,
    });
  }
  return rows;
}

function asDigits(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return String(Math.trunc(value));
  if (typeof value === "string" && /^\d{1,18}$/.test(value)) return value;
  return null;
}

function asCount(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^\d{1,9}$/.test(value)) return Number(value);
  return 0;
}
