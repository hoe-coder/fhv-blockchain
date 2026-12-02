import { useAccount, useConnect, useDisconnect } from "wagmi";
import { CHAIN, CONTRACT_ADDRESS } from "../config";
import { useTheme } from "../theme";
import { addressLink, short } from "../utils";
import { Who } from "./Who";
import { useSound } from "../fx";

interface Props {
  isOwner: boolean;
  isStudent: boolean;
  isV2: boolean;
}

const THEME_ICON = { system: "🖥️", dark: "🌙", light: "☀️" } as const;

export function Header({ isOwner, isStudent, isV2 }: Props) {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { theme, next } = useTheme();
  const sound = useSound();
  const contractLink = addressLink(CONTRACT_ADDRESS);

  return (
    <header className="header">
      <div className="brand">
        <h1>
          <span className="logo" aria-hidden="true">🎯</span> <span className="title-text">Class Bounty Board</span>
        </h1>
        <p className="muted small">
          Post a task, lock test ETH, let the class vote. The smart contract holds the money.{" "}
          {contractLink ? (
            <a href={contractLink} target="_blank" rel="noreferrer">
              Contract {short(CONTRACT_ADDRESS)} ↗
            </a>
          ) : (
            <span>Contract {short(CONTRACT_ADDRESS)}</span>
          )}{" "}
          on {CHAIN.name}
          {!isV2 && <span className="badge guest" title="Deploy the new contract to get refunds, badges and attachments"> v1</span>}
        </p>
      </div>

      <div className="wallet">
        <button className="icon-btn" onClick={sound.toggle} title={sound.on ? "Sound on (click to mute)" : "Sound off (click for game sounds)"} aria-label="Toggle sound">
          {sound.on ? "🔊" : "🔇"}
        </button>
        <button className="icon-btn" onClick={next} title={`Theme: ${theme} (click to change)`} aria-label="Change theme">
          {THEME_ICON[theme]}
        </button>
        {!isConnected ? (
          <button className="primary" disabled={isPending} onClick={() => connect({ connector: connectors[0] })}>
            {isPending ? "Connecting…" : "Connect MetaMask"}
          </button>
        ) : (
          <>
            <span className="wallet-who">
              <Who address={address!} size={26} showAddress />
            </span>
            {isOwner && <span className="badge owner">Owner</span>}
            {isStudent ? <span className="badge student">Student</span> : <span className="badge guest">Guest</span>}
            <button onClick={() => disconnect()}>Disconnect</button>
          </>
        )}
      </div>

      {isConnected && chainId === CHAIN.id && !isStudent && (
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
