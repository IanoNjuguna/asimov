import { AccountButton } from "@/components/AccountButton";
import { Masthead } from "@/components/Masthead";
import { PortfolioView } from "@/components/PortfolioView";
import { TourButton } from "@/components/TourButton";

export default function Portfolio() {
  return (
    <div>
      <Masthead
        title="Portfolio"
        actions={
          <>
            <AccountButton />
            <TourButton />
          </>
        }
      />
      <div className="px-4 pt-4">
        <PortfolioView />
      </div>
    </div>
  );
}
