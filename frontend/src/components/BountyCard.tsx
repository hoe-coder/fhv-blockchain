import { useState } from "react";
import type { Address } from "viem";
import { bountyBoardAbi } from "../abi";
import { legacyAbi } from "../abiLegacy";
import { CONTRACT_ADDRESS } from "../config";
import type { TxIndex } from "../useChainEvents";
import { useTx } from "../useTx";
import { countdown, eth, ipfsGateway, nftLink, PHASE_LABEL, phaseOf, same, toIpfsLink, txLink, ZERO, type Bounty, type Submission } from "../utils";
import { Who } from "./Who";

interface Props {
  bounty: Bounty;
  submissions: Submission[];
  now: number;
  me?: Address;
  isStudent: boolean;
  iSubmitted: boolean;
  iVoted: boolean;
  canWrite: boolean; // wallet connected and on the right network
  isV2: boolean; // new contract with refunds, badges and attachments
  txs: TxIndex;
  badgeAddress?: Address;
}

const isUrl = (s: string) => /^https?:\/\/\S+$/.test(s.trim());

/** Small "↗" link to a transaction on Etherscan (nothing if we don't know the transaction). */
function TxLink({ hash, label = "tx" }: { hash?: string; label?: string }) {
  const link = txLink(hash);
  if (!link) return null;
  return (
    <a className="tx-link" href={link} target="_blank" rel="noreferrer" title="Open the transaction on Etherscan">
      {label} ↗
    </a>
  );
}

export function BountyCard({ bounty: b, submissions, now, me, isStudent, iSubmitted, iVoted, canWrite, isV2, txs, badgeAddress }: Props) {
  const phase = phaseOf(b, now, submissions.length);
  const { send, busy: sending } = useTx();
  const [answer, setAnswer] = useState("");
  const [attachment, setAttachment] = useState("");
  const iAmPoster = same(me, b.poster);
  const busy = sending || !canWrite;
  const contract = { address: CONTRACT_ADDRESS, abi: bountyBoardAbi } as const;
  const totalVotes = submissions.reduce((sum, s) => sum + Number(s.votes), 0);
  const ipfs = toIpfsLink(attachment); // null = not a valid IPFS link

  // Seconds left in the current phase, for the countdown chip
  const deadline = phase === "open" ? b.submissionDeadline : phase === "voting" ? b.votingDeadline : undefined;
  const secondsLeft = deadline ? Number(deadline) - now : 0;

  // Why can't I act? Shown as a hint so users understand the contract's rules.
  let submitHint = "";
  if (!me) submitHint = "Connect your wallet to submit.";
  else if (iAmPoster) submitHint = "You posted this bounty, so you can't submit.";
  else if (!isStudent) submitHint = "Only registered students can submit.";
  else if (iSubmitted) submitHint = "You already submitted. Good luck!";

  let voteHint = "";
  if (!me) voteHint = "Connect your wallet to vote.";
  else if (iAmPoster) voteHint = "You posted this bounty, so you can't vote.";
  else if (!isStudent) voteHint = "Only registered students can vote.";
  else if (iVoted) voteHint = "You already voted on this bounty.";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (ipfs === null) return;
    const ok = isV2
      ? await send("Submit answer", { ...contract, functionName: "submit", args: [BigInt(b.id), answer, ipfs] })
      : await send("Submit answer", { address: CONTRACT_ADDRESS, abi: legacyAbi, functionName: "submit", args: [BigInt(b.id), answer] });
    if (ok) {
      setAnswer("");
      setAttachment("");
    }
  }

  const badgeId = txs.badge.get(b.id);

  return (
    <article className={`card bounty phase-${phase}`}>
      <div className="bounty-top">
        <span className={`status status-${phase}`}>
          <span className="dot" />
          {PHASE_LABEL[phase]}
        </span>
        {deadline !== undefined && (
          <span className={`countdown ${secondsLeft < 60 ? "urgent" : ""}`} title={new Date(Number(deadline) * 1000).toLocaleString()}>
            ⏱ {countdown(deadline, now)}
          </span>
        )}
        <span className="reward">{eth(b.reward)}</span>
      </div>
      <h3>
        <span className="muted">#{b.id}</span> {b.title}
      </h3>
      {b.description && <p className="desc">{b.description}</p>}
      <p className="muted small meta">
        <span>Posted by</span> <Who address={b.poster} me={me} size={18} /> <TxLink hash={txs.posted.get(b.id)} label="posted" />
        {phase === "open" && <span> · answers close {new Date(Number(b.submissionDeadline) * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>}
        {phase === "voting" && <span> · voting ends {new Date(Number(b.votingDeadline) * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>}
      </p>

      {phase === "closed" && (
        <div className="result">
          {b.winner !== ZERO ? (
            <>
              🏆 Won by <Who address={b.winner} me={me} size={20} /> ({eth(b.reward)})
              <TxLink hash={txs.closed.get(b.id)} label="payout" />
              {badgeAddress && badgeId !== undefined && (
                <a className="tx-link" href={nftLink(badgeAddress, badgeId)} target="_blank" rel="noreferrer">
                  Kudos badge #{badgeId.toString()} ↗
                </a>
              )}
            </>
          ) : (
            <>
              ↩ Refunded to the poster (no answers, no votes, or cancelled) <TxLink hash={txs.closed.get(b.id)} label="refund" />
            </>
          )}
        </div>
      )}

      {phase === "noAnswers" && (
        <div className="result muted">
          Nobody answered before the deadline.{" "}
          {isV2 ? "Anyone can send the reward back to the poster now." : "The poster gets the reward back when the voting time is over (Finalize)."}
        </div>
      )}

      {(submissions.length > 0 || phase === "open") && (
        <h4>
          Answers ({submissions.length}){phase !== "open" && totalVotes > 0 && ` · ${totalVotes} votes`}
        </h4>
      )}
      {submissions.length === 0 && phase === "open" && <p className="muted small">No answers yet. Be the first!</p>}
      <ul className="subs">
        {submissions.map((s, i) => {
          const mine = same(s.submitter, me);
          const isWinner = phase === "closed" && same(b.winner, s.submitter);
          const canVote = phase === "voting" && isStudent && !iAmPoster && !iVoted && !mine;
          return (
            <li key={i} className={isWinner ? "winner" : ""}>
              <div className="sub-main">
                <span className="small sub-who">
                  {isWinner && "🏆 "}
                  <Who address={s.submitter} me={me} size={18} />
                  <TxLink hash={txs.submitted.get(`${b.id}-${i}`)} />
                </span>
                {isUrl(s.content) ? (
                  <a href={s.content.trim()} target="_blank" rel="noreferrer">
                    {s.content}
                  </a>
                ) : (
                  <span>{s.content}</span>
                )}
                {s.attachment && (
                  <a className="attachment" href={ipfsGateway(s.attachment)} target="_blank" rel="noreferrer" title={s.attachment}>
                    📎 Attachment on IPFS
                  </a>
                )}
              </div>
              <div className="sub-side">
                {phase !== "open" && <span className="votes">{s.votes.toString()} 👍</span>}
                {canVote && (
                  <button disabled={busy} onClick={() => send("Vote", { ...contract, functionName: "vote", args: [BigInt(b.id), BigInt(i)] })}>
                    Vote
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {phase === "open" &&
        (submitHint ? (
          <p className="muted small">{submitHint}</p>
        ) : (
          <form className="answer-form" onSubmit={onSubmit}>
            <input value={answer} maxLength={500} required placeholder="Your answer or a link (gist, repo…)" onChange={(e) => setAnswer(e.target.value)} />
            {isV2 && (
              <input
                value={attachment}
                placeholder="Optional file: IPFS link or CID (ipfs://… or https://…/ipfs/…)"
                onChange={(e) => setAttachment(e.target.value)}
                aria-invalid={ipfs === null}
              />
            )}
            {isV2 && ipfs === null && <p className="notice error">That doesn't look like an IPFS link. Paste a CID, an ipfs:// link or a gateway link.</p>}
            <button className="primary" disabled={busy || ipfs === null}>
              Submit answer
            </button>
          </form>
        ))}

      {phase === "voting" && voteHint && submissions.length > 0 && <p className="muted small">{voteHint}</p>}

      <div className="actions">
        {phase === "open" && iAmPoster && submissions.length === 0 && (
          <button disabled={busy} onClick={() => send("Cancel bounty", { ...contract, functionName: "cancelBounty", args: [BigInt(b.id)] })}>
            Cancel and refund
          </button>
        )}
        {phase === "noAnswers" && isV2 && (
          <button className="primary" disabled={busy} onClick={() => send("Refund poster", { ...contract, functionName: "refundNoAnswers", args: [BigInt(b.id)] })}>
            Refund the poster
          </button>
        )}
        {(phase === "finalize" || (phase === "noAnswers" && !isV2 && now >= Number(b.votingDeadline))) && (
          <button className="primary" disabled={busy} onClick={() => send("Finalize", { ...contract, functionName: "finalize", args: [BigInt(b.id)] })}>
            Finalize and pick the winner
          </button>
        )}
      </div>
    </article>
  );
}
