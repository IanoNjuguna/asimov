"use client";

import { createContext, useContext } from "react";

/**
 * Whether the CDP wallet is actually usable in this session.
 *
 * The email row lives outside the provider (it is in the wallet picker, which predates
 * all of this), so it has to ask rather than assume. A provider that failed to mount —
 * no domain allowlist, their API down, a blocked request — must leave no row behind,
 * because a row that throws on tap is worse than no row.
 */
export const CdpStatusContext = createContext(false);

export const useCdpReady = (): boolean => useContext(CdpStatusContext);
