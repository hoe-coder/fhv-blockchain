import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { CHAIN, CONTRACT_ADDRESS } from "../config";
import { addressLink, short } from "../utils";

interface Props {
  isOwner: boolean;
  isStudent: boolean;
}

export function Header({ isOwner, isStudent }: Props) {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const wrongChain = isConnected && chainId !== CHAIN.id;
  const contractLink = addressLink(CONTRACT_ADDRESS);

  return (
    <header className="header">
      <div>
        <h1>🎯 Class Bounty Board</h1>
        <p className="muted">
          Post a task, lock test ETH, let the class vote. No middleman: the smart contract holds the money.{" "}
          {contractLink ? (
            <a href={contractLink} target="_blank" rel="noreferrer">
              Contract {short(CONTRACT_ADDRESS)}
            </a>
          ) : (
            <span>Contract {short(CONTRACT_ADDRESS)}</span>
          )}{" "}
          on {CHAIN.name}
        </p>
      </div>

      <div className="wallet">
        {!isConnected ? (
          <button className="primary" disabled={isPending} onClick={() => connect({ connector: connectors[0] })}>
            {isPending ? "Connecting…" : "Connect MetaMask"}
          </button>
        ) : (
          <>
            <span className="addr">{short(address!)}</span>
            {isOwner && <span className="badge owner">Owner</span>}
            {isStudent ? <span className="badge student">Student</span> : <span className="badge guest">Guest</span>}
            <button onClick={() => disconnect()}>Disconnect</button>
          </>
        )}
      </div>

      {wrongChain && (
        <div className="banner">
          MetaMask is on the wrong network.{" "}
          <button className="primary" onClick={() => switchChain({ chainId: CHAIN.id })}>
            Switch to {CHAIN.name}
          </button>
        </div>
      )}
      {isConnected && !wrongChain && !isStudent && (
        <div className="banner">
          You can post bounties, but to submit and vote the owner must register your address:{" "}
          <code className="copy" onClick={() => navigator.clipboard.writeText(address!)} title="Click to copy">
            {address}
          </code>
        </div>
      )}
    </header>
  );
}
