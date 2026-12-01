import type { Metadata } from "next";
import { AccountButton } from "@/components/AccountButton";
import { Masthead } from "@/components/Masthead";
import { PortfolioView } from "@/components/PortfolioView";
import { TourButton } from "@/components/TourButton";

// Same as the account screen: this is somebody's book, not a page.
export const metadata: Metadata = { title: "Portfolio", robots: { index: false, follow: false } };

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
