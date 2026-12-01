import { useState } from "react";
import { isAddress, type Address } from "viem";
import { bountyBoardAbi } from "../abi";
import { CONTRACT_ADDRESS } from "../config";
import { useTx } from "../useTx";
import { TxNotice } from "./TxNotice";

/** Only shown to the contract owner: register classmates so they can submit and vote. */
export function AdminPanel({ disabled }: { disabled: boolean }) {
  const [text, setText] = useState("");
  const [toRemove, setToRemove] = useState("");
  const { send, status } = useTx();

  const parsed = text.split(/[\s,;]+/).filter(Boolean);
  const valid = parsed.filter((a) => isAddress(a)) as Address[];
  const invalid = parsed.filter((a) => !isAddress(a));

  return (
    <section className="card">
      <h2>🛠 Owner: class list</h2>
      <label>
        Student addresses (one per line, or comma separated)
        <textarea rows={4} value={text} placeholder="0xabc…&#10;0xdef…" onChange={(e) => setText(e.target.value)} />
      </label>
      {invalid.length > 0 && <p className="notice error">Not valid addresses: {invalid.join(", ")}</p>}
      <button
        className="primary"
        disabled={disabled || valid.length === 0 || status.kind === "pending"}
        onClick={async () => {
          if (await send(`Register ${valid.length} student(s)`, { address: CONTRACT_ADDRESS, abi: bountyBoardAbi, functionName: "registerStudents", args: [valid] })) setText("");
        }}
      >
        Register {valid.length} student(s)
      </button>
      <div className="inline" style={{ marginTop: 12 }}>
        <input value={toRemove} placeholder="Address to remove" onChange={(e) => setToRemove(e.target.value)} />
        <button
          disabled={disabled || !isAddress(toRemove) || status.kind === "pending"}
          onClick={() => send("Remove student", { address: CONTRACT_ADDRESS, abi: bountyBoardAbi, functionName: "removeStudent", args: [toRemove as Address] })}
        >
          Remove
        </button>
      </div>
      <TxNotice status={status} />
    </section>
  );
}
