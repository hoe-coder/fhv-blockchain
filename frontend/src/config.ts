import { http, createConfig } from "wagmi";
import { hardhat, sepolia } from "wagmi/chains";
import { injected } from "wagmi/connectors";
import type { Address } from "viem";

// ---------------------------------------------------------------
// 1) After deploying, put your contract address here
//    (or set VITE_CONTRACT_ADDRESS in frontend/.env.local).
// ---------------------------------------------------------------
const DEPLOYED_ADDRESS = "0xfC9c1340b519314B4fBB4feB55c5b9f24D67Cb8b";

export const CONTRACT_ADDRESS = (import.meta.env.VITE_CONTRACT_ADDRESS || DEPLOYED_ADDRESS) as Address;

// "sepolia" for the class demo, "hardhat" to test against `npx hardhat node`.
export const CHAIN = import.meta.env.VITE_CHAIN === "hardhat" ? hardhat : sepolia;

export const EXPLORER = CHAIN.id === sepolia.id ? "https://sepolia.etherscan.io" : undefined;

export const wagmiConfig = createConfig({
  chains: [CHAIN],
  connectors: [injected()], // MetaMask (or any browser wallet)
  transports: {
    [sepolia.id]: http(import.meta.env.VITE_SEPOLIA_RPC_URL || undefined),
    [hardhat.id]: http("http://127.0.0.1:8545"),
  } as const,
  pollingInterval: 4_000,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
