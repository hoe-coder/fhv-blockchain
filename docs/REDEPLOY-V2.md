# Upgrade to version 2 (Adeela, step by step)

Version 2 adds: refund right away when nobody answered, Kudos badge NFTs for winners, and IPFS file attachments on answers. The website changes (dark mode, pop-ups, dashboard, Etherscan links, fixed Live activity, avatars) work with **both** the old and the new contract.

A smart contract can't be changed after deployment, so version 2 is a **new contract with a new address**. The old bounties stay on the old contract, and the student list starts empty again (you re-register everyone with one transaction).

Takes about 15 minutes. Do the steps in this order.

---

## Step 1: Copy the new files into your project folder

1. Download `bounty-board-v2.zip` from the project and unzip it into your **Downloads** folder. You get a folder `Downloads\bounty-board-v2\bounty-board`.
2. Open **cmd** (Windows key, type `cmd`, Enter) and go to your project folder (the one you pushed to GitHub from):
   ```
   cd "%USERPROFILE%\Documents\FHV SEM\BlockChain\class-bounty-board"
   git checkout bounty-board
   git status
   ```
   `git status` should say "nothing to commit". If not, commit your changes first (step 5) so nothing gets lost.
3. Copy the new files over the old ones (one line; `node_modules` and `.git` are skipped):
   ```
   robocopy "%USERPROFILE%\Downloads\bounty-board-v2\bounty-board" . /E /XD node_modules .git
   ```
   robocopy prints a summary table. That's normal. Then delete the one file version 2 no longer uses (otherwise the GitHub Pages build fails):
   ```
   del frontend\src\components\TxNotice.tsx
   ```
4. **If you had already written** the "How AI was used" section or your teammate's name in `README.md`, check they are still there:
   ```
   git diff README.md
   ```
   Lines in red are old lines that were replaced. Copy your own text back into `README.md` if needed.

## Step 2: Deploy the new contract with Remix

1. Open https://remix.ethereum.org. In the file explorer, open your old `BountyBoard.sol` (or create a new file with that name), select everything and **replace it** with the content of `contracts\BountyBoard.sol` from your project folder (open it with Notepad or VS Code, Ctrl+A, Ctrl+C).
2. **Solidity compiler** tab (2nd icon): compiler **0.8.34**, click **Advanced Configurations**: EVM version **paris**, **Enable optimization** ticked, runs **200**. Click **Compile BountyBoard.sol**. You should see a green check.
3. **Deploy & run transactions** tab (3rd icon):
   - Environment: **Injected Provider - MetaMask**. MetaMask must be on **Sepolia** and on your **owner account** (`0x2F1D…669a`).
   - **Contract** dropdown: choose **BountyBoard - BountyBoard.sol**. (The file also has `KudosBadge` and `Base64`. Don't deploy those; BountyBoard creates the badge contract by itself.)
   - Click **Deploy** and confirm in MetaMask. The deployment costs a bit more gas than last time because it creates two contracts.
4. Under **Deployed Contracts**, click the copy icon next to `BOUNTYBOARD AT 0x…`. That is your **new contract address**. Paste it into a Notepad file so you don't lose it.
5. Optional, for a complete Live activity history: open `https://sepolia.etherscan.io/address/<new address>`, click the transaction in the **Transactions** list (the "Contract Creation" one), and note the **Block** number (for example `9876543`).

## Step 3: Put the new address into the project

Open these files in VS Code or Notepad and replace the old address `0xfC9c1340b519314B4fBB4feB55c5b9f24D67Cb8b` with the new one:

| File | What to change |
|---|---|
| `frontend\src\config.ts` | `const DEPLOYED_ADDRESS = "0x<new address>";` and, if you noted it, `const DEPLOY_BLOCK = <block number>;` |
| `README.md` | the **Contract (Sepolia)** row at the top (address and Etherscan link) |
| `SETUP.md` | the **Contract address** and **Contract on Etherscan** rows at the top |

Tip: in VS Code, **Ctrl+Shift+H** (Replace in files) replaces the old address in all files at once.

## Step 4: Test it locally

```
cd frontend
npm install
npm run dev
```
Open http://localhost:5173, connect MetaMask (owner account). The small grey **v1** tag next to the contract address is gone. In **Owner: class list**, paste the students' addresses again and click **Register**.

Quick test with your test accounts: post a bounty (2 min / 2 min) → answer with another account → vote with a third → Finalize → the winner claims and a **Kudos badges** card with the NFT picture appears. Post a second bounty and let nobody answer: after the submit time it says **No answers** and the **Refund the poster** button appears.

Press **Ctrl + C** in cmd to stop the site, then go back to the project folder:
```
cd ..
```

## Step 5: Commit and push to GitHub

From the project folder (not `frontend`):
```
git add -A
git commit -m "Version 2: early refund, Kudos badge NFT, IPFS attachments, new UI"
git push origin bounty-board
```
Check on https://github.com/hoe-coder/fhv-blockchain/tree/bounty-board that the new files are there.

`.env` and `node_modules` are in `.gitignore`, so no secrets or huge folders get pushed.

## Optional: verify the source on Etherscan

In Remix, open the **Plugin manager** (plug icon), activate **Contract Verification - Etherscan**, enter a free Etherscan API key, pick BountyBoard and the new address, click **Verify**. Then classmates can read the code and use the Read/Write tabs on Etherscan.
