import type { Address } from "viem";
import { eth, ZERO, type Bounty } from "../utils";
import { Who } from "./Who";

/** Dashboard numbers at the top of the page, all computed from on-chain data. */
export function StatCards({ bounties, me }: { bounties: Bounty[]; me?: Address }) {
  const won = bounties.filter((b) => b.finalized && b.winner !== ZERO);
  const paid = won.reduce((s, b) => s + b.reward, 0n);
  const open = bounties.filter((b) => !b.finalized);
  const locked = open.reduce((s, b) => s + b.reward, 0n);

  const wins = new Map<string, number>();
  for (const b of won) wins.set(b.winner, (wins.get(b.winner) ?? 0) + 1);
  const top = [...wins.entries()].sort((a, b) => b[1] - a[1])[0];

  return (
    <section className="stats">
      <div className="stat stat-paid">
        <span className="stat-label">💸 Total paid to helpers</span>
        <b>{eth(paid)}</b>
        <span className="muted small">{won.length} {won.length === 1 ? "bounty" : "bounties"} won</span>
      </div>
      <div className="stat stat-open">
        <span className="stat-label">📌 Open bounties</span>
        <b>{open.length}</b>
        <span className="muted small">of {bounties.length} posted</span>
      </div>
      <div className="stat stat-escrow">
        <span className="stat-label">🔒 Locked in escrow</span>
        <b>{eth(locked)}</b>
        <span className="muted small">held by the contract</span>
      </div>
      <div className="stat stat-top">
        <span className="stat-label">🏆 Top helper</span>
        {top ? (
          <>
            <b className="stat-who">
              <Who address={top[0]} me={me} size={24} />
            </b>
            <span className="muted small">{top[1]} kudos</span>
          </>
        ) : (
          <>
            <b>–</b>
            <span className="muted small">no winner yet</span>
          </>
        )}
      </div>
    </section>
  );
}
