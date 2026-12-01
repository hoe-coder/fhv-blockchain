import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// Deploys BountyBoard. The deployer becomes the owner (and first registered student).
export default buildModule("BountyBoardModule", (m) => {
  const bountyBoard = m.contract("BountyBoard");
  return { bountyBoard };
});
