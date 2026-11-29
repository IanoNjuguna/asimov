"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = { children: ReactNode; fallback: ReactNode; onError?: () => void };
type State = { failed: boolean };

/**
 * A boundary for vendor code. If the CDP provider cannot initialise — a network error, a
 * missing domain allowlist entry, or their API being down — the app renders its fallback
 * instead of the Next error overlay. An optional login is not allowed to take the product
 * with it.
 */
export class Boundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn(
      "[cdp] wallet unavailable:",
      error.message,
      info.componentStack?.split("\n").slice(0, 3).join(" "),
    );
    this.props.onError?.();
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
