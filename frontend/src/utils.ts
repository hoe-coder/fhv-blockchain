import { formatEther, type Address } from "viem";
import { EXPLORER } from "./config";

export type Phase = "Submissions open" | "Voting" | "Ready to finalize" | "Closed";

export interface Bounty {
  id: number;
  poster: Address;
  title: string;
  description: string;
  reward: bigint;
  submissionDeadline: bigint;
  votingDeadline: bigint;
  finalized: boolean;
  winner: Address;
}

export interface Submission {
  submitter: Address;
  content: string;
  votes: bigint;
}

export const ZERO = "0x0000000000000000000000000000000000000000";

/** Mirrors the time checks in the contract so the UI shows the right buttons. */
export function phaseOf(b: Bounty, nowSec: number): Phase {
  if (b.finalized) return "Closed";
  if (nowSec < Number(b.submissionDeadline)) return "Submissions open";
  if (nowSec < Number(b.votingDeadline)) return "Voting";
  return "Ready to finalize";
}

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export const eth = (wei: bigint) => `${Number(formatEther(wei)).toLocaleString(undefined, { maximumFractionDigits: 5 })} ETH`;

export function countdown(targetSec: bigint, nowSec: number): string {
  let s = Math.max(0, Number(targetSec) - nowSec);
  const d = Math.floor(s / 86400);
  s %= 86400;
  const h = Math.floor(s / 3600);
  s %= 3600;
  const m = Math.floor(s / 60);
  s %= 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s.toString().padStart(2, "0")}s`;
}

export const addressLink = (a: string) => (EXPLORER ? `${EXPLORER}/address/${a}` : undefined);
export const txLink = (h: string) => (EXPLORER ? `${EXPLORER}/tx/${h}` : undefined);

/** Turns a long wallet / contract error into the short revert reason, e.g. "Already voted". */
export function niceError(e: unknown): string {
  const err = e as { shortMessage?: string; message?: string };
  const msg = err.shortMessage || err.message || String(e);
  const reason = msg.match(/reverted with the following reason:\s*\n?(.+)/);
  if (reason) return reason[1].trim();
  if (/User rejected|denied/i.test(msg)) return "You rejected the transaction in MetaMask.";
  return msg.split("\n")[0];
}
