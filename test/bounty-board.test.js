import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { network } from "hardhat";

const boardSource = "contracts/ClassBountyBoard.sol";
const fixtureSource = "test/RejectingRecipient.sol";
const { contracts } = JSON.parse(execFileSync("solc", [
  "--optimize", "--evm-version", "cancun", "--combined-json", "bin,hashes",
  boardSource, fixtureSource,
], { encoding: "utf8" }));
const board = contracts[boardSource + ":ClassBountyBoard"];
const fixture = contracts[fixtureSource + ":RejectingRecipient"];

const word = (value) => BigInt(value).toString(16).padStart(64, "0");
function stringData(value) {
  const bytes = Buffer.from(value);
  const hex = bytes.toString("hex");
  return word(bytes.length) + hex.padEnd(Math.ceil(hex.length / 64) * 64, "0");
}

test("bounty voting, settlement, and claims on a local chain", async () => {
  const connection = await network.connect();
  try {
    const rpc = (method, ...params) => connection.provider.request({ method, params });
    const [instructor, poster, first, second, voter1, voter2, outsider] = await rpc("eth_accounts");

    function encode(contract, signature, ...args) {
      return "0x" + contract.hashes[signature] + args.map(word).join("");
    }

    async function send(from, data, to, value = "0x0") {
      const hash = await rpc("eth_sendTransaction", { from, data, to, value, gas: "0x500000" });
      const receipt = await rpc("eth_getTransactionReceipt", hash);
      assert.equal(receipt.status, "0x1");
      return receipt;
    }

    const { contractAddress: address } = await send(instructor, "0x" + board.bin);
    const { contractAddress: rejectingAddress } = await send(instructor, "0x" + fixture.bin);
    const latest = Number((await rpc("eth_getBlockByNumber", "latest", false)).timestamp);
    const submissionDeadline = latest + 100;
    const votingDeadline = submissionDeadline + 100;
    const tx = (from, signature, ...args) => send(from, encode(board, signature, ...args), address);
    const read = async (signature, ...args) => BigInt(await rpc("eth_call", {
      to: address,
      data: encode(board, signature, ...args),
    }, "latest"));

    for (const task of ["Tie", "No answers", "No votes", "Failed transfer"]) {
      await send(
        poster,
        encode(board, "createBounty(string,uint64,uint64)", 96, submissionDeadline, votingDeadline)
          + stringData(task),
        address,
        "0x64",
      );
    }

    const submitData = (id, answer) =>
      encode(board, "submitAnswer(uint256,string)", id, 64) + stringData(answer);

    await send(first, submitData(1, "First"), address);
    await send(second, submitData(1, "Second"), address);
    await send(second, submitData(3, "Only"), address);
    await send(instructor, encode(fixture, "submit(address,uint256)", address, 4), rejectingAddress);

    for (const voter of [voter1, voter2, poster]) {
      await tx(instructor, "setVoterRegistration(address,bool)", voter, 1);
    }
    await assert.rejects(tx(outsider, "setVoterRegistration(address,bool)", outsider, 1));
    await assert.rejects(tx(voter1, "vote(uint256,uint256)", 1, 2));
    await assert.rejects(tx(outsider, "finalize(uint256)", 2));

    await rpc("evm_setNextBlockTimestamp", submissionDeadline);
    await tx(voter1, "vote(uint256,uint256)", 1, 2);
    await assert.rejects(rpc("eth_call", {
      from: outsider, to: address, data: submitData(1, "Too late"),
    }, "latest"));
    await assert.rejects(tx(voter1, "vote(uint256,uint256)", 1, 1));
    await assert.rejects(tx(poster, "vote(uint256,uint256)", 1, 1));
    await assert.rejects(tx(outsider, "vote(uint256,uint256)", 1, 1));
    await tx(voter2, "vote(uint256,uint256)", 1, 1);
    await tx(voter1, "vote(uint256,uint256)", 4, 1);
    await tx(outsider, "finalize(uint256)", 2);
    assert.equal(await read("claimable(address)", poster), 100n);

    await rpc("evm_setNextBlockTimestamp", votingDeadline);
    await tx(outsider, "finalize(uint256)", 1);
    await assert.rejects(rpc("eth_call", {
      from: voter2, to: address, data: encode(board, "vote(uint256,uint256)", 4, 1),
    }, "latest"));
    await tx(outsider, "finalize(uint256)", 3);
    await tx(outsider, "finalize(uint256)", 4);
    assert.equal(await read("claimable(address)", first), 100n);
    assert.equal(await read("claimable(address)", second), 0n);
    assert.equal(await read("claimable(address)", poster), 200n);
    assert.equal(await read("claimable(address)", rejectingAddress), 100n);
    await assert.rejects(tx(outsider, "finalize(uint256)", 1));

    await tx(first, "claim()");
    await tx(poster, "claim()");
    await assert.rejects(tx(first, "claim()"));
    await assert.rejects(send(instructor, encode(fixture, "claim(address)", address), rejectingAddress));
    assert.equal(await read("claimable(address)", first), 0n);
    assert.equal(await read("claimable(address)", rejectingAddress), 100n);
    assert.equal(BigInt(await rpc("eth_getBalance", address, "latest")), 100n);
  } finally {
    await connection.close();
  }
});
