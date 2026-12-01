import "dotenv/config"; // loads PRIVATE_KEY and INFURA_API_KEY from the .env file
import hardhatToolboxMochaEthersPlugin from "@nomicfoundation/hardhat-toolbox-mocha-ethers";
import { configVariable, defineConfig } from "hardhat/config";

// "paris" bytecode runs everywhere we deploy to: Hardhat, Ganache and Sepolia.
const compiler = {
  version: "0.8.34",
  settings: { evmVersion: "paris", optimizer: { enabled: true, runs: 200 } },
};

export default defineConfig({
  plugins: [hardhatToolboxMochaEthersPlugin],
  solidity: {
    profiles: {
      default: compiler,
      production: compiler,
    },
  },
  networks: {
    localhost: {
      type: "http",
      chainType: "l1",
      url: "http://127.0.0.1:8545",
    },
    sepolia: {
      type: "http",
      chainType: "l1",
      // {variable} is replaced by INFURA_API_KEY from your .env file.
      url: configVariable("INFURA_API_KEY", "https://sepolia.infura.io/v3/{variable}"),
      // The account that signs and pays for the deployment (a TEST account!).
      accounts: [configVariable("PRIVATE_KEY")],
    },
  },
  // Optional: lets "npm run verify" publish the source code on Etherscan.
  verify: {
    etherscan: {
      apiKey: configVariable("ETHERSCAN_API_KEY"),
    },
  },
});
