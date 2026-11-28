/**
 * The line above the masthead: what the board is doing, not what the device is doing.
 *
 * It began as the reference's status bar, clock on one side and battery on the other. Both were
 * real, and both were the device's, which is why they are gone: a phone already draws that line one
 * centimetre above this one, and a second clock above the first reads as a picture of a phone
 * rather than an app.
 *
 * What replaces them is state this screen actually owns and shows nowhere else: whether the feed
 * answered, and how much of it is about to resolve. No clock, no battery, nothing the operating
 * system is already saying.
 *
 * Server-rendered. These are facts about the page, not about the client, so there is no reason for
 * either value to arrive after the first paint.
 */
export function StatusStrip({ live, closingSoon }: { live: boolean; closingSoon: number }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-4 pb-1.5">
      <span className={live ? "label text-signal" : "label text-muted"}>
        {live ? "Feed live" : "Feed down"}
      </span>

      {live ? (
        <span className="label text-muted">
          <span className="tnum font-mono">{closingSoon}</span> closing in 24h
        </span>
      ) : null}
    </div>
  );
}
