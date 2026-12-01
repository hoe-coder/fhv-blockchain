import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAccount, usePublicClient, useReadContract, useReadContracts } from "wagmi";
import { bountyBoardAbi } from "./abi";
import { CHAIN, CONTRACT_ADDRESS } from "./config";
import { useTx } from "./useTx";
import { eth, short, ZERO, type Bounty, type Submission } from "./utils";
import { Header } from "./components/Header";
import { PostBountyForm } from "./components/PostBountyForm";
import { BountyCard } from "./components/BountyCard";
import { Leaderboard } from "./components/Leaderboard";
import { AdminPanel } from "./components/AdminPanel";
import { ActivityFeed, type Activity } from "./components/ActivityFeed";
import { TxNotice } from "./components/TxNotice";

const contract = { address: CONTRACT_ADDRESS, abi: bountyBoardAbi } as const;

export default function App() {
  const { address: me, isConnected, chainId } = useAccount();
  const canWrite = isConnected && chainId === CHAIN.id;
  const queryClient = useQueryClient();

  // A clock that ticks every second so countdowns and phases update live.
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  // ---- Reads -------------------------------------------------------------
  const { data: owner } = useReadContract({ ...contract, functionName: "owner" });
  const { data: count, error: countError } = useReadContract({ ...contract, functionName: "bountyCount" });
  const { data: isStudent = false } = useReadContract({ ...contract, functionName: "isStudent", args: [me ?? ZERO], query: { enabled: !!me } });
  const { data: pending = 0n } = useReadContract({ ...contract, functionName: "pendingWithdrawals", args: [me ?? ZERO], query: { enabled: !!me } });

  const ids = useMemo(() => Array.from({ length: Number(count ?? 0n) }, (_, i) => BigInt(i)), [count]);

  const { data: bountyData } = useReadContracts({ contracts: ids.map((id) => ({ ...contract, functionName: "getBounty", args: [id] }) as const) });
  const { data: subData } = useReadContracts({ contracts: ids.map((id) => ({ ...contract, functionName: "getSubmissions", args: [id] }) as const) });
  const { data: myFlags } = useReadContracts({
    contracts: ids.flatMap((id) => [
      { ...contract, functionName: "hasSubmitted", args: [id, me ?? ZERO] } as const,
      { ...contract, functionName: "hasVoted", args: [id, me ?? ZERO] } as const,
    ]),
    query: { enabled: !!me },
  });

  const bounties: Bounty[] = (bountyData ?? []).flatMap((r, i) => (r.status === "success" ? [{ id: i, ...(r.result as Omit<Bounty, "id">) }] : []));
  const submissionsOf = (id: number) => (subData?.[id]?.result as Submission[] | undefined) ?? [];

  // ---- Live updates: every contract event refreshes the data ---------------
  // We poll for new contract events every 4 seconds (and load the last ~30 hours on page load).
  const [activity, setActivity] = useState<Activity[]>([]);
  const publicClient = usePublicClient();
  useEffect(() => {
    if (!publicClient || CONTRACT_ADDRESS === ZERO) return;
    let fromBlock: bigint | undefined;
    let stopped = false;
    async function poll() {
      try {
        const latest = await publicClient!.getBlockNumber();
        if (fromBlock === undefined) fromBlock = latest > 9000n ? latest - 9000n : 0n;
        if (latest < fromBlock) return;
        const logs = await publicClient!.getContractEvents({ ...contract, fromBlock, toBlock: latest });
        fromBlock = latest + 1n;
        if (stopped || logs.length === 0) return;
        queryClient.invalidateQueries(); // something happened on-chain: refresh all reads
        const items: Activity[] = logs.map((log) => ({
          key: `${log.transactionHash}-${log.logIndex}`,
          order: Number(log.blockNumber) * 10_000 + Number(log.logIndex),
          text: describe(log.eventName, log.args as Record<string, unknown>),
          hash: log.transactionHash ?? undefined,
        }));
        setActivity((prev) => {
          const byKey = new Map([...prev, ...items].map((a) => [a.key, a])); // no duplicates
          return [...byKey.values()].sort((a, b) => b.order - a.order).slice(0, 50); // newest first
        });
      } catch (e) {
        console.warn("Could not load events", e);
      }
    }
    poll();
    const t = setInterval(poll, 4000);
    return () => {
      stopped = true;
      clearInterval(t);
    };
  }, [publicClient, queryClient]);

  const claimTx = useTx();
  const isOwner = !!me && !!owner && me.toLowerCase() === owner.toLowerCase();
  const [filter, setFilter] = useState<"active" | "closed">("active");
  const shown = bounties.filter((b) => (filter === "closed" ? b.finalized : !b.finalized)).reverse();
  const locked = bounties.filter((b) => !b.finalized).reduce((s, b) => s + b.reward, 0n);

  if (CONTRACT_ADDRESS === ZERO) {
    return (
      <main className="container">
        <div className="card">
          <h2>Almost there</h2>
          <p>
            Deploy the contract first, then put its address in <code>frontend/src/config.ts</code> or <code>frontend/.env.local</code> (see the README).
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="container">
      <Header isOwner={isOwner} isStudent={isStudent} />

      {countError && <p className="notice error">Can't read the contract on {CHAIN.name}. Is the address right? ({countError.message.split("\n")[0]})</p>}

      <section className="stats">
        <div className="stat">
          <b>{bounties.length}</b>
          <span>bounties</span>
        </div>
        <div className="stat">
          <b>{bounties.filter((b) => !b.finalized).length}</b>
          <span>open</span>
        </div>
        <div className="stat">
          <b>{eth(locked)}</b>
          <span>locked in escrow</span>
        </div>
      </section>

      {(pending > 0n || claimTx.status.kind !== "idle") && (
        <div className="card claim">
          <span>{pending > 0n ? <>💰 You have <b>{eth(pending)}</b> waiting for you.</> : <>💰 All claimed. Check your MetaMask balance.</>}</span>
          <button className="primary" disabled={!canWrite || pending === 0n || claimTx.status.kind === "pending"} onClick={() => claimTx.send("Claim", { ...contract, functionName: "claim" })}>
            Claim to my wallet
          </button>
          <TxNotice status={claimTx.status} />
        </div>
      )}

      <div className="layout">
        <div className="main-col">
          <div className="tabs">
            <button className={filter === "active" ? "active" : ""} onClick={() => setFilter("active")}>
              Active
            </button>
            <button className={filter === "closed" ? "active" : ""} onClick={() => setFilter("closed")}>
              Closed
            </button>
          </div>
          {shown.length === 0 && <p className="muted card">{filter === "active" ? "No open bounties. Post the first one!" : "Nothing closed yet."}</p>}
          {shown.map((b) => (
            <BountyCard
              key={b.id}
              bounty={b}
              submissions={submissionsOf(b.id)}
              now={now}
              me={me}
              isStudent={isStudent}
              iSubmitted={myFlags?.[b.id * 2]?.result === true}
              iVoted={myFlags?.[b.id * 2 + 1]?.result === true}
              canWrite={canWrite}
            />
          ))}
        </div>

        <aside className="side-col">
          <PostBountyForm disabled={!canWrite} />
          <Leaderboard bounties={bounties} me={me} />
          <ActivityFeed items={activity} />
          {isOwner && <AdminPanel disabled={!canWrite} />}
        </aside>
      </div>

      <footer className="muted small">
        How it works: post (ETH locked) → students submit → students vote → anyone finalizes → winner claims. Ties go to the earlier submission; no submissions or no votes refunds the poster.
      </footer>
    </main>
  );
}

/** Human-readable text for the live activity feed. */
function describe(eventName: string, a: Record<string, unknown>): string {
  const who = (x: unknown) => short(String(x));
  switch (eventName) {
    case "BountyPosted":
      return `📌 ${who(a.poster)} posted #${a.bountyId} "${a.title}" for ${eth(a.reward as bigint)}`;
    case "SubmissionAdded":
      return `📝 ${who(a.submitter)} submitted to #${a.bountyId}`;
    case "VoteCast":
      return `👍 ${who(a.voter)} voted on #${a.bountyId}`;
    case "BountyFinalized":
      return `🏆 ${who(a.winner)} won #${a.bountyId} (${eth(a.reward as bigint)})`;
    case "BountyRefunded":
      return `↩ #${a.bountyId} refunded to ${who(a.poster)}`;
    case "Claimed":
      return `💰 ${who(a.account)} claimed ${eth(a.amount as bigint)}`;
    case "StudentRegistered":
      return `🎓 ${who(a.student)} joined the class`;
    case "StudentRemoved":
      return `🚪 ${who(a.student)} was removed`;
    default:
      return eventName;
  }
}
