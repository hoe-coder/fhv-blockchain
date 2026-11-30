import { BrowserProvider, Contract, JsonRpcProvider, ZeroAddress, getAddress } from "ethers";
import type { Eip1193Provider, InterfaceAbi } from "ethers";

export interface Deployment {
  abi: InterfaceAbi;
  address: string;
  chainId: number;
  url: string;
}

export interface Bounty {
  id: number;
  poster: string;
  submissionDeadline: number;
  votingDeadline: number;
  finalized: boolean;
  reward: bigint;
  leadingSubmissionId: number;
  task: string;
  submissions: Submission[];
  hasVoted: boolean;
}

interface Submission {
  id: number;
  author: string;
  answer: string;
  votes: bigint;
}

interface Wallet extends Eip1193Provider {
  on?: (event: string, listener: () => void) => void;
  removeListener?: (event: string, listener: () => void) => void;
}

export function injectedWallet() {
  return (window as Window & { ethereum?: Wallet }).ethereum;
}

export function readClient(deployment: Deployment) {
  const provider = new JsonRpcProvider(deployment.url, undefined, { cacheTimeout: -1 });
  return { provider, board: new Contract(deployment.address, deployment.abi, provider) };
}

export async function readBoard(board: Contract, provider: JsonRpcProvider, account: string) {
  const block = await provider.getBlock("latest");
  if (!block) throw new Error("The local chain returned no block.");
  const options = { blockTag: block.number };
  const [count, instructor, claimable, registered] = await Promise.all([
    board.bountyCount(options),
    board.instructor(options),
    board.claimable(account || ZeroAddress, options),
    board.registeredVoters(account || ZeroAddress, options),
  ]);

  const bounties = await Promise.all(Array.from({ length: Number(count) }, async (_, index): Promise<Bounty> => {
    const id = index + 1;
    const [bounty, hasVoted] = await Promise.all([
      board.bounties(id, options),
      board.hasVoted(id, account || ZeroAddress, options),
    ]);
    const submissions = await Promise.all(
      Array.from({ length: Number(bounty.submissionCount) }, async (_, submissionIndex): Promise<Submission> => {
        const submissionId = submissionIndex + 1;
        const entry = await board.submissions(id, submissionId, options);
        return { id: submissionId, author: entry.author, answer: entry.answer, votes: entry.votes };
      }),
    );
    return {
      id, submissions, hasVoted, poster: bounty.poster, task: bounty.task, reward: bounty.reward,
      submissionDeadline: Number(bounty.submissionDeadline),
      votingDeadline: Number(bounty.votingDeadline),
      finalized: bounty.finalized,
      leadingSubmissionId: Number(bounty.leadingSubmissionId),
    };
  }));

  return { bounties: bounties.reverse(), instructor: String(instructor), claimable: BigInt(claimable), registered: Boolean(registered) };
}

export async function connectedAccount() {
  const wallet = injectedWallet();
  if (!wallet) return "";
  const accounts: string[] = await wallet.request({ method: "eth_accounts" });
  return accounts[0] ? getAddress(accounts[0]) : "";
}

export async function connectWallet(deployment: Deployment) {
  const wallet = injectedWallet();
  if (!wallet) throw new Error("Install a browser wallet such as MetaMask to sign transactions.");
  const chainId = "0x" + deployment.chainId.toString(16);
  try {
    await wallet.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
  } catch (error) {
    if ((error as { code?: number }).code !== 4902) throw error;
    await wallet.request({
      method: "wallet_addEthereumChain",
      params: [{ chainId, chainName: "Hardhat Local", rpcUrls: [deployment.url],
        nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 } }],
    });
    await wallet.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
  }
  await wallet.request({ method: "eth_requestAccounts" });
  return connectedAccount();
}

export async function sendAction(deployment: Deployment, account: string, method: string, args: unknown[]) {
  const wallet = injectedWallet();
  if (!wallet || !account) throw new Error("Connect your wallet first.");
  const provider = new BrowserProvider(wallet);
  try {
    const network = await provider.getNetwork();
    if (network.chainId !== BigInt(deployment.chainId)) throw new Error("Switch your wallet to the local Hardhat network.");
    const signer = await provider.getSigner(account);
    const board = new Contract(deployment.address, deployment.abi, signer);
    const transaction = await board.getFunction(method)(...args);
    await transaction.wait();
  } finally {
    provider.destroy();
  }
}
