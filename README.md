# 🎯 Class Bounty Board

A decentralized bounty board for our class. Anyone can post a small task (for example "Explain a Merkle tree in 3 sentences") and lock **Sepolia test ETH** as the reward. Registered classmates submit answers, then vote for the best one. When voting ends, the smart contract pays the winner.

**No middleman holds the money.** Normally you would need a trusted person or platform (a teacher, Fiverr, a bank) to keep the reward and decide fairly who gets it. Here the contract is the escrow, and the rules (deadlines, one vote per person, no self-voting) are enforced by code that everyone can read.

| | |
|---|---|
| **Live app** | `https://<your-github-user>.github.io/<repo-name>/` ← _fill in after section 4d_ |
| **Contract (Sepolia)** | `0xfC9c1340b519314B4fBB4feB55c5b9f24D67Cb8b` ← _fill in after deploying_ ([Etherscan](https://sepolia.etherscan.io/address/0xfC9c1340b519314B4fBB4feB55c5b9f24D67Cb8b)) |
| **ABI** | [`abi/BountyBoard.json`](abi/BountyBoard.json) |
| **Pitch video** | _link to the 3–5 min video_ |
| **Team** | Adeela Mir, _teammate_ |

![The bounty board after a finished bounty](docs/screenshots/winner.png)

---

## 1. What it does

```
 POST                 SUBMIT                  VOTE                   FINALIZE            CLAIM
 poster locks ETH ──▶ students send answers ─▶ students vote ───────▶ anyone closes it ─▶ winner withdraws ETH
                      (until submit deadline)  (until voting deadline)  most votes wins     (pull payment)
                                                                        no votes → refund
```

| Rule | Enforced by |
|---|---|
| Only the owner (deployer) can register or remove students | `onlyOwner` modifier |
| Only registered students can submit and vote (stops fake accounts / Sybil voting) | `onlyStudent` modifier |
| One submission and one vote per student per bounty | `hasSubmitted` / `hasVoted` mappings |
| The poster cannot submit or vote on their own bounty | `require(msg.sender != b.poster)` |
| Nobody can vote for their own submission | `require(s.submitter != msg.sender)` |
| Submit only before the submission deadline, vote only in the voting window | `block.timestamp` checks |
| Most votes wins. A tie goes to the earlier submission | `_leadingSubmission()` |
| No submissions **or** no votes → the poster gets the reward back | `finalize()` |
| The poster can cancel (refund) only while nobody has submitted | `cancelBounty()` |
| Winners get on-chain **kudos** (a simple win counter, not a token) | `kudos` mapping |

Every action emits an **event** (`BountyPosted`, `SubmissionAdded`, `VoteCast`, `BountyFinalized`, `BountyRefunded`, `Claimed`, `StudentRegistered`, `StudentRemoved`). The frontend reads them to show a live activity feed, and they are visible on Etherscan under "Events".

### Roles

| Role | Who | Can do |
|---|---|---|
| Owner | The address that deployed the contract | Register / remove students (and everything a student can do) |
| Student | Registered addresses | Post, submit, vote, finalize, claim |
| Guest | Any other address | Post a bounty (sponsor a task), finalize, claim refunds |

---

## 2. How to use it (for classmates)

1. Install [MetaMask](https://metamask.io), switch to the **Sepolia** test network and get free test ETH from a faucet (e.g. [Google Cloud faucet](https://cloud.google.com/application/web3/faucet/ethereum/sepolia)).
2. Open the **live app** link above and click **Connect MetaMask**.
3. You start as a **Guest**. Click your address in the yellow banner to copy it and send it to the owner, who registers you. After that you see the **Student** badge.
4. **Post** a bounty in the right column: title, description, reward and how many minutes the submit and vote phases last (use 2–5 minutes for a live demo).
5. **Submit** an answer or a link while the bounty says _Submissions open_.
6. **Vote** for the best answer while it says _Voting_.
7. When it says _Ready to finalize_, anyone clicks **Finalize**. The winner then sees **Claim to my wallet**.

### Without the frontend (Etherscan or console)

On the contract's Etherscan page (after verifying, see section 4b) use **Contract → Write Contract → Connect to Web3**:

| Function | Arguments | Notes |
|---|---|---|
| `postBounty(title, description, submissionDuration, votingDuration)` | durations in **seconds** (60 – 2,592,000) | put the reward in the `payableAmount` field (in ETH) |
| `submit(bountyId, content)` | `0`, `"https://gist..."` | |
| `vote(bountyId, submissionId)` | `0`, `1` | submission ids start at 0 |
| `finalize(bountyId)` | `0` | after the voting deadline |
| `claim()` | – | withdraws your winnings / refunds |
| `cancelBounty(bountyId)` | `0` | poster only, before any submission |
| `registerStudents(address[])` | `["0xabc...","0xdef..."]` | owner only |

Read functions: `bountyCount()`, `getBounty(id)`, `getSubmissions(id)`, `isStudent(addr)`, `kudos(addr)`, `pendingWithdrawals(addr)`, `hasVoted(id, addr)`.

---

## 3. Project structure

```
contracts/BountyBoard.sol             the smart contract (the whole dApp logic)
contracts/test/ReentrancyAttacker.sol test-only attacker used to prove claim() is safe
test/BountyBoard.ts                   17 tests: lifecycle + cheating attempts with several accounts
ignition/modules/BountyBoard.ts       Hardhat Ignition deployment module
scripts/export-abi.ts                 copies the ABI to abi/ and the frontend
abi/BountyBoard.json                  the ABI (for anyone who wants to interact without our code)
frontend/                             React + Vite + TypeScript + wagmi/viem web app
.github/workflows/pages.yml           publishes the frontend on GitHub Pages
```

Tech stack:

| Layer | Tool | What it does |
|---|---|---|
| Smart contract | Solidity 0.8.34 | Holds the ETH, enforces deadlines and voting rules, decides the winner |
| Development and testing | Hardhat 3 + TypeScript + ethers + mocha/chai | Local blockchain, tests with many accounts, deployment with Ignition |
| Frontend | React + Vite + TypeScript | Bounty board, submissions, voting, leaderboard, live activity |
| Wallet and contract access | wagmi + viem + MetaMask | Connects wallets, reads state, sends signed transactions, reads events |
| Public demo | Sepolia + Sepolia Etherscan | Classmates use test ETH and can inspect every transaction and event |

---

## 4. Run, test and deploy it yourself

Requirements: Node.js 22+, MetaMask, a free [Infura](https://app.infura.io) key, some Sepolia test ETH.

```bash
npm install          # contract tools
npm test             # compiles and runs the 17 tests
```

### 4a. Try everything locally first (optional)

```bash
npm run node                        # terminal 1: local blockchain with 20 funded accounts
npm run deploy:local                # terminal 2: deploys, prints the address
cd frontend && npm install
VITE_CHAIN=hardhat VITE_CONTRACT_ADDRESS=<address from above> npm run dev
```
In MetaMask add the network `http://127.0.0.1:8545` (chain id 31337) and import one of the printed test private keys.

### 4b. Deploy to Sepolia (option A: Hardhat, the way we did it in class)

1. Copy `.env.example` to `.env` and fill in `PRIVATE_KEY` (a **test-only** MetaMask account) and `INFURA_API_KEY`.
   `.env` is in `.gitignore`, so it is never committed. Never paste the key anywhere else.
2. Deploy:
   ```bash
   npm run deploy:sepolia
   ```
   Confirm with `y`. It prints `BountyBoardModule#BountyBoard - 0x...`. That is the **contract address**.
   The deployment record is saved in `ignition/deployments/chain-11155111/` (commit this folder; it contains the address and ABI, no secrets).
3. Optional but recommended: put an Etherscan API key in `.env` and run `npm run verify`. Then everyone can read the source code and use the Read/Write tabs on Etherscan.

### 4c. Deploy to Sepolia (option B: Remix + MetaMask, no private key in any file)

1. Open [remix.ethereum.org](https://remix.ethereum.org), create `BountyBoard.sol` and paste the contract.
2. **Solidity compiler** tab: version `0.8.34`, Advanced → EVM version `paris`, optimization on (200). Compile.
3. **Deploy & run** tab: Environment **Injected Provider – MetaMask** (MetaMask on Sepolia), contract `BountyBoard`, click **Deploy**, confirm in MetaMask.
4. Copy the address under "Deployed Contracts".

### 4d. Connect the frontend and publish it

1. Put the address in `frontend/src/config.ts` (`DEPLOYED_ADDRESS = "0x..."`) and in the table at the top of this README.
2. Run the app locally: `cd frontend && npm install && npm run dev`, open the printed link.
3. Connected with the deployer account, you see the **Owner** badge and the **Owner: class list** panel. Paste classmates' addresses there to register them.
4. Publish on GitHub Pages: push to GitHub, then in the repo go to **Settings → Pages → Source: GitHub Actions**. The workflow in `.github/workflows/pages.yml` builds and publishes the site on every push to `main`. The URL appears in the **Actions** tab.

If you change the contract: `npm run build && npm run export-abi`, redeploy, and update the address.

---

## 5. Design decisions

- **Escrow in the contract instead of a trusted person.** The reward is locked when the bounty is posted. The poster cannot take it back once someone has submitted, so students know their work will be paid if they win.
- **Registered voters (owner-managed allowlist).** Anyone can create unlimited MetaMask accounts, so open voting could be won with fake accounts (a Sybil attack). A class has a known member list, so the owner registers real students. Trade-off: this adds one trusted role, but the owner can only manage the list. The owner cannot move money or change votes.
- **Pull payments (`claim()`) instead of sending ETH in `finalize()`.** `finalize()` only records who is owed what. Each person withdraws their own ETH. One failing transfer can't block the whole bounty, and it's the pattern recommended for safe ETH transfers.
- **Reentrancy protection.** `claim()` sets the balance to 0 *before* sending ETH (checks-effects-interactions) and also has a `nonReentrant` lock. A test with a malicious contract proves a re-entering attacker can't drain funds.
- **Time-based phases.** Deadlines use `block.timestamp`. Validators can shift it by a few seconds, which doesn't matter for phases that last minutes or days. The minimum phase length is 60 seconds and the maximum is 30 days, so no bounty can be locked forever.
- **Fair, cheap tie-break.** Most votes wins and a tie goes to the earliest submission. That's deterministic and needs no randomness (true on-chain randomness is hard). No votes at all → refund, because nobody judged the answers.
- **Kudos as a counter, not a token.** A simple `mapping(address => uint256)` keeps reputation visible without the extra complexity of an ERC-20 or NFT contract.
- **Length limits on strings** (title ≤ 100, description ≤ 1000, answer ≤ 500 characters) keep gas costs predictable. Longer answers go in a link (gist, repo, document).
- **No external libraries in the contract.** Everything, including the reentrancy lock, is written out in one file so every line can be explained.
- **Events for the frontend.** The UI polls recent events every few seconds, so all classmates see posts, votes and wins appear live without a central server or database.

### Limitations / possible extensions

- Votes are public while voting runs (others can see the current leader). A commit-reveal scheme would hide votes until the end.
- The owner is a single address. A multisig or a vote among students could manage the class list instead.
- Answers are stored on-chain as short text or links. Larger content could live on IPFS.

---

## 6. How AI was used

_Write this in your own words._ For example: which parts you got help with from an AI assistant (e.g. first draft of the contract, tests or frontend), what you checked, changed and decided yourselves, and how you made sure you can explain every line.

---

## 7. License

MIT
