import Link from "next/link";
import { ExploreView } from "@/components/ExploreView";
import { Masthead } from "@/components/Masthead";
import { TourButton } from "@/components/TourButton";

export const metadata = { title: "Explore" };

export default function Explore() {
  return (
    <div>
      <Masthead
        title="Explore"
        actions={
          <>
            <TourButton />
            <Link href="/create" className="btn btn-sm btn-primary">
              New market
            </Link>
          </>
        }
      />
      <ExploreView />
    </div>
  );
}
