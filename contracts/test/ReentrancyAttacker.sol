// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {BountyBoard} from "../BountyBoard.sol";

/// Test-only contract: tries to call claim() again while receiving ETH.
/// Used to prove that BountyBoard's reentrancy protection works.
contract ReentrancyAttacker {
    BountyBoard public immutable board;

    constructor(BountyBoard _board) {
        board = _board;
    }

    function post() external payable {
        board.postBounty{value: msg.value}("bait", "", 3600, 3600);
    }

    function attack() external {
        board.claim();
    }

    receive() external payable {
        // try to withdraw a second time before the first claim() has finished
        board.claim();
    }
}
