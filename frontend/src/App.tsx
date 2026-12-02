import { useEffect, useMemo, useState } from "react";
import { useAccount, useReadContract, useReadContracts } from "wagmi";
import type { Abi } from "viem";
import { bountyBoardAbi } from "./abi";
import { legacyAbi } from "./abiLegacy";
import { CHAIN, CONTRACT_ADDRESS } from "./config";
import { indexEvents, useChainEvents } from "./useChainEvents";
import { useTx } from "./useTx";
import { eth, ZERO, type Bounty, type Submission } from "./utils";
import { Header } from "./components/Header";
import { NetworkBanner } from "./components/NetworkBanner";
import { StatCards } from "./components/StatCards";
import { PostBountyForm } from "./components/PostBountyForm";
import { BountyCard } from "./components/BountyCard";
import { Leaderboard } from "./components/Leaderboard";
import { KudosBadges } from "./components/KudosBadges";
import { AdminPanel } from "./components/AdminPanel";
import { ActivityFeed } from "./components/ActivityFeed";
import { ClassList } from "./components/ClassList";
import { PlayerCard } from "./components/PlayerCard";
import { Quests } from "./components/Quests";
import { levelOf, playerStats, questsFor } from "./game";
import { useBlockTimes } from "./useBlockTimes";
import { useCelebrations } from "./useCelebrations";

const contract = { address: CONTRACT_ADDRESS, abi: bountyBoardAbi } as const;

export default function App() {
  const { address: me, isConnected, chainId } = useAccount();
  const canWrite = isConnected && chainId === CHAIN.id;

  // A clock that ticks every second so countdowns and phases update live.
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  // ---- Which contract version is deployed? -------------------------------
  // v2 has version() = 2 (refunds, Kudos badge NFT, IPFS attachments). The first deployment has no version().
  const { data: version, isFetched: versionKnown } = useReadContract({ ...contract, functionName: "version", query: { retry: 1, refetchInterval: false } });
  const isV2 = version === 2n;
  const { data: badgeAddress } = useReadContract({ ...contract, functionName: "kudosBadge", query: { enabled: isV2, refetchInterval: false } });

  // ---- Reads -------------------------------------------------------------
  const { data: owner } = useReadContract({ ...contract, functionName: "owner" });
  const { data: count, error: countError } = useReadContract({ ...contract, functionName: "bountyCount" });
  const { data: isStudent = false } = useReadContract({ ...contract, functionName: "isStudent", args: [me ?? ZERO], query: { enabled: !!me } });
  const { data: pending = 0n } = useReadContract({ ...contract, functionName: "pendingWithdrawals", args: [me ?? ZERO], query: { enabled: !!me } });

  const ids = useMemo(() => Array.from({ length: Number(count ?? 0n) }, (_, i) => BigInt(i)), [count]);

  const { data: bountyData } = useReadContracts({ contracts: ids.map((id) => ({ ...contract, functionName: "getBounty", args: [id] }) as const) });
  const subAbi = (isV2 ? bountyBoardAbi : legacyAbi) as Abi;
  const { data: subData } = useReadContracts({
    contracts: ids.map((id) => ({ address: CONTRACT_ADDRESS, abi: subAbi, functionName: "getSubmissions", args: [id] })),
    query: { enabled: versionKnown },
  });
  const { data: myFlags } = useReadContracts({
    contracts: ids.flatMap((id) => [
      { ...contract, functionName: "hasSubmitted", args: [id, me ?? ZERO] } as const,
      { ...contract, functionName: "hasVoted", args: [id, me ?? ZERO] } as const,
    ]),
    query: { enabled: !!me },
  });

  const bounties: Bounty[] = (bountyData ?? []).flatMap((r, i) => (r.status === "success" ? [{ id: i, ...(r.result as Omit<Bounty, "id">) }] : []));
  const submissionsOf = (id: number): Submission[] =>
    ((subData?.[id]?.result as (Omit<Submission, "attachment"> & { attachment?: string })[] | undefined) ?? []).map((s) => ({ ...s, attachment: s.attachment ?? "" }));

  // ---- Live events (activity feed + Etherscan links) ----------------------
  const { events, status: eventStatus } = useChainEvents();
  const txs = useMemo(() => indexEvents(events), [events]);

  // ---- Game layer: XP, levels, quests, celebrations (all from on-chain data) --
  useCelebrations(events, eventStatus, me);
  const stats = useMemo(() => playerStats(events, bounties), [events, bountyData]); // eslint-disable-line react-hooks/exhaustive-deps
  const players = [...stats.values()].sort((a, b) => b.wins - a.wins || b.xp - a.xp);
  const [picked, setPicked] = useState<string | undefined>(); // player card of someone else
  const shownPlayer = picked ?? me ?? (players[0]?.xp ? players[0].address : undefined);
  const statsOf = (a?: string) => (a ? stats.get(a.toLowerCase()) : undefined);
  // Block times: when each bounty was posted (countdown rings) and when my own actions happened (daily quests)
  const timedBlocks = useMemo(
    () =>
      events
        .filter((e) => (e.eventName === "BountyPosted" && !bounties[Number(e.args.bountyId)]?.finalized) || (me && Object.values(e.args).some((v) => typeof v === "string" && v.toLowerCase() === me.toLowerCase())))
        .map((e) => e.blockNumber),
    [events, bountyData, me], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const blockTime = useBlockTimes(timedBlocks);
  const postedAt = (id: number) => {
    const block = events.find((e) => e.eventName === "BountyPosted" && Number(e.args.bountyId) === id)?.blockNumber;
    return block !== undefined ? blockTime(block) : undefined;
  };
  const quests = me ? questsFor(me, events, statsOf(me), blockTime) : undefined;

  const claimTx = useTx();
  const isOwner = !!me && !!owner && me.toLowerCase() === owner.toLowerCase();
  const [filter, setFilter] = useState<"active" | "closed">("active");
  const shown = bounties.filter((b) => (filter === "closed" ? b.finalized : !b.finalized)).reverse();
  const activeCount = bounties.filter((b) => !b.finalized).length;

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
    <>
      <NetworkBanner />
      <main className="container">
        <Header isOwner={isOwner} isStudent={isStudent} isV2={isV2 || !versionKnown} />

        {countError && <p className="notice error">Can't read the contract on {CHAIN.name}. Is the address right? ({countError.message.split("\n")[0]})</p>}

        <StatCards bounties={bounties} me={me} />

        {pending > 0n && (
          <div className="card claim">
            <span>
              💰 You have <b>{eth(pending)}</b> waiting for you.
            </span>
            <button className="primary" disabled={!canWrite || claimTx.busy} onClick={() => claimTx.send("Claim", { ...contract, functionName: "claim" })}>
              Claim to my wallet
            </button>
          </div>
        )}

        <div className="layout">
          <div className="main-col">
            <div className="tabs">
              <button className={filter === "active" ? "active" : ""} onClick={() => setFilter("active")}>
                Active ({activeCount})
              </button>
              <button className={filter === "closed" ? "active" : ""} onClick={() => setFilter("closed")}>
                Closed ({bounties.length - activeCount})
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
                isV2={isV2}
                txs={txs}
                badgeAddress={badgeAddress}
                postedAt={postedAt(b.id)}
              />
            ))}
          </div>

          <aside className="side-col">
            <PlayerCard
              player={shownPlayer}
              stats={statsOf(shownPlayer)}
              players={players}
              me={me}
              events={events}
              badgeAddress={isV2 ? badgeAddress : undefined}
              onPick={setPicked}
            />
            <Quests quests={quests} />
            <PostBountyForm disabled={!canWrite} />
            <Leaderboard players={players} me={me} badgeAddress={badgeAddress} onPick={setPicked} />
            {isV2 && badgeAddress && <KudosBadges badgeAddress={badgeAddress} events={events} me={me} />}
            <ClassList events={events} status={eventStatus} me={me} owner={owner} levelOf={(a) => levelOf(statsOf(a)?.xp ?? 0).level} />
            <ActivityFeed events={events} status={eventStatus} />
            {isOwner && <AdminPanel disabled={!canWrite} />}
          </aside>
        </div>

        <footer className="muted small">
          How it works: post (ETH locked) → students answer → students vote → anyone finalizes → winner claims the ETH and gets a Kudos badge. Ties go to the
          earlier answer. No answers by the deadline, or no votes, refunds the poster.
        </footer>
      </main>
    </>
  );
}
