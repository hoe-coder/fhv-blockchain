# Pitch video outline (3–5 minutes)

Record your screen with your own voice. Both team members should speak. Aim for about 4 minutes.

| Time | What to show | What to say (key points) |
|---|---|---|
| 0:00–0:40 | Title slide or the app's header | The problem: small tasks and rewards need a trusted middleman who holds the money and decides fairly (teacher, platform, bank). Our idea: a smart contract is the middleman. |
| 0:40–1:30 | `contracts/BountyBoard.sol` in the editor | The lifecycle post → submit → vote → finalize → claim. Point at the structs, the `onlyOwner` / `onlyStudent` modifiers and the events. Show that `BountyBoard` creates its own `KudosBadge` NFT contract and is the only one allowed to mint (two interacting contracts). |
| 1:30–3:00 | Live demo on Sepolia with two browser profiles / accounts | Account A posts a bounty (2 min submit, 2 min vote) → B submits → C votes → finalize → winner clicks Claim and MetaMask balance goes up. Show the toast pop-ups, the live activity feed, the leaderboard and the new Kudos badge NFT picture. Click a ↗ link to open the transaction on Etherscan and show the event logs. |
| 3:00–3:40 | `npm test` output | 24 tests, including the badge NFT, IPFS attachment rules, early refund and cheating attempts: double voting, self-voting, voting outside the deadline, a malicious contract trying to re-enter `claim()`. |
| 3:40–4:15 | README "Design decisions" | Why registered voters (Sybil attacks), why pull payments, why a tie goes to the earlier submission, refund if no votes, why badges are soulbound, why only the IPFS link is stored on-chain. One limitation and how you would extend it (commit-reveal voting). |
| 4:15–4:30 | Live app link | Invite the class to try it: repo and app links. |

Tips
- Prepare the demo accounts beforehand: all registered as students, all with some Sepolia ETH.
- Use short phases (1–2 minutes) so the whole lifecycle fits into the video. You can cut the waiting time.
- Questions the lecturer might ask: What happens if nobody votes? (refund) Can the owner steal the money? (no, the owner can only manage the student list) Why not send ETH in `finalize()`? (pull payments, one failing receiver can't block others, reentrancy) What is `block.timestamp` and can it be manipulated? (by a few seconds, irrelevant for minute-long phases)

# Live class demo (04.12)

1. Before class: deploy, register your own test accounts, open the app on the projector.
2. Show the app link / QR code, so classmates connect MetaMask and send you their addresses (they can click their address in the yellow banner to copy it).
3. Paste all addresses in **Owner: class list** → one transaction registers everyone.
4. Post a bounty with a fun question and 3-minute phases. Let the class submit and vote, then finalize live.
