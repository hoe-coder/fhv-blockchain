import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { ContractFactory, JsonRpcProvider } from "ethers";

const source = "contracts/ClassBountyBoard.sol";
const output = execFileSync("solc", [
  "--optimize", "--evm-version", "cancun", "--combined-json", "abi,bin", source,
], { encoding: "utf8" });
const { abi, bin } = JSON.parse(output).contracts[source + ":ClassBountyBoard"];
const url = "http://127.0.0.1:8545";
const provider = new JsonRpcProvider(url);
try {
  const { chainId } = await provider.getNetwork();
  if (chainId !== 31337n) throw new Error("Expected the local Hardhat chain (31337).");
  const instructor = await provider.getSigner(0);
  const board = await new ContractFactory(abi, "0x" + bin, instructor).deploy();
  await board.waitForDeployment();
  const address = await board.getAddress();
  await mkdir("public", { recursive: true });
  await writeFile("public/deployment.json", JSON.stringify({
    abi, address, chainId: Number(chainId), url,
  }, null, 2) + "\n");
  console.log(`Board deployed at ${address}. Instructor: ${instructor.address}`);
} finally {
  provider.destroy();
}
