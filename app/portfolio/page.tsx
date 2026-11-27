export default function Portfolio() {
  return (
    <div className="px-4 pt-[calc(env(safe-area-inset-top)+14px)]">
      <p className="label text-dim">Holdings</p>
      <h1 className="mt-1.5 text-[22px] font-extrabold leading-none tracking-[-0.02em]">
        Portfolio
      </h1>
      <div className="ticks mt-4 h-px w-full opacity-70" />

      <div className="mt-5 border border-line p-4">
        <div className="plate flex items-center justify-between px-2 py-1.5">
          <span className="label">No positions</span>
          <span className="label">0 open ✳</span>
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-muted">
          Connect a wallet holding USDC and your positions, cost basis and P&amp;L appear here.
          Positions pay $1 per contract when the market settles.
        </p>
      </div>
    </div>
  );
}
