# Setup guide for teammates (Windows)

This guide gets the **Class Bounty Board** running on your computer and lets you use it with MetaMask. You don't need any blockchain experience. It takes about 20–30 minutes.

Our contract is **already deployed** on the Sepolia test network, so you do **not** deploy anything. You only run the website on your computer and connect your wallet.

| | |
|---|---|
| Contract address (Sepolia) | `0xfC9c1340b519314B4fBB4feB55c5b9f24D67Cb8b` (version 1; Adeela replaces this after deploying version 2, see `docs/REDEPLOY-V2.md`) |
| Contract on Etherscan | https://sepolia.etherscan.io/address/0xfC9c1340b519314B4fBB4feB55c5b9f24D67Cb8b |
| Code on GitHub | https://github.com/hoe-coder/fhv-blockchain (branch `bounty-board`) |
| Owner (registers students) | Adeela, wallet `0x2F1D5DF25e65B8F3E5F33beD3545EFdf5118669a` |

---

## Part 1: Install the tools (one time)

1. **Node.js**: go to https://nodejs.org and download the **LTS** version (the green button). Run the installer and click Next through everything (keep the defaults).
2. **Git**: go to https://git-scm.com/download/win and install it with the default options.
3. **Check that both work.** Open **PowerShell** (press the Windows key, type `powershell`, press Enter) and type:
   ```powershell
   node -v
   git --version
   ```
   You should see version numbers (for example `v24.x.x`). If you see "not recognized", close PowerShell, open it again, and retry. If it still fails, restart your computer.
4. **MetaMask**: install the browser extension from https://metamask.io (Chrome, Edge, Brave or Firefox). Create a new wallet and **write your secret recovery phrase on paper**. Never share it with anyone, not even with us.

---

## Part 2: Set up MetaMask for Sepolia (one time)

1. Open MetaMask and click the network selector (top left).
2. Turn on **Show test networks** and choose **Sepolia**.
3. Get free test ETH: open the [Google Sepolia faucet](https://cloud.google.com/application/web3/faucet/ethereum/sepolia), sign in with a Google account, paste your MetaMask address (click your account name in MetaMask to copy it) and request ETH.
   Test ETH has no real value. Normal actions (posting, voting) cost only a tiny bit of gas, so 0.05 ETH is plenty.
4. **Send your MetaMask address to Adeela.** Only the owner can register students, and you need to be registered to submit answers and vote.

---

## Part 3: Download the code and run the app

1. In PowerShell, go to a folder where you want the project, for example your Documents:
   ```powershell
   cd $HOME\Documents
   ```
2. Download the code (this is one line):
   ```powershell
   git clone -b bounty-board https://github.com/hoe-coder/fhv-blockchain.git
   ```
   The `-b bounty-board` part is important: our project is on the `bounty-board` branch, not on `main`.
3. Go into the website folder:
   ```powershell
   cd fhv-blockchain\frontend
   ```
4. Install the website's packages (takes 1–2 minutes):
   ```powershell
   npm install
   ```
   You will probably see yellow **"deprecated"** warnings. They are harmless, ignore them.
5. Start the website:
   ```powershell
   npm run dev
   ```
6. Open **http://localhost:5173** in the browser where MetaMask is installed.
7. Keep PowerShell open while you use the site. To stop it later, click into PowerShell and press **Ctrl + C**.

Next time, you only need steps 3, 5 and 6 (go into `fhv-blockchain\frontend`, run `npm run dev`, open the link).

> You don't need to change any settings. The contract address is already in `frontend/src/config.ts`.

---

## Part 4: Use the app

1. Click **Connect MetaMask** and approve in MetaMask. Make sure MetaMask is on **Sepolia**.
2. At first you are a **Guest**. Once Adeela has registered your address, reload the page and you see the **Student** badge.
3. What you can do:
   - **Post** a bounty (right column): title, description, reward in ETH, and how many minutes the submit phase and the vote phase last.
   - **Submit** an answer or a link while the bounty says *Open*. You can also attach a file as an IPFS link (optional).
   - **Vote** for the best answer while it says *Voting*.
   - When it says *Awaiting finalize*, anyone can click **Finalize**. The winner then clicks **Claim to my wallet** to get the ETH, and gets a Kudos badge NFT.
   - If it says *No answers*, anyone can click **Refund the poster**. The poster then claims the ETH back.
   - Every transaction shows a small pop-up in the bottom right corner (waiting → confirmed / failed) with a link to Etherscan.
   - The 🖥️ / 🌙 / ☀️ button at the top switches between automatic, dark and light mode.
4. Rules the contract enforces: you can't submit or vote on your own bounty, you can't vote for your own answer, and each person gets one submission and one vote per bounty.

**Tip for the demo:** phases are time-based. Use **5 minutes** for each phase. 2 minutes was too short to switch between accounts.

---

## Part 5 (optional): Play several classmates with extra MetaMask accounts

To test the whole flow alone you need more than one account, because the poster can't vote on their own bounty.

1. In MetaMask click the account name at the top → **Add account** → **Create a new account**. Make 2 or 3 of them.
2. Send a little test ETH from your first account to each new one (about 0.01 ETH each), or use the faucet for each.
3. Send all the addresses to Adeela so they can be registered as students.
4. Switch accounts in MetaMask to play different people. The flow we tested that works:
   - **Account 1** posts a bounty (5 min submit, 5 min vote).
   - **Account 2** submits an answer.
   - When voting starts, **Account 3** votes for Account 2's answer.
   - After the vote deadline, anyone clicks **Finalize**.
   - Switch to **Account 2** (the winner) and click **Claim to my wallet**.

After switching accounts in MetaMask, reload the page if the badge or buttons don't update.

---

## Part 6 (optional): Run the contract tests

The project has 24 automated tests for the smart contract. From the project folder (not `frontend`):

```powershell
cd $HOME\Documents\fhv-blockchain
npm install
npm test
```

All 24 should show a green check mark. This runs on a local test blockchain, so it costs nothing.

---

## Known quirks (these are normal)

| What you see | What to do |
|---|---|
| Yellow `npm WARN deprecated` messages | Harmless, ignore them. |
| "Request exceeds defined limit" when clicking Finalize | A temporary problem with the free network connection. Wait a few seconds and click again. |
| The **Live activity** panel says "Loading…" for a while | It reads the contract's history in small pieces from free Sepolia servers. Give it 10–30 seconds. All events are also on Etherscan under the contract's **Events** tab. |
| A small grey **v1** tag next to the contract address | The site is still connected to the first contract version. Refunds-without-waiting, Kudos badges and attachments appear once Adeela deploys version 2. |
| Etherscan shows "Redeem Delegations" instead of our function name | That comes from MetaMask's "smart account" feature. The transaction still went to our contract. |
| Buttons say you are not a student | Adeela hasn't registered that address yet, or you're on a different MetaMask account. Check which account is selected. |
| `npm` or `node` "is not recognized" | Close and reopen PowerShell, or restart your PC after installing Node.js. |

---

## What's left for the submission (deadline 2 December)

0. **Adeela:** deploy contract version 2 and update the address (step-by-step guide: `docs/REDEPLOY-V2.md`).
1. **Your name** in the "Team" row at the top of `README.md`.
2. The **"How AI was used"** section in `README.md` (section 6). Write it in our own words.
3. A **3–5 minute video**. The script is in `docs/PITCH.md`.

Questions? Message Adeela.
