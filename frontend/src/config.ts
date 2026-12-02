import { createConfig, fallback, http } from "wagmi";
import { hardhat, sepolia } from "wagmi/chains";
import { injected } from "wagmi/connectors";
import type { Address } from "viem";

// ---------------------------------------------------------------
// 1) After deploying, put your contract address here
//    (or set VITE_CONTRACT_ADDRESS in frontend/.env.local).
// ---------------------------------------------------------------
const DEPLOYED_ADDRESS = "0x8F8C44477f81A32a7A2Ee2a32A6c89b41f31D42e";

// ---------------------------------------------------------------
// 2) Optional but recommended: the block number the contract was deployed in.
//    Etherscan > your contract > "Contract Creator" > click the transaction > "Block".
//    The Live activity feed then loads the full history from that block on.
//    Leave 0 if you don't know it: the app then loads roughly the last 2 weeks.
// ---------------------------------------------------------------
const DEPLOY_BLOCK = 0;

export const CONTRACT_ADDRESS = (import.meta.env.VITE_CONTRACT_ADDRESS || DEPLOYED_ADDRESS) as Address;
export const START_BLOCK = BigInt(import.meta.env.VITE_DEPLOY_BLOCK || DEPLOY_BLOCK);

// "sepolia" for the class demo, "hardhat" to test against `npx hardhat node`.
export const CHAIN = import.meta.env.VITE_CHAIN === "hardhat" ? hardhat : sepolia;

export const EXPLORER = CHAIN.id === sepolia.id ? "https://sepolia.etherscan.io" : undefined;

// Several free Sepolia connections: if one is down or refuses a request, the next one is tried.
const sepoliaRpcs = [
  import.meta.env.VITE_SEPOLIA_RPC_URL, // your own (e.g. Infura), if set in .env.local
  "https://ethereum-sepolia-rpc.publicnode.com",
  "https://sepolia.drpc.org",
].filter(Boolean) as string[];

export const wagmiConfig = createConfig({
  chains: [CHAIN],
  connectors: [injected()], // MetaMask (or any browser wallet)
  transports: {
    [sepolia.id]: fallback([...sepoliaRpcs.map((url) => http(url)), http()]),
    [hardhat.id]: http("http://127.0.0.1:8545"),
  } as const,
  pollingInterval: 4_000,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
