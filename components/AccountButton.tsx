"use client";

import Link from "next/link";
import { useWallet } from "@/lib/wallet";

/**
 * The way into the account page, and only when there is an account to look at. A tile
 * rather than a pill: one corner everywhere, and it lines up with the h1 beside it.
 */
export function AccountButton() {
  const { account } = useWallet();
  if (!account) return null;

  const mark = (account.label ?? account.address).slice(0, 1).toUpperCase();

  return (
    <Link
      href="/account"
      aria-label="Account"
      className="btn btn-icon btn-secondary font-mono text-[13px] leading-none"
    >
      {mark}
    </Link>
  );
}
