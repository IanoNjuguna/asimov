/**
 * The three facts a first-time buyer should read before the first tap that spends money, kept in
 * one place because both the gate and the About screen quote them.
 *
 * Stored in localStorage rather than on the account: somebody can act in this app without ever
 * having an account row, and a browser that has accepted terms is exactly the person the next
 * trade is asking about.
 */
export const TERMS_KEY = "asimov.terms.v1";

export function hasAcceptedTerms(): boolean {
  try {
    return window.localStorage.getItem(TERMS_KEY) === "1";
  } catch {
    // A private window with storage disabled: the gate shows again, which is the safe failure.
    return false;
  }
}

export function acceptTerms() {
  try {
    window.localStorage.setItem(TERMS_KEY, "1");
  } catch {
    // Nothing to store into. The sheet closes and the trade proceeds; the gate will return.
  }
}
