import { useAccount, useSwitchChain } from "wagmi";
import { CHAIN } from "../config";
import { niceError } from "../utils";

/** Big sticky banner when MetaMask is on another network, with a one-click switch. */
export function NetworkBanner() {
  const { isConnected, chainId } = useAccount();
  const { switchChain, isPending, error } = useSwitchChain();
  if (!isConnected || chainId === CHAIN.id) return null;
  return (
    <div className="network-banner" role="alert">
      <span>
        ⚠️ Your wallet is on the wrong network. This app runs on <b>{CHAIN.name}</b>, so buttons are disabled.
      </span>
      <button className="primary" disabled={isPending} onClick={() => switchChain({ chainId: CHAIN.id })}>
        {isPending ? "Check MetaMask…" : `Switch to ${CHAIN.name}`}
      </button>
      {error && <span className="small">Could not switch: {niceError(error)}. Pick {CHAIN.name} in MetaMask by hand.</span>}
    </div>
  );
}
