/// <reference types="vite/client" />

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { formatEther, isAddress, parseEther } from "ethers";
import {
  connectedAccount, connectWallet, injectedWallet, readBoard, readClient, sendAction,
} from "./board";
import type { Bounty, Deployment } from "./board";
import "./styles.css";

type Snapshot = Awaited<ReturnType<typeof readBoard>>;
const abbreviated = (address: string) => address.slice(0, 6) + "…" + address.slice(-4);
const dateTime = (timestamp: number) => new Date(timestamp * 1000).toLocaleString();
const currentTime = () => Math.floor(Date.now() / 1000);

function messageFor(error: unknown) {
  const detail = error as { shortMessage?: string; message?: string };
  return detail.shortMessage || detail.message || "Something went wrong.";
}

function publicLink(answer: string) {
  try {
    const url = new URL(answer);
    return ["http:", "https:"].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function App() {
  const [deployment, setDeployment] = useState<Deployment>();
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [account, setAccount] = useState("");
  const [now, setNow] = useState(currentTime);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const refreshBoard = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    const controller = new AbortController();
    fetch(import.meta.env.BASE_URL + "deployment.json", { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
          throw new Error("Start the local chain and run npm run deploy:local to load the board.");
        }
        return response.json() as Promise<Deployment>;
      })
      .then(setDeployment)
      .catch(error => {
        if (!controller.signal.aborted) setLoadError(messageFor(error));
      });
    const timer = window.setInterval(() => setNow(currentTime()), 1000);
    const wallet = injectedWallet();
    const updateAccount = () => {
      void connectedAccount().then(setAccount).catch(error => setError(messageFor(error)));
    };
    updateAccount();
    wallet?.on?.("accountsChanged", updateAccount);
    wallet?.on?.("chainChanged", updateAccount);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      wallet?.removeListener?.("accountsChanged", updateAccount);
      wallet?.removeListener?.("chainChanged", updateAccount);
    };
  }, []);

  useEffect(() => {
    if (!deployment) return;
    const { provider, board } = readClient(deployment);
    let active = true;
    let request = 0;
    const refresh = async () => {
      const refreshId = ++request;
      try {
        const result = await readBoard(board, provider, account);
        if (active && request === refreshId) {
          setSnapshot(result);
          setLoadError("");
        }
      } catch {
        if (active && request === refreshId) {
          setSnapshot(undefined);
          setLoadError("Unable to read the board. Check that the local chain is running and the contract is deployed.");
        }
      }
    };
    refreshBoard.current = refresh;
    void refresh();
    const events = [
      "BountyCreated", "AnswerSubmitted", "VoteCast", "BountyFinalized",
      "RewardClaimed", "VoterRegistrationChanged",
    ];
    for (const event of events) void board.on(event, refresh).catch(() => {});
    // Poll as a fallback if the RPC node drops event subscriptions.
    const timer = window.setInterval(refresh, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
      void board.removeAllListeners().finally(() => provider.destroy()).catch(() => {});
    };
  }, [deployment, account]);

  async function perform(action: () => Promise<void>, success: string) {
    setPending(true);
    setNotice("");
    setError("");
    try {
      await action();
      setNotice(success);
    } catch (error) {
      setError(messageFor(error));
    } finally {
      setPending(false);
    }
  }

  function write(method: string, args: unknown[], success: string, form?: HTMLFormElement) {
    if (!deployment) return;
    void perform(async () => {
      await sendAction(deployment, account, method, args);
      form?.reset();
      await refreshBoard.current();
    }, success);
  }

  function post(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const task = String(values.get("task")).trim();
    const submissions = Math.floor(new Date(String(values.get("submissionDeadline"))).getTime() / 1000);
    const voting = Math.floor(new Date(String(values.get("votingDeadline"))).getTime() / 1000);
    try {
      const value = parseEther(String(values.get("reward")));
      if (!task || value <= 0n || !Number.isFinite(voting) || !Number.isFinite(submissions)
        || submissions <= currentTime() || voting <= submissions) {
        throw new Error("Enter a task, a positive ETH reward, and two future deadlines in order.");
      }
      write("createBounty", [task, submissions, voting, { value }], "Bounty posted.", form);
    } catch (error) {
      setError(messageFor(error));
    }
  }

  const canWrite = Boolean(account && snapshot) && !pending;
  const instructor = Boolean(account && account === snapshot?.instructor);

  function renderBounty(bounty: Bounty) {
    const submissionOpen = now < bounty.submissionDeadline;
    const voteOpen = !submissionOpen && now < bounty.votingDeadline;
    const finalizable = !bounty.finalized && (!bounty.submissions.length ? !submissionOpen : now >= bounty.votingDeadline);
    const eligible = Boolean(account && snapshot?.registered && account !== bounty.poster && !bounty.hasVoted);
    const winner = bounty.finalized ? bounty.submissions.find(item => item.id === bounty.leadingSubmissionId) : undefined;
    const phase = bounty.finalized ? (winner ? "Awarded" : "Refunded")
      : finalizable ? "Ready to finalize" : submissionOpen ? "Accepting answers" : "Voting open";

    return <article className="bounty" key={bounty.id}>
      <header className="bounty-heading">
        <span className="phase">{phase}</span>
        <strong className="reward">{formatEther(bounty.reward)} ETH</strong>
      </header>
      <h3>{bounty.task}</h3>
      <p className="muted">Posted by <code title={bounty.poster}>{abbreviated(bounty.poster)}</code></p>
      <dl className="deadlines">
        <div><dt>Submissions close</dt><dd>{dateTime(bounty.submissionDeadline)}</dd></div>
        <div><dt>Voting closes</dt><dd>{dateTime(bounty.votingDeadline)}</dd></div>
      </dl>
      <h4>Answers ({bounty.submissions.length})</h4>
      {bounty.submissions.length === 0 && <p className="muted">No answers yet.</p>}
      {bounty.submissions.map(item => {
        const link = publicLink(item.answer);
        return <div className="answer" key={item.id}>
          <div>
            <p>{link ? <a href={link} target="_blank" rel="noreferrer">{item.answer}</a> : item.answer}</p>
            <span className="muted"><code title={item.author}>{abbreviated(item.author)}</code> · {String(item.votes)} votes</span>
          </div>
          {voteOpen && !finalizable && eligible && <button disabled={pending}
            onClick={() => write("vote", [bounty.id, item.id], "Vote recorded.")}>Vote</button>}
        </div>;
      })}
      {voteOpen && bounty.hasVoted && <p className="muted">Your vote is recorded.</p>}
      {submissionOpen && account && <form className="answer-form" onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        const answer = String(new FormData(form).get("answer")).trim();
        if (!answer) {
          setError("Enter an answer or link.");
          return;
        }
        write("submitAnswer", [bounty.id, answer], "Answer submitted.", form);
      }}>
        <label>Public answer or link<textarea name="answer" required rows={2} /></label>
        <button type="submit" disabled={!canWrite}>Submit answer</button>
      </form>}
      {finalizable && <button disabled={!canWrite} onClick={() => write("finalize", [bounty.id], "Bounty finalized.")}>Finalize bounty</button>}
      {winner && <p className="outcome">Winner <code title={winner.author}>{abbreviated(winner.author)}</code></p>}
      {bounty.finalized && !winner && <p className="outcome">The poster can claim the refund.</p>}
    </article>;
  }

  return <>
    <header className="topbar"><div className="frame navigation">
      <a className="wordmark" href="./">Class Bounty Board</a>
      <button className="wallet" disabled={!deployment || pending} onClick={() => {
        if (deployment) void perform(async () => setAccount(await connectWallet(deployment)), "Wallet connected.");
      }}>{account ? abbreviated(account) : "Connect wallet"}</button>
    </div></header>
    <main className="frame">
      <div className="intro">
        <h1>Class bounties</h1>
        <p>Post a task with test ETH, share an answer, or vote for the best submission.</p>
      </div>
      <div className="messages" aria-live="polite">
        {loadError && <p className="error" role="alert">{loadError}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        {pending ? <p className="notice">Waiting for wallet or transaction confirmation…</p>
          : notice && <p className="notice">{notice}</p>}
      </div>
      <div className="layout">
        <section aria-label="Bounties" className="list">
          {!snapshot && !loadError && <p>Loading bounties…</p>}
          {snapshot?.bounties.length === 0 && <div className="empty">
            <h2>No bounties yet</h2>
            <p>{account ? "Post the first task using the form." : "Connect your wallet to post the first task."}</p>
          </div>}
          {snapshot?.bounties.map(renderBounty)}
        </section>
        <aside>
          {account && snapshot && <section className="panel">
            <h2>Wallet balance to claim</h2>
            <p className="claim-amount">{formatEther(snapshot.claimable)} ETH</p>
            <button disabled={!canWrite || snapshot.claimable === 0n}
              onClick={() => write("claim", [], "ETH claimed.")}>Claim ETH</button>
          </section>}
          <section className="panel">
            <h2>Post a bounty</h2>
            {!account && <p className="muted">Connect your wallet to post.</p>}
            <form onSubmit={post}>
              <fieldset disabled={!canWrite}>
                <label>Task<textarea name="task" required rows={3} /></label>
                <label>Reward in test ETH<input name="reward" inputMode="decimal" placeholder="0.01" required /></label>
                <label>Submission deadline<input name="submissionDeadline" type="datetime-local" required /></label>
                <label>Voting deadline<input name="votingDeadline" type="datetime-local" required /></label>
                <p className="muted">Deadlines use your local time. Tasks, answers, and votes are public.</p>
                <button type="submit">Post bounty</button>
              </fieldset>
            </form>
          </section>
          {instructor && <section className="panel">
            <h2>Class roster</h2>
            <form onSubmit={event => {
              event.preventDefault();
              const form = event.currentTarget;
              const values = new FormData(form);
              const voter = String(values.get("voter")).trim();
              if (!isAddress(voter)) {
                setError("Enter a valid Ethereum wallet address.");
                return;
              }
              write("setVoterRegistration", [voter, values.get("registration") === "register"], "Class roster updated.", form);
            }}>
              <fieldset disabled={!canWrite}>
                <label>Student wallet<input name="voter" placeholder="0x…" required /></label>
                <label>Registration<select name="registration">
                  <option value="register">Register voter</option><option value="remove">Remove voter</option>
                </select></label>
                <button type="submit">Update roster</button>
              </fieldset>
            </form>
          </section>}
        </aside>
      </div>
    </main>
  </>;
}

createRoot(document.getElementById("root")!).render(<App />);
