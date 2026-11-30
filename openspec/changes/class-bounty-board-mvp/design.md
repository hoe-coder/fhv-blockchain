## Context

Anyone can read the board, fund a bounty, or submit an answer. Only instructor-registered wallets can vote. The instructor verifies one voting wallet per student off-chain.

## Goals / Non-Goals

- Demonstrate ETH escrow, eligibility, deadlines, and verifiable settlement.
- Use Solidity and Hardhat with TypeScript. Use React, Vite, and ethers.js for the frontend.
- Keep the demo on a local chain and Sepolia. Defer Kudos and automation.

## Decisions

- Use separate submission and voting deadlines. Submissions close at the first deadline and voting opens at that same timestamp. Voting closes at the second deadline.
- Keep the leading submission current as votes arrive so finalization takes constant work. Resolve a positive-vote tie by submission order, earliest first.
- Let anyone finalize. A bounty with no submissions can finalize at the submission deadline. A bounty with submissions finalizes at the voting deadline. Refund the poster when there are no submissions or no votes.
- Record the settlement as a claimable balance for the recipient. Use checks-effects-interactions for claims, and revert on a failed transfer so the credit is preserved.
- Emit events on funding, submission, registration changes, voting, finalization, and claims. The frontend reads contract state and refreshes affected views after confirmations.

## Risks / Trade-offs

- Public submissions and votes are visible. The UI will explain this before transactions are signed.
- Roster accuracy depends on the instructor. Use current registration when a vote is cast and retain previously accepted votes if a wallet is removed.
- Finalization and claims each require a transaction. The UI will expose both actions when available.
