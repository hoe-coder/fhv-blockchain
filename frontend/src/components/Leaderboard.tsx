import type { Address } from "viem";
import { eth, short, ZERO, type Bounty } from "../utils";

/** Ranks winners by kudos (= bounties won). Built from finalized bounties, which matches the on-chain kudos counter. */
export function Leaderboard({ bounties, me }: { bounties: Bounty[]; me?: Address }) {
  const stats = new Map<string, { wins: number; earned: bigint }>();
  for (const b of bounties) {
    if (!b.finalized || b.winner === ZERO) continue;
    const s = stats.get(b.winner) ?? { wins: 0, earned: 0n };
    s.wins += 1;
    s.earned += b.reward;
    stats.set(b.winner, s);
  }
  const rows = [...stats.entries()].sort((a, b) => b[1].wins - a[1].wins || Number(b[1].earned - a[1].earned));

  return (
    <section className="card">
      <h2>🏆 Leaderboard</h2>
      {rows.length === 0 ? (
        <p className="muted small">No winners yet. Finalize a bounty to get on the board.</p>
      ) : (
        <ol className="leaderboard">
          {rows.map(([addr, s], i) => (
            <li key={addr} className={me && addr.toLowerCase() === me.toLowerCase() ? "me" : ""}>
              <span className="rank">{["🥇", "🥈", "🥉"][i] ?? i + 1}</span>
              <span className="lb-addr">{short(addr)}</span>
              <span>{s.wins} kudos</span>
              <span className="muted small">{eth(s.earned)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
