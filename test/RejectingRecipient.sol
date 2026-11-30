// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ClassBountyBoard} from "../contracts/ClassBountyBoard.sol";

contract RejectingRecipient {
    function submit(ClassBountyBoard board, uint256 bountyId) external {
        board.submitAnswer(bountyId, "Answer from a contract");
    }

    function claim(ClassBountyBoard board) external {
        board.claim();
    }

    receive() external payable {
        revert();
    }
}
