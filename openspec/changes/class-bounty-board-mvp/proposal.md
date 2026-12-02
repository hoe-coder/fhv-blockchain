## Why

Build a classroom bounty board that demonstrates how an Ethereum contract can hold a reward and release it according to public rules. The class roster provides voter eligibility, while the contract enforces escrow and settlement.

## What Changes

- Create a public board for tasks funded with test ETH and public answer text or links.
- Add instructor-managed voter registration and one vote per eligible wallet per bounty.
- Add deadline-based finalization, winner claims, and refunds.
- Publish lifecycle events for the frontend and block explorer.

## Capabilities

### New Capabilities

- `bounty-board`: Posting, submissions, voting, settlement, and public activity.

### Modified Capabilities

None.

## Impact

One Solidity contract, a Hardhat test and deployment setup, and a React frontend. The public demo targets Sepolia. Kudos and automated transaction submission are outside the MVP.
