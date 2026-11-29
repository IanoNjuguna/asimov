import { ExploreView } from "@/components/ExploreView";
import { Masthead } from "@/components/Masthead";
import { TourButton } from "@/components/TourButton";

export const metadata = { title: "Explore" };

/**
 * The other catalogue.
 *
 * The masthead carried a New market button while the dock had four slots, because that was the
 * only way into the form. Create has its own slot again, so this screen keeps one door open
 * instead of two.
 */
export default function Explore() {
  return (
    <div>
      <Masthead title="Explore" actions={<TourButton />} />
      <ExploreView />
    </div>
  );
}
