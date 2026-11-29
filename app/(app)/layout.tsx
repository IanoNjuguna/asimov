import { Dock } from "@/components/Dock";
import { CdpAutoConnect } from "@/components/CdpAutoConnect";
import { CdpGate } from "@/components/CdpGate";
import { WelcomeSheet } from "@/components/WelcomeSheet";
import { WalletProvider } from "@/lib/wallet";

/**
 * The app shell: a phone-width column and the dock, for the routes that ARE the
 * product. Grouped so the landing page at `/` can sit outside it and use a
 * laptop's width.
 *
 * `parentheses` make `(app)` a group rather than a segment, so these routes keep
 * their own paths: `/markets`, `/m/<id>`, `/portfolio`, `/create`.
 *
 * `CdpGate` sits above the wallet provider on purpose: the embedded wallet registers
 * itself on the Wallet Standard, and the provider is listening for registrations, so
 * order is the only thing that has to be right here. `CdpAutoConnect` sits inside it,
 * because it uses the wallet state, not the vendor's. `WelcomeSheet` is inside the
 * provider for the same reason: it is the one-time "your wallet is ready" moment, not
 * a screen of its own.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <CdpGate>
      <WalletProvider>
        <CdpAutoConnect />
        <WelcomeSheet />
        <div className="mx-auto flex min-h-dvh w-full max-w-[520px] flex-col">
          {/* The dock's middle tile is raised 20px above the bar, so the reserve is the bar plus
              that tile, or the last row of every list hides under it. */}
          <main className="flex-1 pb-[calc(106px+env(safe-area-inset-bottom))]">{children}</main>
          <Dock />
        </div>
      </WalletProvider>
    </CdpGate>
  );
}
