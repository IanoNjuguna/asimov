"use client";

import Link from "next/link";
import { Avatar } from "./Avatar";
import { useAvatar } from "./useAvatar";
import { useWallet } from "@/lib/wallet";

/**
 * The way into the account page, and only when there is an account to look at. A tile
 * rather than a pill: one corner everywhere, and it lines up with the h1 beside it.
 *
 * Once the wallet owns a picture the tile carries it, drawn at 24 because that is the art's
 * own size and the tile is 44 wide: one sprite, no resampling, and the row keeps the height it
 * has always had next to the mark.
 */
export function AccountButton() {
  const { account } = useWallet();
  const { imageUrl } = useAvatar(account?.address ?? null);
  if (!account) return null;

  return (
    <Link href="/account" aria-label="Account" className="btn btn-icon btn-secondary leading-none">
      <Avatar imageUrl={imageUrl} label={account.label ?? account.address} size={24} />
    </Link>
  );
}
