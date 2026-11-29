"use client";

// Wallet Standard only: no vendor SDK, no wallet-adapter packages. A wallet announces
// itself on window, we read standard:connect and solana:signTransaction off it.

import { getWallets } from "@wallet-standard/app";
import type { Wallet } from "@wallet-standard/base";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

export const SOLANA_MAINNET = "solana:mainnet";

export type WalletAccount = {
  address: string;
  chains: readonly string[];
  features: readonly string[];
  label?: string;
};

type ConnectFeature = {
  connect(input?: { silent?: boolean }): Promise<{ accounts: readonly WalletAccount[] }>;
};

type DisconnectFeature = {
  disconnect(): Promise<void>;
};

type SignTransactionFeature = {
  signTransaction(input: {
    transaction: Uint8Array;
    account: WalletAccount;
    chain: string;
  }): Promise<readonly { signedTransaction: Uint8Array }[]>;
};

type EventsFeature = {
  on(
    event: "change",
    listener: (properties: { accounts?: readonly WalletAccount[] }) => void,
  ): () => void;
};

function feature<T>(wallet: Wallet, name: string): T | undefined {
  const f = (wallet.features as Record<string, unknown>)[name];
  return f as T | undefined;
}

export const walletName = (wallet: Wallet): string => wallet.name;

export type WalletState = {
  wallets: readonly Wallet[];
  wallet: Wallet | null;
  account: WalletAccount | null;
  connecting: boolean;
  connect(wallet: Wallet): Promise<void>;
  disconnect(): Promise<void>;
  /** Signs a serialized transaction and returns it base64 again. */
  signTransaction(base64: string): Promise<string>;
};

const WalletContext = createContext<WalletState | null>(null);

/**
 * The account we can trade with, or none.
 *
 * A wallet may expose more than Solana, and an account that does not list mainnet cannot sign the
 * venue's deposits, so the pick filters for it instead of falling back to whatever came first.
 */
export const pickAccount = (accounts: readonly WalletAccount[]): WalletAccount | null =>
  accounts.find((account) => account.chains.includes(SOLANA_MAINNET)) ?? null;

/**
 * Base64 of a signed transaction.
 *
 * `String.fromCharCode(...bytes)` overflows the argument list once a transaction grows past it, so
 * the bytes go up in slices and the pieces are joined.
 */
export function toBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = "";
  for (let index = 0; index < bytes.length; index += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(index, index + CHUNK));
  }
  return btoa(binary);
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallets, setWallets] = useState<readonly Wallet[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [account, setAccount] = useState<WalletAccount | null>(null);
  const [connecting, setConnecting] = useState(false);
  const walletRef = useRef<Wallet | null>(null);

  useEffect(() => {
    walletRef.current = wallet;
  }, [wallet]);

  useEffect(() => {
    const registry = getWallets();
    // A wallet that unregisters mid-session is gone: the extension was removed or the page lost it,
    // so the session ends with it rather than leaving a connection that can no longer sign.
    const sync = () => {
      const next = registry.get();
      setWallets(next);
      if (walletRef.current && !next.includes(walletRef.current)) {
        setWallet(null);
        setAccount(null);
      }
    };
    sync();
    const offRegister = registry.on("register", sync);
    const offUnregister = registry.on("unregister", sync);
    return () => {
      offRegister();
      offUnregister();
    };
  }, []);

  // A wallet can switch or drop an account without telling React, and signing would then use an
  // address the wallet no longer holds.
  useEffect(() => {
    if (!wallet) return;
    const events = feature<EventsFeature>(wallet, "standard:events");
    if (!events?.on) return;
    return events.on("change", ({ accounts }) => {
      if (!accounts) return;
      const next = pickAccount(accounts);
      setAccount(next);
      if (!next) setWallet(null);
    });
  }, [wallet]);

  const connect = useCallback(async (target: Wallet) => {
    const connectFeature = feature<ConnectFeature>(target, "standard:connect");
    if (!connectFeature) throw new Error(`${target.name} cannot connect.`);
    setConnecting(true);
    try {
      const { accounts } = await connectFeature.connect();
      const next = pickAccount(accounts);
      if (!next) {
        throw new Error(
          accounts.length === 0
            ? `${target.name} returned no account.`
            : `${target.name} exposes no ${SOLANA_MAINNET} account.`,
        );
      }
      setWallet(target);
      setAccount(next);
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    if (wallet) {
      await feature<DisconnectFeature>(wallet, "standard:disconnect")?.disconnect().catch(() => undefined);
    }
    setWallet(null);
    setAccount(null);
  }, [wallet]);

  const signTransaction = useCallback(
    async (base64: string) => {
      if (!wallet || !account) throw new Error("Connect a wallet first.");
      const signer = feature<SignTransactionFeature>(wallet, "solana:signTransaction");
      if (!signer) throw new Error(`${wallet.name} cannot sign transactions.`);
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const [signed] = await signer.signTransaction({
        transaction: bytes,
        account,
        chain: SOLANA_MAINNET,
      });
      if (!signed?.signedTransaction) throw new Error("The wallet returned no signature.");
      return toBase64(signed.signedTransaction);
    },
    [account, wallet],
  );

  const value = useMemo<WalletState>(
    () => ({ wallets, wallet, account, connecting, connect, disconnect, signTransaction }),
    [account, connect, connecting, disconnect, signTransaction, wallet, wallets],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletState {
  const value = useContext(WalletContext);
  if (!value) throw new Error("useWallet must be used inside WalletProvider.");
  return value;
}
