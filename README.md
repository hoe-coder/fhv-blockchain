# Class Bounty Board

A local Ethereum demo with a Solidity escrow contract and a React frontend.

## Run locally

Use Node.js 22.20 or later and a Solidity compiler on your PATH. The project was verified with solc 0.8.39.

1. Run `npm ci`.
2. Run `npm run chain` and leave it running. Hardhat serves the chain on `http://127.0.0.1:8545`.
3. In another terminal, run `npm run deploy:local` and then `npm run dev`. Open the URL printed by Vite.
4. In MetaMask, import local accounts using the development keys printed by Hardhat. Use those keys only on the local test chain. Connect the wallet to the app.

The first Hardhat account is the instructor. Use it to register a voting wallet. With a different account, post an ETH-funded task. Use other accounts to submit and vote. Once the deadlines pass, finalize the bounty and switch to the recipient to claim the ETH.

If you restart the chain, redeploy the contract before reloading the board. The deployment script writes the address and ABI to `public/deployment.json`.

## Verify

- `npm test` runs the contract lifecycle test on an in-process Hardhat chain.
- `npm run build` type-checks and bundles the frontend. Deploy locally first to include the deployment configuration in the build.
