import type { Address } from "viem";
import { badgeHoldingsLink, eth, same } from "../utils";
import { avatarSvg, nickname } from "../identity";
import { levelOf, tierOf, type PlayerStats } from "../game";
import { Who } from "./Who";

interface Props {
  players: PlayerStats[]; // already sorted: most wins first, then most XP
  me?: Address;
  badgeAddress?: Address;
  onPick?: (address: string) => void; // show this player's card
}

/**
 * Top 3 stand on a podium, everybody else is listed below.
 * Ranked by kudos (= bounties won, same as the on-chain kudos counter), then by XP.
 */
export function Leaderboard({ players, me, badgeAddress, onPick }: Props) {
  const ranked = players.filter((p) => p.xp > 0);
  const podium = ranked.slice(0, 3);
  const rest = ranked.slice(3, 12);
  // Show 2nd, 1st, 3rd from left to right, like a real podium
  const order = [podium[1], podium[0], podium[2]];
  const place = [2, 1, 3];

  return (
    <section className="card leaderboard-card">
      <h2>🏆 Leaderboard</h2>
      {ranked.length === 0 ? (
        <p className="muted small">Nobody has played yet. Post, answer or vote to get on the board.</p>
      ) : (
        <>
          <div className="podium">
            {order.map((p, i) =>
              p ? (
                <button key={p.address} className={`podium-spot place-${place[i]} ${same(p.address, me) ? "me" : ""}`} onClick={() => onPick?.(p.address)} title={`${p.address}\nClick to see the player card`}>
                  <span className="podium-medal">{["🥈", "🥇", "🥉"][i]}</span>
                  <img className="avatar podium-avatar" src={avatarSvg(p.address)} alt="" />
                  <span className="podium-name">{same(p.address, me) ? "You" : nickname(p.address)}</span>
                  <span className="podium-stat">
                    {p.wins} 🏆 · Lv {levelOf(p.xp).level}
                  </span>
                  <span className="podium-block">{place[i]}</span>
                </button>
              ) : (
                <span key={i} className={`podium-spot empty place-${place[i]}`}>
                  <span className="podium-block">{place[i]}</span>
                </span>
              ),
            )}
          </div>
          {rest.length > 0 && (
            <ol className="leaderboard" start={4}>
              {rest.map((p, i) => {
                const tier = tierOf(p.wins);
                const nfts = badgeAddress && p.wins > 0 && badgeHoldingsLink(badgeAddress, p.address);
                return (
                  <li
                    key={p.address}
                    className={same(p.address, me) ? "me" : ""}
                    onClick={(e) => !(e.target as HTMLElement).closest("a") && onPick?.(p.address)}
                  >
                    <span className="rank">{i + 4}</span>
                    <span className="lb-who">
                      <Who address={p.address} me={me} size={24} />
                      <span className="lb-tags">
                        <span className="lvl-chip">Lv {levelOf(p.xp).level}</span>
                        {p.wins > 0 && (
                          <span className={`tier tier-${tier.name.toLowerCase()}`}>
                            {tier.icon} {tier.name}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="lb-num">
                      {nfts ? (
                        <a href={nfts} target="_blank" rel="noreferrer" title="See this player's Kudos badge NFTs on Etherscan">
                          {p.wins} kudos ↗
                        </a>
                      ) : (
                        <>{p.wins} kudos</>
                      )}
                      <span className="muted small">{p.earned > 0n ? eth(p.earned) : `${p.xp} XP`}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
          <p className="muted small lb-hint">Tap a player to see their card. Kudos tiers: 1 win Bronze, 3 Silver, 5 Gold.</p>
        </>
      )}
    </section>
  );
}
