import { formatEther, type Address } from "viem";
import { EXPLORER } from "./config";

/** open: answers allowed · voting · noAnswers: deadline passed without answers (refund) · finalize: voting over · closed */
export type Phase = "open" | "voting" | "noAnswers" | "finalize" | "closed";

export const PHASE_LABEL: Record<Phase, string> = {
  open: "Open",
  voting: "Voting",
  noAnswers: "No answers",
  finalize: "Awaiting finalize",
  closed: "Closed",
};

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
  attachment: string; // "" if none (always "" on the v1 contract)
  votes: bigint;
}

export const ZERO = "0x0000000000000000000000000000000000000000";

/** Mirrors the time checks in the contract so the UI shows the right buttons. */
export function phaseOf(b: Bounty, nowSec: number, submissionCount: number): Phase {
  if (b.finalized) return "closed";
  if (nowSec < Number(b.submissionDeadline)) return "open";
  if (submissionCount === 0) return "noAnswers";
  if (nowSec < Number(b.votingDeadline)) return "voting";
  return "finalize";
}

export const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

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

// ---- Etherscan links ----
export const addressLink = (a: string) => (EXPLORER ? `${EXPLORER}/address/${a}` : undefined);
export const txLink = (h?: string) => (EXPLORER && h ? `${EXPLORER}/tx/${h}` : undefined);
export const nftLink = (badge: string, tokenId: bigint | number) => (EXPLORER ? `${EXPLORER}/nft/${badge}/${tokenId}` : undefined);
export const badgeHoldingsLink = (badge: string, holder: string) => (EXPLORER ? `${EXPLORER}/token/${badge}?a=${holder}` : undefined);

// ---- IPFS ----
const CID = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{20,})(\/\S*)?$/;

/**
 * Turns what a student pastes into the "ipfs://..." form the contract stores.
 * Accepts: ipfs://CID, a bare CID, or a gateway link like https://ipfs.io/ipfs/CID or https://CID.ipfs.w3s.link
 * Returns "" for empty input and null if it doesn't look like IPFS.
 */
export function toIpfsLink(input: string): string | null {
  const s = input.trim();
  if (!s) return "";
  if (s.startsWith("ipfs://") && s.length > 7) return s;
  if (CID.test(s)) return `ipfs://${s}`;
  const path = s.match(/^https?:\/\/[^/]+\/ipfs\/(.+)$/);
  if (path && CID.test(path[1])) return `ipfs://${path[1]}`;
  const sub = s.match(/^https?:\/\/([a-z0-9]+)\.ipfs\.[^/]+(\/.*)?$/);
  if (sub && CID.test(sub[1])) return `ipfs://${sub[1]}${sub[2] && sub[2] !== "/" ? sub[2] : ""}`;
  return null;
}

/** Browser-openable link for an ipfs:// link (through a public gateway). */
export const ipfsGateway = (ipfs: string) => `https://ipfs.io/ipfs/${ipfs.replace(/^ipfs:\/\//, "")}`;

/** Turns a long wallet / contract error into the short revert reason, e.g. "Already voted". */
export function niceError(e: unknown): string {
  const err = e as { shortMessage?: string; message?: string };
  const msg = err.shortMessage || err.message || String(e);
  const reason = msg.match(/reverted with the following reason:\s*\n?(.+)/);
  if (reason) return reason[1].trim();
  if (/User rejected|denied/i.test(msg)) return "You rejected the transaction in MetaMask.";
  return msg.split("\n")[0];
}
