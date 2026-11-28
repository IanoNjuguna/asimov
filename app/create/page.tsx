const STEPS: Array<[string, string, string]> = [
  ["01", "Quote", "Panta validates the question, reserves a session and returns the fee in USDC."],
  ["02", "Build", "It returns an unsigned versioned transaction plus a blockhash. Sessions last five minutes."],
  ["03", "Sign", "Your wallet signs and your RPC broadcasts. Panta never sends the transaction."],
  ["04", "Register", "Panta verifies the on-chain create and writes the catalogue and oracle metadata."],
];

const FIELDS = [
  { label: "Question", hint: "What resolves this market" },
  { label: "Source", hint: "One URL or publication" },
  { label: "Closes", hint: "Date and time" },
];

export default function Create() {
  return (
    <div className="px-4 pt-[calc(env(safe-area-inset-top)+14px)] pb-10">
      <p className="label text-dim">Create</p>
      <h1 className="mt-1.5 text-[22px] font-extrabold leading-none tracking-[-0.02em]">New market</h1>
      <div className="ticks mt-4 h-px w-full opacity-70" />

      <p className="mt-5 text-[13.5px] leading-relaxed text-muted">
        Creation does not run through Jupiter. It runs through Panta, which quotes a fee in USDC,
        builds an unsigned transaction and registers the market once your wallet has broadcast it.
        Until a Panta key is in this deployment the controls below stay inert, on purpose.
      </p>

      <section className="mt-5 border border-line">
        <div className="plate flex items-center justify-between px-2 py-1.5">
          <span className="label">Not wired</span>
          <span className="label">panta ✳ usdc</span>
        </div>

        <div className="divide-y divide-line">
          {FIELDS.map((f) => (
            <label key={f.label} className="flex items-baseline gap-3 px-3 py-3">
              <span className="label w-[64px] shrink-0 text-dim">{f.label}</span>
              <input
                disabled
                placeholder={f.hint}
                className="min-w-0 flex-1 bg-transparent text-[13px] text-dim placeholder:text-dim"
              />
            </label>
          ))}
        </div>

        <div className="p-3">
          <button
            type="button"
            disabled
            className="label-lg w-full border border-line py-3.5 text-dim"
          >
            Connect wallet to create
          </button>
        </div>
      </section>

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
        Trading stays blocked by the venue for United States and South Korea IP addresses.
      </p>
    </div>
  );
}
