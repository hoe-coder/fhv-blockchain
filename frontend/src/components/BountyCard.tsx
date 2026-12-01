import { useState } from "react";
import type { Address } from "viem";
import { bountyBoardAbi } from "../abi";
import { CONTRACT_ADDRESS } from "../config";
import { useTx } from "../useTx";
import { countdown, eth, phaseOf, short, ZERO, type Bounty, type Submission } from "../utils";
import { TxNotice } from "./TxNotice";

interface Props {
  bounty: Bounty;
  submissions: Submission[];
  now: number;
  me?: Address;
  isStudent: boolean;
  iSubmitted: boolean;
  iVoted: boolean;
  canWrite: boolean; // wallet connected and on the right network
}

const isUrl = (s: string) => /^https?:\/\/\S+$/.test(s.trim());
const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

export function BountyCard({ bounty: b, submissions, now, me, isStudent, iSubmitted, iVoted, canWrite }: Props) {
  const phase = phaseOf(b, now);
  const { send, status } = useTx();
  const [answer, setAnswer] = useState("");
  const iAmPoster = same(me, b.poster);
  const busy = status.kind === "pending" || !canWrite;
  const contract = { address: CONTRACT_ADDRESS, abi: bountyBoardAbi } as const;
  const totalVotes = submissions.reduce((sum, s) => sum + Number(s.votes), 0);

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

  return (
    <article className={`card bounty phase-${phase.replace(/ /g, "-").toLowerCase()}`}>
      <div className="bounty-top">
        <span className="pill">{phase}</span>
        <span className="reward">{eth(b.reward)}</span>
      </div>
      <h3>
        #{b.id} {b.title}
      </h3>
      {b.description && <p className="desc">{b.description}</p>}
      <p className="muted small">
        Posted by {short(b.poster)}
        {iAmPoster && " (you)"}
        {phase === "Submissions open" && <> · submissions close in {countdown(b.submissionDeadline, now)}</>}
        {phase === "Voting" && <> · voting closes in {countdown(b.votingDeadline, now)}</>}
      </p>

      {phase === "Closed" && (
        <p className="result">
          {b.winner !== ZERO ? (
            <>🏆 Won by {same(b.winner, me) ? "you" : short(b.winner)}</>
          ) : (
            <>↩ Refunded to the poster (no submissions or no votes)</>
          )}
        </p>
      )}

      <h4>
        Submissions ({submissions.length}){phase !== "Submissions open" && totalVotes > 0 && ` · ${totalVotes} votes`}
      </h4>
      {submissions.length === 0 && <p className="muted small">No submissions yet.</p>}
      <ul className="subs">
        {submissions.map((s, i) => {
          const mine = same(s.submitter, me);
          const isWinner = phase === "Closed" && same(b.winner, s.submitter);
          const canVote = phase === "Voting" && isStudent && !iAmPoster && !iVoted && !mine;
          return (
            <li key={i} className={isWinner ? "winner" : ""}>
              <div className="sub-main">
                <span className="muted small">
                  {short(s.submitter)}
                  {mine && " (you)"}
                </span>
                {isUrl(s.content) ? (
                  <a href={s.content.trim()} target="_blank" rel="noreferrer">
                    {s.content}
                  </a>
                ) : (
                  <span>{s.content}</span>
                )}
              </div>
              <div className="sub-side">
                {phase !== "Submissions open" && <span className="votes">{s.votes.toString()} 👍</span>}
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

      {phase === "Submissions open" &&
        (submitHint ? (
          <p className="muted small">{submitHint}</p>
        ) : (
          <form
            className="inline"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await send("Submit", { ...contract, functionName: "submit", args: [BigInt(b.id), answer] })) setAnswer("");
            }}
          >
            <input value={answer} maxLength={500} required placeholder="Your answer or a link (gist, repo…)" onChange={(e) => setAnswer(e.target.value)} />
            <button className="primary" disabled={busy}>
              Submit
            </button>
          </form>
        ))}

      {phase === "Voting" && voteHint && submissions.length > 0 && <p className="muted small">{voteHint}</p>}

      <div className="actions">
        {phase === "Submissions open" && iAmPoster && submissions.length === 0 && (
          <button disabled={busy} onClick={() => send("Cancel bounty", { ...contract, functionName: "cancelBounty", args: [BigInt(b.id)] })}>
            Cancel and refund
          </button>
        )}
        {phase === "Ready to finalize" && (
          <button className="primary" disabled={busy} onClick={() => send("Finalize", { ...contract, functionName: "finalize", args: [BigInt(b.id)] })}>
            Finalize and pick the winner
          </button>
        )}
      </div>
      <TxNotice status={status} />
    </article>
  );
}
