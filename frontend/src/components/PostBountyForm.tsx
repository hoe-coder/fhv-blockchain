import { useState } from "react";
import { parseEther } from "viem";
import { bountyBoardAbi } from "../abi";
import { CONTRACT_ADDRESS } from "../config";
import { useTx } from "../useTx";
import { TxNotice } from "./TxNotice";

export function PostBountyForm({ disabled }: { disabled: boolean }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [reward, setReward] = useState("0.001");
  const [submitMinutes, setSubmitMinutes] = useState("5");
  const [voteMinutes, setVoteMinutes] = useState("5");
  const { send, status } = useTx();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const ok = await send("Post bounty", {
      address: CONTRACT_ADDRESS,
      abi: bountyBoardAbi,
      functionName: "postBounty",
      args: [title, description, BigInt(Math.round(Number(submitMinutes) * 60)), BigInt(Math.round(Number(voteMinutes) * 60))],
      value: parseEther(reward || "0"),
    });
    if (ok) {
      setTitle("");
      setDescription("");
    }
  }

  return (
    <form className="card form" onSubmit={onSubmit}>
      <h2>Post a bounty</h2>
      <label>
        Task title
        <input value={title} maxLength={100} required placeholder="e.g. Explain gas fees in 3 sentences" onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        Description
        <textarea value={description} maxLength={1000} rows={3} placeholder="What counts as a good answer?" onChange={(e) => setDescription(e.target.value)} />
      </label>
      <div className="row">
        <label>
          Reward (ETH)
          <input type="number" min="0.00001" step="any" value={reward} required onChange={(e) => setReward(e.target.value)} />
        </label>
        <label>
          Submit phase (min)
          <input type="number" min="1" step="any" value={submitMinutes} required onChange={(e) => setSubmitMinutes(e.target.value)} />
        </label>
        <label>
          Vote phase (min)
          <input type="number" min="1" step="any" value={voteMinutes} required onChange={(e) => setVoteMinutes(e.target.value)} />
        </label>
      </div>
      <button className="primary" disabled={disabled || status.kind === "pending"}>
        Lock {reward || 0} ETH and post
      </button>
      <TxNotice status={status} />
    </form>
  );
}
