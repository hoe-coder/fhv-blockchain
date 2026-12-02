import { useEffect, useRef } from "react";
import type { Address } from "viem";
import type { ChainEvent } from "./useChainEvents";
import { nickname } from "./identity";
import { eth, same } from "./utils";
import { XP } from "./game";
import { banner, coins, confetti, play, popText } from "./fx";

/**
 * Watches the live event feed and celebrates NEW events for everybody watching the page:
 * a win → confetti + fanfare, ETH locked or claimed → coins, your own actions → "+XP".
 * Events loaded from history (before the page was opened) are not celebrated.
 */
export function useCelebrations(events: ChainEvent[], status: "loading" | "ready" | "error", me?: Address) {
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (status === "loading") return;
    if (seen.current === null) {
      seen.current = new Set(events.map((e) => e.key)); // everything so far is "old"
      return;
    }
    const fresh = events.filter((e) => !seen.current!.has(e.key)).reverse(); // oldest first
    fresh.forEach((e) => seen.current!.add(e.key));

    for (const e of fresh) {
      const a = e.args;
      const isMe = (x: unknown) => same(String(x), me);
      switch (e.eventName) {
        case "BountyFinalized":
          confetti();
          play("win");
          banner(isMe(a.winner) ? "🏆 You won!" : `🏆 ${nickname(String(a.winner))} wins!`, `Bounty #${a.bountyId} · ${eth(a.reward as bigint)}${isMe(a.winner) ? ` · +${XP.win} XP` : ""}`);
          break;
        case "BountyPosted":
          coins(document.querySelector(".stat-escrow"));
          play("coin");
          if (isMe(a.poster)) popText(`+${XP.post} XP`, document.querySelector(".player-card .xp-bar"));
          break;
        case "Claimed":
          coins(document.querySelector(".claim") ?? document.querySelector(".stat-paid"), 16);
          play("coin");
          break;
        case "SubmissionAdded":
          play("pop");
          if (isMe(a.submitter)) popText(`+${XP.answer} XP`, document.querySelector(".player-card .xp-bar"));
          break;
        case "VoteCast":
          // The "+1" next to the answer that got the vote, for everybody
          popText("+1 👍", document.querySelector(`[data-sub="${a.bountyId}-${a.submissionId}"] .votes`), "vote");
          if (isMe(a.voter)) popText(`+${XP.vote} XP`, document.querySelector(".player-card .xp-bar"));
          break;
        case "StudentRegistered":
          play("join");
          popText(`🎓 ${nickname(String(a.student))} joined!`, document.querySelector(".class-card h2"), "info");
          break;
      }
    }
  }, [events, status, me]);
}
