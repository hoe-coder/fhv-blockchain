import type { Address } from "viem";
import { badgeHoldingsLink, eth, same, ZERO, type Bounty } from "../utils";
import { Who } from "./Who";

/** Same tiers as the KudosBadge contract: 1-2 wins Bronze, 3-4 Silver, 5+ Gold. */
export function tierOf(wins: number) {
  if (wins >= 5) return { name: "Gold", icon: "🥇" };
  if (wins >= 3) return { name: "Silver", icon: "🥈" };
  return { name: "Bronze", icon: "🥉" };
}

/** Ranks winners by kudos (= bounties won). Built from finalized bounties, which matches the on-chain kudos counter. */
export function Leaderboard({ bounties, me, badgeAddress }: { bounties: Bounty[]; me?: Address; badgeAddress?: Address }) {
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
          {rows.map(([addr, s], i) => {
            const tier = tierOf(s.wins);
            const nfts = badgeAddress && badgeHoldingsLink(badgeAddress, addr);
            return (
              <li key={addr} className={same(addr, me) ? "me" : ""}>
                <span className="rank">{i + 1}</span>
                <span className="lb-who">
                  <Who address={addr} me={me} size={24} />
                  <span className={`tier tier-${tier.name.toLowerCase()}`} title={`${tier.name} helper (1-2 wins Bronze, 3-4 Silver, 5+ Gold)`}>
                    {tier.icon} {tier.name}
                  </span>
                </span>
                <span className="lb-num">
                  {nfts ? (
                    <a href={nfts} target="_blank" rel="noreferrer" title="See this helper's Kudos badge NFTs on Etherscan">
                      {s.wins} kudos ↗
                    </a>
                  ) : (
                    <>{s.wins} kudos</>
                  )}
                  <span className="muted small">{eth(s.earned)}</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
