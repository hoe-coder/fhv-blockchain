import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import type { PublicClient } from "viem";
import { bountyBoardAbi } from "./abi";
import { CONTRACT_ADDRESS, START_BLOCK } from "./config";
import { ZERO } from "./utils";

export interface ChainEvent {
  key: string;
  order: number; // block number + log index, used to sort newest first
  blockNumber: bigint;
  eventName: string;
  args: Record<string, unknown>;
  hash: `0x${string}`;
}

/** Without a known deploy block we look back this many blocks (~12 s each, so ~2 weeks). */
const DEFAULT_LOOKBACK = 100_000n;
/** First try ranges this big. If the RPC says "too many blocks", the range is split in half. */
const CHUNK = 10_000n;

/**
 * Why the old feed stayed empty on Sepolia: free RPCs refuse eth_getLogs over a large block range
 * (often max 1,000-10,000 blocks). We now ask in small chunks and split a chunk in half whenever
 * the RPC refuses it, so it works with any provider.
 */
async function getLogsSafely(client: PublicClient, fromBlock: bigint, toBlock: bigint): Promise<ChainEvent[]> {
  try {
    const logs = await client.getContractEvents({ address: CONTRACT_ADDRESS, abi: bountyBoardAbi, fromBlock, toBlock });
    return logs.map((log) => ({
      key: `${log.transactionHash}-${log.logIndex}`,
      order: Number(log.blockNumber) * 10_000 + Number(log.logIndex),
      blockNumber: log.blockNumber,
      eventName: log.eventName,
      args: log.args as Record<string, unknown>,
      hash: log.transactionHash,
    }));
  } catch (e) {
    if (toBlock - fromBlock < 50n) throw e; // already tiny: a real error, give up for now
    const mid = (fromBlock + toBlock) / 2n;
    const older = await getLogsSafely(client, fromBlock, mid);
    const newer = await getLogsSafely(client, mid + 1n, toBlock);
    return [...older, ...newer];
  }
}

/**
 * Loads all contract events (history first, newest chunks first), then keeps polling for new ones.
 * Every new event refreshes all contract reads, so everybody sees changes live.
 */
export function useChainEvents() {
  const publicClient = usePublicClient();
  const queryClient = useQueryClient();
  const [events, setEvents] = useState<ChainEvent[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    if (!publicClient || CONTRACT_ADDRESS === ZERO) return;
    let stopped = false;
    let nextFrom: bigint | undefined; // first block the live poller has not looked at yet

    const add = (items: ChainEvent[]) => {
      if (stopped || items.length === 0) return;
      setEvents((prev) => {
        const byKey = new Map([...prev, ...items].map((e) => [e.key, e])); // no duplicates
        return [...byKey.values()].sort((a, b) => b.order - a.order); // newest first
      });
    };

    async function loadHistory(latest: bigint) {
      const start = START_BLOCK > 0n ? START_BLOCK : latest > DEFAULT_LOOKBACK ? latest - DEFAULT_LOOKBACK : 0n;
      for (let to = latest; to >= start && !stopped; to -= CHUNK) {
        const from = to - CHUNK + 1n > start ? to - CHUNK + 1n : start;
        add(await getLogsSafely(publicClient!, from, to));
        if (from === start) break;
      }
    }

    async function poll() {
      try {
        const latest = await publicClient!.getBlockNumber();
        if (nextFrom === undefined) {
          nextFrom = latest + 1n;
          await loadHistory(latest);
          if (!stopped) setStatus("ready");
          return;
        }
        if (latest < nextFrom) return;
        const fresh = await getLogsSafely(publicClient!, nextFrom, latest);
        nextFrom = latest + 1n;
        if (fresh.length > 0) {
          add(fresh);
          queryClient.invalidateQueries(); // something happened on-chain: refresh all reads
        }
      } catch (e) {
        console.warn("Could not load events", e);
        if (!stopped && nextFrom !== undefined) setStatus((s) => (s === "loading" ? "error" : s));
      }
    }

    let running = false;
    const tick = async () => {
      if (running) return; // don't start a new poll while the history is still loading
      running = true;
      await poll();
      running = false;
    };
    tick();
    const t = setInterval(tick, 4000);
    return () => {
      stopped = true;
      clearInterval(t);
    };
  }, [publicClient, queryClient]);

  return { events, status };
}

/** Quick lookups from bounty / submission to the transaction that created it (for Etherscan links). */
export interface TxIndex {
  posted: Map<number, `0x${string}`>;
  submitted: Map<string, `0x${string}`>; // key "bountyId-submissionId"
  closed: Map<number, `0x${string}`>; // finalize, refund or cancel
  badge: Map<number, bigint>; // bountyId -> Kudos badge token id
}

export function indexEvents(events: ChainEvent[]): TxIndex {
  const idx: TxIndex = { posted: new Map(), submitted: new Map(), closed: new Map(), badge: new Map() };
  for (const e of events) {
    const id = Number(e.args.bountyId);
    if (e.eventName === "BountyPosted") idx.posted.set(id, e.hash);
    if (e.eventName === "SubmissionAdded") idx.submitted.set(`${id}-${Number(e.args.submissionId)}`, e.hash);
    if (e.eventName === "BountyFinalized" || e.eventName === "BountyRefunded") idx.closed.set(id, e.hash);
    if (e.eventName === "KudosAwarded") idx.badge.set(id, e.args.tokenId as bigint);
  }
  return idx;
}
