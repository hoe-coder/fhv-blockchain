# 🎯 Class Bounty Board

A decentralized bounty board for our class. Anyone can post a small task (for example "Explain a Merkle tree in 3 sentences") and lock **Sepolia test ETH** as the reward. Registered classmates submit answers, then vote for the best one. When voting ends, the smart contract pays the winner.

**No middleman holds the money.** Normally you would need a trusted person or platform (a teacher, Fiverr, a bank) to keep the reward and decide fairly who gets it. Here the contract is the escrow, and the rules (deadlines, one vote per person, no self-voting) are enforced by code that everyone can read.

| | |
|---|---|
| **Live app** | <a href="https://fhv-blockchain.vercel.app/">`https://fhv-blockchain.vercel.app/`</a>  |
| **Contract (Sepolia)** | `0x8F8C44477f81A32a7A2Ee2a32A6c89b41f31D42e` ([Etherscan](https://sepolia.etherscan.io/address/0x8F8C44477f81A32a7A2Ee2a32A6c89b41f31D42e)) |
| **ABI** | [`abi/BountyBoard.json`](abi/BountyBoard.json), [`abi/KudosBadge.json`](abi/KudosBadge.json) |
| **Pitch video** | _<a href="video.mp4">Video URI</a>_ |
| **Team** | Adeela Shaheen Mir, ÖNER Hüseyin |

![The bounty board in game mode (local test with 7 accounts)](docs/screenshots/game-desktop-light.png)

| Win celebration | Phone, dark mode |
|---|---|
| ![Win celebration](docs/screenshots/game-win-celebration.png) | ![Phone, dark mode](docs/screenshots/game-phone-dark.png) |

---

## 1. What it does

```
 POST                 SUBMIT                  VOTE                   FINALIZE            CLAIM
 poster locks ETH ──▶ students send answers ─▶ students vote ───────▶ anyone closes it ─▶ winner withdraws ETH
                      (+ optional IPFS file)   (until voting deadline)  most votes wins     (pull payment)
                      (until submit deadline)                           + Kudos badge NFT
                      no answers at all ─────────────────────────────▶ refund right away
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
| Nobody answered by the submission deadline → anyone can refund the poster right away (no need to wait for the voting phase) | `refundNoAnswers()` |
| An answer can carry one optional file link, which must be an `ipfs://` link (max 200 chars) | `submit(..., attachment)` |
| The poster can cancel (refund) only while nobody has submitted | `cancelBounty()` |
| Winners get on-chain **kudos** (win counter) **and a soulbound Kudos badge NFT** (ERC-721, can't be transferred). Tier: 1–2 wins Bronze, 3–4 Silver, 5+ Gold | `kudos` mapping + `KudosBadge` contract |

Every action emits an **event** (`BountyPosted`, `SubmissionAdded`, `VoteCast`, `BountyFinalized`, `BountyRefunded`, `KudosAwarded`, `Claimed`, `StudentRegistered`, `StudentRemoved`). The frontend reads them to show a live activity feed, and they are visible on Etherscan under "Events".

### Two contracts working together

`BountyBoard` creates its own `KudosBadge` NFT contract in its constructor (`new KudosBadge()`), so it is the **only** address allowed to mint badges. When `finalize()` picks a winner it calls `kudosBadge.mint(winner, bountyId, wins)`. The badge's picture (SVG) and metadata (JSON) are generated on-chain in `tokenURI()`, so they need no server and show up on Etherscan's NFT page. All transfer and approve functions revert ("soulbound"), so reputation can't be bought.

### What the website shows

- Dashboard cards: total ETH paid to helpers, open bounties, ETH locked in escrow, top helper
- Each bounty has a status badge (Open / Voting / No answers / Awaiting finalize / Closed) and a live countdown
- Etherscan links for every bounty (post), every answer, every payout/refund, every Kudos badge and the live feed
- Live activity feed of all contract events (loaded in small block ranges, so free RPCs don't refuse it)
- Leaderboard with Bronze/Silver/Gold tiers and a gallery of the newest Kudos badge NFTs (pictures read straight from the contract)
- Answer form with an optional IPFS attachment (paste a CID, an `ipfs://` link or a gateway link)
- Pop-up notifications for each transaction: waiting for MetaMask → sent → confirmed / failed
- **Class list:** a live list of every registered student with nickname, avatar and address (built from the `StudentRegistered` / `StudentRemoved` events), with the owner marked as teacher
- **Game mode:** XP and levels (Rookie → Legend), player cards with a trophy shelf of Kudos NFTs, daily quests and achievements, a 🥇🥈🥉 leaderboard podium, countdown rings, a side-by-side "VS" voting view, and confetti / flying coins / +1 pops for wins, rewards and votes. It is frontend only: XP and quests are calculated from the contract's events, so they cost no gas and need no contract change. See [`docs/GAME-MODE.md`](docs/GAME-MODE.md)
- Light/dark mode (🖥️/🌙/☀️ button), phone-friendly layout, a "switch to Sepolia" banner on the wrong network
- Every wallet gets a friendly nickname and pixel avatar worked out from its address (e.g. "Happy Orca")
- Works with both contract versions: it detects `version()` and hides the v2-only features on the first deployment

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
5. **Submit** an answer or a link while the bounty says _Open_. Optionally attach a file: upload it to IPFS (for example with a free [Pinata](https://pinata.cloud) account or IPFS Desktop) and paste its CID or link.
6. **Vote** for the best answer while it says _Voting_.
7. When it says _Awaiting finalize_, anyone clicks **Finalize**. The winner then sees **Claim to my wallet** and gets a Kudos badge NFT.
8. If it says _No answers_, anyone can click **Refund the poster**; the poster then claims the ETH back.

### Without the frontend (Etherscan or console)

On the contract's Etherscan page (after verifying, see section 4b) use **Contract → Write Contract → Connect to Web3**:

| Function | Arguments | Notes |
|---|---|---|
| `postBounty(title, description, submissionDuration, votingDuration)` | durations in **seconds** (60 – 2,592,000) | put the reward in the `payableAmount` field (in ETH) |
| `submit(bountyId, content, attachment)` | `0`, `"https://gist..."`, `""` | attachment: `""` or `"ipfs://<CID>"` |
| `vote(bountyId, submissionId)` | `0`, `1` | submission ids start at 0 |
| `finalize(bountyId)` | `0` | after the voting deadline |
| `refundNoAnswers(bountyId)` | `0` | anyone, after the submission deadline, if nobody answered |
| `claim()` | – | withdraws your winnings / refunds |
| `cancelBounty(bountyId)` | `0` | poster only, before any submission |
| `registerStudents(address[])` | `["0xabc...","0xdef..."]` | owner only |

Read functions: `bountyCount()`, `getBounty(id)`, `getSubmissions(id)`, `isStudent(addr)`, `kudos(addr)`, `pendingWithdrawals(addr)`, `hasVoted(id, addr)`, `version()`, `kudosBadge()` (address of the NFT contract).

On the **KudosBadge** contract: `ownerOf(tokenId)`, `balanceOf(addr)`, `tokenURI(tokenId)`, `tier(tokenId)`, `bountyOf(tokenId)`, `totalSupply()`.

---

## 3. Project structure

```
contracts/BountyBoard.sol             the smart contracts: BountyBoard (main logic) + KudosBadge (NFT) + Base64 helper
contracts/test/ReentrancyAttacker.sol test-only attacker used to prove claim() is safe
test/BountyBoard.ts                   24 tests: lifecycle + cheating attempts with several accounts
ignition/modules/BountyBoard.ts       Hardhat Ignition deployment module
scripts/export-abi.ts                 copies the ABI to abi/ and the frontend
abi/BountyBoard.json, KudosBadge.json the ABIs (for anyone who wants to interact without our code)
frontend/                             React + Vite + TypeScript + wagmi/viem web app
.github/workflows/pages.yml           publishes the frontend on GitHub Pages
docs/REDEPLOY-V2.md                   step-by-step: deploy version 2 with Remix and update the address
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
npm test             # compiles and runs the 24 tests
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

1. Open [remix.ethereum.org](https://remix.ethereum.org), create `BountyBoard.sol` and paste the whole file `contracts/BountyBoard.sol`.
2. **Solidity compiler** tab: version `0.8.34`, Advanced → EVM version `paris`, optimization on (200). Compile.
3. **Deploy & run** tab: Environment **Injected Provider – MetaMask** (MetaMask on Sepolia). In the **Contract** dropdown pick **`BountyBoard`** (the file also contains `KudosBadge` and `Base64`; don't deploy those, BountyBoard creates the badge contract itself). Click **Deploy**, confirm in MetaMask.
4. Copy the address under "Deployed Contracts". The badge contract's address can be read with the `kudosBadge` button there.

### 4d. Connect the frontend and publish it

1. Put the address in `frontend/src/config.ts` (`DEPLOYED_ADDRESS = "0x..."`) and in the table at the top of this README. Optional: also put the deploy block number in `DEPLOY_BLOCK` (Etherscan → the contract's creation transaction → "Block"), so the activity feed loads the complete history.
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
- **Kudos badge as a soulbound NFT.** Each win mints an ERC-721 badge that can't be transferred, because reputation that can be bought means nothing. We wrote a minimal ERC-721 ourselves (no OpenZeppelin) so every line can be explained, and generate the picture on-chain so it can never disappear. The `kudos` counter stays as a cheap way to read the number of wins.
- **Refund without waiting.** If nobody answered by the submission deadline, the voting phase is pointless, so `refundNoAnswers()` lets anyone release the money back to the poster right away.
- **Files on IPFS, only the link on-chain.** Storing a file on Ethereum costs a lot of gas. IPFS addresses a file by the hash of its content (the CID), so the short `ipfs://` link stored on-chain proves exactly which file was submitted, and nobody can swap it later. The contract only accepts `ipfs://` links for attachments.
- **Reading events in small block ranges.** Free Sepolia RPCs refuse `eth_getLogs` over many blocks. The frontend asks in chunks of 10,000 blocks and splits a chunk in half whenever the RPC refuses it, and it uses several free RPCs as fallbacks.
- **Length limits on strings** (title ≤ 100, description ≤ 1000, answer ≤ 500 characters) keep gas costs predictable. Longer answers go in a link (gist, repo, document).
- **No external libraries in the contract.** Everything, including the reentrancy lock, is written out in one file so every line can be explained.
- **Events for the frontend.** The UI polls recent events every few seconds, so all classmates see posts, votes and wins appear live without a central server or database.

### Video

<a href="video.mp4">Video URL : Explanation Video</a>

### Limitations / possible extensions

- Votes are public while voting runs (others can see the current leader). A commit-reveal scheme would hide votes until the end.
- The owner is a single address. A multisig or a vote among students could manage the class list instead.
- IPFS files stay online only while someone "pins" them (e.g. a free Pinata account). The link on-chain stays, the file may not.

---

## 6. How AI was used

We used Claude (an AI assistant) as a support tool, mainly to explain concepts (escrow, reentrancy, soulbound NFTs), help debug errors during deployment, and suggest code for parts of the frontend and contract.

We designed the project ourselves: the idea, the rules (roles, refunds, voting), and the tech stack. We reviewed and adjusted the code, deployed the contract on Sepolia, tested the full flow with several MetaMask accounts, and checked the transactions on Etherscan. We understand and can explain every part of the code.

---

## 7. License

MIT
