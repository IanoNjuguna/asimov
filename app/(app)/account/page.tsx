import { AccountView } from "@/components/AccountView";

// A wallet screen with nothing in it is not a page: crawlable so the noindex is read, then
// dropped from the index rather than left there as an empty state.
export const metadata = { title: "Account", robots: { index: false, follow: false } };

export default function Account() {
  return <AccountView />;
}
