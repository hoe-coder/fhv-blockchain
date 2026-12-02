import type { ChainEvent } from "../useChainEvents";
import { eth, txLink } from "../utils";
import { nickname } from "../identity";

/** Human-readable text for each contract event. */
function describe(e: ChainEvent): string {
  const a = e.args;
  const who = (x: unknown) => nickname(String(x));
  switch (e.eventName) {
    case "BountyPosted":
      return `📌 ${who(a.poster)} posted #${a.bountyId} "${a.title}" for ${eth(a.reward as bigint)}`;
    case "SubmissionAdded":
      return `📝 ${who(a.submitter)} answered #${a.bountyId}`;
    case "VoteCast":
      return `👍 ${who(a.voter)} voted on #${a.bountyId}`;
    case "BountyFinalized":
      return `🏆 ${who(a.winner)} won #${a.bountyId} (${eth(a.reward as bigint)})`;
    case "KudosAwarded":
      return `🎖 ${who(a.winner)} got Kudos badge #${a.tokenId}`;
    case "BountyRefunded":
      return `↩ #${a.bountyId} refunded to ${who(a.poster)}`;
    case "Claimed":
      return `💰 ${who(a.account)} claimed ${eth(a.amount as bigint)}`;
    case "StudentRegistered":
      return `🎓 ${who(a.student)} joined the class`;
    case "StudentRemoved":
      return `🚪 ${who(a.student)} was removed`;
    default:
      return e.eventName;
  }
}

/** Live list of contract events (newest first). Each line links to its transaction on Etherscan. */
export function ActivityFeed({ events, status }: { events: ChainEvent[]; status: "loading" | "ready" | "error" }) {
  const items = events.slice(0, 60);
  return (
    <section className="card">
      <h2>
        <span className="live-dot" /> Live activity
      </h2>
      {items.length === 0 ? (
        <p className="muted small">
          {status === "loading" && "Loading the contract's history…"}
          {status === "ready" && "No events yet. Everything the class does shows up here in real time."}
          {status === "error" && "Couldn't load older events from the network. New ones still appear here; all events are on Etherscan under Events."}
        </p>
      ) : (
        <ul className="feed">
          {items.map((e) => {
            const link = txLink(e.hash);
            return (
              <li key={e.key}>
                {link ? (
                  <a href={link} target="_blank" rel="noreferrer" title="Open the transaction on Etherscan">
                    {describe(e)} <span className="muted">↗</span>
                  </a>
                ) : (
                  describe(e)
                )}
              </li>
            );
          })}
        </ul>
      )}
      {status === "loading" && items.length > 0 && <p className="muted small">Loading older events…</p>}
    </section>
  );
}
