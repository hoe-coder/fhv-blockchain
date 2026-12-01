import { txLink } from "../utils";

export interface Activity {
  key: string;
  order: number; // block number + log index, used to sort newest first
  text: string;
  hash?: string;
}

/** Live list of recent contract events (newest first). */
export function ActivityFeed({ items }: { items: Activity[] }) {
  return (
    <section className="card">
      <h2>
        <span className="live-dot" /> Live activity
      </h2>
      {items.length === 0 ? (
        <p className="muted small">No recent events yet. Everything the class does shows up here in real time.</p>
      ) : (
        <ul className="feed">
          {items.map((a) => {
            const link = a.hash && txLink(a.hash);
            return (
              <li key={a.key}>
                {link ? (
                  <a href={link} target="_blank" rel="noreferrer">
                    {a.text}
                  </a>
                ) : (
                  a.text
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
