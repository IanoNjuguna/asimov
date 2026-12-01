"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ReceiveSheet } from "./ReceiveSheet";
import { Sheet } from "./Sheet";
import { useWallet } from "@/lib/wallet";

const KEY = "asimov:welcomed";
const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

/**
 * The moment after a first sign-in: the wallet exists, so tell them that, and put the one
 * thing standing between them and a trade in front of it. Funding completes setup; a tour
 * does not.
 *
 * Shown once per browser, on the first wallet that appears, and never again after the sheet
 * is closed however it is closed.
 *
 * It states no holdings. The balance read has not answered by the time this opens, so a line
 * about it would rewrite itself under the reader's thumb, and the portfolio now prints the
 * figure where people go to ask. What is left is true on every screen: the floor, the rail,
 * and the address three lines up.
 */
export function WelcomeSheet() {
  const { account } = useWallet();
  const [open, setOpen] = useState(false);
  const [receiving, setReceiving] = useState(false);

  useEffect(() => {
    if (!account) return;
    void (async () => {
      await Promise.resolve();
      try {
        if (!window.localStorage.getItem(KEY)) setOpen(true);
      } catch {
        // No storage, no welcome: better silent than repeated.
      }
    })();
  }, [account]);

  const close = () => {
    setOpen(false);
    try {
      window.localStorage.setItem(KEY, "1");
    } catch {
      // Closing is enough for this session.
    }
  };

  if (!account) return null;

  return (
    <>
      <Sheet open={open} onClose={close} labelledBy="welcome-title">
      <p className="label text-dim">Signed in</p>
      <h2 id="welcome-title" className="mt-1.5 text-[18px] font-semibold leading-snug text-ink">
        Your wallet is ready
      </h2>
      <p className="mt-2 font-mono text-[12px] text-muted">{short(account.address)}</p>

      <p className="mt-3 text-[13px] leading-relaxed text-muted">
        Trading starts from 5 USDC, plus a little SOL for network fees.
      </p>

      <div className="mt-4 space-y-2">
        {/* The address IS the answer to "add funds": sending here is the whole of it, and a code
            is quicker to scan than an address is to type. It used to open the account screen,
            which answers a different question. */}
        <button
          type="button"
          onClick={() => {
            close();
            setReceiving(true);
          }}
          className="btn btn-primary w-full"
        >
          Add funds
        </button>
        <Link href="/markets" onClick={close} className="btn btn-sm btn-quiet w-full text-muted">
          Look around first
        </Link>
      </div>

      <p className="mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-dim">
        Nothing is charged until you place an order, and every order asks your wallet to sign.
      </p>
    </Sheet>

    {/* A sibling, not a child: a closed Sheet renders nothing at all, so a sheet nested inside
        one would never mount. */}
    <ReceiveSheet
      open={receiving}
      onClose={() => setReceiving(false)}
      address={account.address}
    />
    </>
  );
}
