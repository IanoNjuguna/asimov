"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Sheet } from "@/components/Sheet";
import { Check } from "@/components/icons/Check";
import { Copy } from "@/components/icons/Copy";

/**
 * The address, and nothing else.
 *
 * Every wallet's receive screen is the same three things: a code to scan, the address in text for
 * a sender who is typing rather than scanning, and one line saying which chain this is. The line is
 * not decoration: the same string on another network is a different address, and the money sent to
 * it is gone.
 *
 * The QR is drawn on a panel whose polarity does not flip with the printing (see `--qr-ground`).
 */
export function ReceiveSheet({
  open,
  onClose,
  address,
}: {
  open: boolean;
  onClose: () => void;
  address: string;
}) {
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !address) return;
    let alive = true;
    // The inks come from the tokens rather than from this file, the same way the chart reads its
    // series colours: a canvas cannot resolve `var()`, and the two QR values are pinned anyway.
    const styles = getComputedStyle(document.documentElement);
    const ground = styles.getPropertyValue("--qr-ground").trim() || "#fffdf6";
    const ink = styles.getPropertyValue("--qr-ink").trim() || "#1a1712";
    QRCode.toDataURL(address, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 420,
      color: { dark: ink, light: ground },
    })
      .then((url) => {
        if (alive) setQr(url);
      })
      .catch(() => {
        if (alive) setQr(null);
      });
    return () => {
      alive = false;
    };
  }, [address, open]);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(id);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
    } catch {
      // A browser that refuses the clipboard still shows the address; selecting it by hand works.
    }
  }

  return (
    <Sheet open={open} onClose={onClose} labelledBy="receive-title">
      <p id="receive-title" className="label-lg text-ink">
        receive
      </p>

      <div className="mt-3 flex justify-center">
        <div
          className="rounded-md p-2"
          style={{ background: "var(--qr-ground)" }}
          aria-hidden
        >
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element -- a data URL, not a remote asset
            <img src={qr} alt="" width={168} height={168} className="block h-[168px] w-[168px]" />
          ) : (
            <span className="block h-[168px] w-[168px]" />
          )}
        </div>
      </div>

      <p className="mt-3 select-all break-all text-center font-mono text-[12px] leading-[1.5] text-ink">
        {address}
      </p>

      <button type="button" onClick={copy} className="btn btn-secondary mt-3 w-full">
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5" /> Copied
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" /> Copy address
          </>
        )}
      </button>

      <p className="mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-dim">
        USDC or SOL on Solana. The same characters on another network are a different address, and
        money sent to it cannot be recovered.
      </p>
    </Sheet>
  );
}
