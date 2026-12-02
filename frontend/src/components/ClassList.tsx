import { useMemo } from "react";
import { useReadContracts } from "wagmi";
import type { Address } from "viem";
import { bountyBoardAbi } from "../abi";
import { CONTRACT_ADDRESS } from "../config";
import type { ChainEvent } from "../useChainEvents";
import { same } from "../utils";
import { Who } from "./Who";

/**
 * Everyone who is in the class right now.
 * The contract only stores a yes/no per address (isStudent), not a list, so we rebuild the list
 * from its events: every StudentRegistered adds an address, every StudentRemoved takes it out again.
 * Then we double-check each address with isStudent() so the list always matches the contract.
 */
export function ClassList({ events, status, me, owner, levelOf }: { events: ChainEvent[]; status: "loading" | "ready" | "error"; me?: Address; owner?: Address; levelOf?: (a: string) => number }) {
  // Replay the events from oldest to newest. A Map keeps the order in which students joined.
  const candidates = useMemo(() => {
    const joined = new Map<string, Address>();
    for (const e of [...events].sort((a, b) => a.order - b.order)) {
      const who = e.args.student as Address | undefined;
      if (!who) continue;
      if (e.eventName === "StudentRegistered") joined.set(who.toLowerCase(), who);
      if (e.eventName === "StudentRemoved") joined.delete(who.toLowerCase());
    }
    return [...joined.values()];
  }, [events]);

  // Ask the contract directly: isStudent(address) for each one.
  const { data: checks } = useReadContracts({
    contracts: candidates.map((a) => ({ address: CONTRACT_ADDRESS, abi: bountyBoardAbi, functionName: "isStudent", args: [a] }) as const),
  });
  const students = candidates.filter((_, i) => checks?.[i]?.status !== "success" || checks[i].result === true);

  return (
    <section className="card class-card">
      <h2>
        🎓 Class list <span className="class-count">{students.length}</span>
      </h2>
      {students.length === 0 ? (
        <p className="muted small">
          {status === "loading" && "Loading the class from the blockchain…"}
          {status === "ready" && "No students registered yet."}
          {status === "error" && "Couldn't load the class from the network. All registrations are on Etherscan under Events (StudentRegistered)."}
        </p>
      ) : (
        <ol className="class-list">
          {students.map((a, i) => (
            <li key={a} className={same(a, me) ? "me" : ""}>
              <span className="rank">{i + 1}</span>
              <Who address={a} me={me} size={24} showAddress />
              <span className="cl-tags">
                {same(a, owner) && <span className="owner-tag" title="Deployed the contract and registers students">teacher</span>}
                {levelOf && <span className="lvl-chip">Lv {levelOf(a)}</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
      {status === "loading" && students.length > 0 && <p className="muted small">Loading older registrations…</p>}
    </section>
  );
}
