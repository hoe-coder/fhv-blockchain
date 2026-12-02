import type { Bounty } from "./utils";
import type { ChainEvent } from "./useChainEvents";
import { ZERO } from "./utils";

// ---------------------------------------------------------------------------
// The "game" layer. Everything here is worked out in the browser from the
// contract's events and bounties. Nothing new is stored on the blockchain:
// XP, levels and quests are just a fun way to show what really happened on-chain.
// ---------------------------------------------------------------------------

/** How many XP each on-chain action is worth. */
export const XP = { post: 10, answer: 20, vote: 5, win: 100 } as const;

export interface PlayerStats {
  address: string;
  xp: number;
  posted: number;
  answers: number;
  votes: number;
  wins: number;
  earned: bigint;
}

const empty = (address: string): PlayerStats => ({ address, xp: 0, posted: 0, answers: 0, votes: 0, wins: 0, earned: 0n });

/** XP and counters for every wallet that did anything. Key = lower-case address. */
export function playerStats(events: ChainEvent[], bounties: Bounty[]): Map<string, PlayerStats> {
  const map = new Map<string, PlayerStats>();
  const get = (a: unknown) => {
    const addr = String(a);
    const k = addr.toLowerCase();
    if (!map.has(k)) map.set(k, empty(addr));
    return map.get(k)!;
  };
  for (const e of events) {
    if (e.eventName === "BountyPosted") get(e.args.poster).posted++;
    if (e.eventName === "SubmissionAdded") get(e.args.submitter).answers++;
    if (e.eventName === "VoteCast") get(e.args.voter).votes++;
    if (e.eventName === "StudentRegistered") get(e.args.student); // shows up with 0 XP
  }
  // Wins come from the bounties themselves, so they are right even if old events are still loading.
  for (const b of bounties) {
    if (!b.finalized || b.winner === ZERO) continue;
    const s = get(b.winner);
    s.wins++;
    s.earned += b.reward;
  }
  for (const s of map.values()) s.xp = s.posted * XP.post + s.answers * XP.answer + s.votes * XP.vote + s.wins * XP.win;
  return map;
}

/** XP needed to reach a level: 1 → 0, 2 → 50, 3 → 150, 4 → 300, 5 → 500 … */
export const xpForLevel = (level: number) => 25 * (level - 1) * level;

const TITLES = ["Rookie", "Apprentice", "Scholar", "Problem Solver", "Expert", "Mastermind", "Legend"];

export function levelOf(xp: number) {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  const from = xpForLevel(level);
  const to = xpForLevel(level + 1);
  return {
    level,
    title: TITLES[Math.min(level - 1, TITLES.length - 1)],
    into: xp - from, // XP earned inside this level
    need: to - from, // XP this level is wide
    progress: (xp - from) / (to - from), // 0..1
    toNext: to - xp,
  };
}

/** Same tiers as the KudosBadge contract: 1-2 wins Bronze, 3-4 Silver, 5+ Gold. */
export function tierOf(wins: number) {
  if (wins >= 5) return { name: "Gold", icon: "🥇", next: undefined as number | undefined };
  if (wins >= 3) return { name: "Silver", icon: "🥈", next: 5 };
  if (wins >= 1) return { name: "Bronze", icon: "🥉", next: 3 };
  return { name: "No badge", icon: "▫️", next: 1 };
}

// ---------------------------------------------------------------------------
// Quests
// ---------------------------------------------------------------------------

export interface Quest {
  id: string;
  icon: string;
  title: string;
  goal: number;
  done: number;
  xp: number; // the XP the actions themselves earn (quests add no extra on-chain reward)
  daily: boolean;
}

/**
 * Daily quests count what you did today (your computer's date), using the time of the block
 * each event is in. Achievements count everything since the contract was deployed.
 */
export function questsFor(me: string, events: ChainEvent[], stats: PlayerStats | undefined, blockTime: (block: bigint) => number | undefined): Quest[] {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const today = startOfDay.getTime() / 1000;
  const mine = (e: ChainEvent, field: string) => String(e.args[field]).toLowerCase() === me.toLowerCase();
  const isToday = (e: ChainEvent) => (blockTime(e.blockNumber) ?? 0) >= today;
  const count = (name: string, field: string) => events.filter((e) => e.eventName === name && mine(e, field) && isToday(e)).length;

  const s = stats ?? empty(me);
  return [
    { id: "d-answer", icon: "📝", title: "Answer 2 bounties today", goal: 2, done: count("SubmissionAdded", "submitter"), xp: 2 * XP.answer, daily: true },
    { id: "d-vote", icon: "🗳️", title: "Vote 3 times today", goal: 3, done: count("VoteCast", "voter"), xp: 3 * XP.vote, daily: true },
    { id: "d-post", icon: "📌", title: "Post a bounty today", goal: 1, done: count("BountyPosted", "poster"), xp: XP.post, daily: true },
    { id: "a-first", icon: "🚀", title: "First answer", goal: 1, done: s.answers, xp: XP.answer, daily: false },
    { id: "a-win", icon: "🏆", title: "Win your first bounty", goal: 1, done: s.wins, xp: XP.win, daily: false },
    { id: "a-voter", icon: "⚖️", title: "Fair judge: vote 10 times", goal: 10, done: s.votes, xp: 10 * XP.vote, daily: false },
    { id: "a-silver", icon: "🥈", title: "Reach Silver (3 wins)", goal: 3, done: s.wins, xp: 3 * XP.win, daily: false },
    { id: "a-gold", icon: "🥇", title: "Reach Gold (5 wins)", goal: 5, done: s.wins, xp: 5 * XP.win, daily: false },
  ];
}
