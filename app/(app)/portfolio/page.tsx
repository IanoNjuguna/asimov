import { AccountButton } from "@/components/AccountButton";
import { PortfolioView } from "@/components/PortfolioView";

export default function Portfolio() {
  return (
    <div className="px-4 pt-[calc(env(safe-area-inset-top)+14px)]">
      <div className="flex items-center justify-between">
        <h1 className="text-[19px] font-semibold tracking-tight">Portfolio</h1>
        <AccountButton />
      </div>
      <PortfolioView />
    </div>
  );
}
