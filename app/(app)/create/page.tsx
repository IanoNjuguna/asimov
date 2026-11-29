import { connection } from "next/server";
import { ConnectButton } from "@/components/ConnectButton";
import { CreateMarket } from "@/components/CreateMarket";
import { Masthead } from "@/components/Masthead";
import { TourButton } from "@/components/TourButton";
import { isConfigured } from "@/lib/panta";

const STEPS: Array<[string, string, string]> = [
  ["01", "Quote", "Panta validates the question, reserves a session and returns the fee in USDC."],
  ["02", "Build", "It returns an unsigned versioned transaction plus a blockhash. Sessions last five minutes, the blockhash about sixty seconds."],
  ["03", "Sign", "Your wallet signs and our RPC broadcasts. Panta never sends the transaction."],
  ["04", "Register", "Panta verifies the on-chain create and writes the catalogue and oracle metadata."],
];

// Live: whether this build can create anything depends on a key that exists at request time, not at
// build time. Left static, the answer is frozen into the output and a Worker whose secret arrives
// later would keep saying creation is off.
export const instant = false;

export default async function Create() {
  await connection();

  const configured = isConfigured();

  return (
    <div>
      <Masthead
        title="New market"
        actions={
          <>
            {/* The form asks for the picker when nobody is connected, and a picker needs a
                listener on this screen: without this control that tap did nothing at all. */}
            <ConnectButton />
            <TourButton />
          </>
        }
      />

      <div className="px-4 pb-8">
        <p className="mt-4 text-[13.5px] leading-relaxed text-muted">
          Creation does not run through Jupiter. It runs through Panta, which quotes a fee in
          USDC, builds an unsigned transaction and registers the market once your wallet has
          broadcast it.
        </p>

        <CreateMarket configured={configured} />

        {configured ? null : (
          <p className="mt-3 text-[12px] leading-relaxed text-muted">
            Creation is off in this build: the server has no Panta key.
          </p>
        )}

        <section className="mt-6">
          <div className="plate flex items-center justify-between px-2 py-1.5">
            <span className="label">What happens</span>
            <span className="label">4 calls</span>
          </div>
          <dl className="divide-y divide-line/70">
            {STEPS.map(([n, k, v]) => (
              <div key={n} className="flex gap-3 px-2 py-2.5">
                <dt className="tnum w-6 shrink-0 font-mono text-[10px] leading-[1.6] text-dim">{n}</dt>
                <div>
                  <dt className="label-lg text-ink">{k}</dt>
                  <dd className="mt-1 text-[12.5px] leading-relaxed text-muted">{v}</dd>
                </div>
              </div>
            ))}
          </dl>
        </section>

        <p className="label mt-5 leading-[1.7] text-dim">
          Fee 50 usdc ✳ 10 liquidity ✳ 40 platform
          <br />
          Read from on-chain config at quote time
        </p>

        <p className="mt-4 text-[12px] leading-relaxed text-dim">
          Markets created here live in Panta&apos;s catalogue, not Jupiter&apos;s. Trading on
          Jupiter markets stays blocked by the venue for United States and South Korea IP
          addresses.
        </p>
      </div>
    </div>
  );
}
