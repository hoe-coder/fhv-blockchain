// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice Public classroom bounties with instructor-managed voting eligibility.
contract ClassBountyBoard {
    struct Bounty {
        address poster;
        uint64 submissionDeadline;
        uint64 votingDeadline;
        bool finalized;
        uint256 reward;
        uint256 submissionCount;
        uint256 leadingSubmissionId;
        string task;
    }

    struct Submission {
        address author;
        uint256 votes;
        string answer;
    }

    error OnlyInstructor();
    error InvalidVoter();
    error InvalidBounty();
    error InvalidSubmission();
    error UnknownBounty();
    error SubmissionsClosed();
    error VotingClosed();
    error IneligibleVoter();
    error AlreadyVoted();
    error AlreadyFinalized();
    error FinalizationTooEarly();
    error NothingToClaim();
    error TransferFailed();

    event VoterRegistrationChanged(address indexed voter, bool registered);
    event BountyCreated(address indexed poster, uint256 indexed bountyId, uint256 reward);
    event AnswerSubmitted(uint256 indexed bountyId, uint256 indexed submissionId, address indexed author);
    event VoteCast(uint256 indexed bountyId, uint256 indexed submissionId, address indexed voter);
    // A winning submission ID of zero indicates a refund.
    event BountyFinalized(
        uint256 indexed bountyId,
        uint256 indexed winningSubmissionId,
        address indexed recipient,
        uint256 reward
    );
    event RewardClaimed(address indexed recipient, uint256 amount);

    address public immutable instructor;
    uint256 public bountyCount;
    mapping(uint256 bountyId => Bounty) public bounties;
    mapping(uint256 bountyId => mapping(uint256 submissionId => Submission)) public submissions;
    mapping(address voter => bool) public registeredVoters;
    mapping(uint256 bountyId => mapping(address voter => bool)) public hasVoted;
    mapping(address recipient => uint256 amount) public claimable;

    constructor() {
        instructor = msg.sender;
    }

    function setVoterRegistration(address voter, bool registered) external {
        if (msg.sender != instructor) revert OnlyInstructor();
        if (voter == address(0)) revert InvalidVoter();

        registeredVoters[voter] = registered;
        emit VoterRegistrationChanged(voter, registered);
    }

    function createBounty(
        string calldata task,
        uint64 submissionDeadline,
        uint64 votingDeadline
    ) external payable returns (uint256 bountyId) {
        if (
            msg.value == 0 ||
            bytes(task).length == 0 ||
            submissionDeadline <= block.timestamp ||
            votingDeadline <= submissionDeadline
        ) revert InvalidBounty();

        bountyId = ++bountyCount;
        Bounty storage bounty = bounties[bountyId];
        bounty.poster = msg.sender;
        bounty.submissionDeadline = submissionDeadline;
        bounty.votingDeadline = votingDeadline;
        bounty.reward = msg.value;
        bounty.task = task;

        emit BountyCreated(msg.sender, bountyId, msg.value);
    }

    function submitAnswer(uint256 bountyId, string calldata answer) external returns (uint256 submissionId) {
        Bounty storage bounty = _getBounty(bountyId);
        if (block.timestamp >= bounty.submissionDeadline) revert SubmissionsClosed();
        if (bytes(answer).length == 0) revert InvalidSubmission();

        submissionId = ++bounty.submissionCount;
        submissions[bountyId][submissionId] = Submission(msg.sender, 0, answer);
        emit AnswerSubmitted(bountyId, submissionId, msg.sender);
    }

    function vote(uint256 bountyId, uint256 submissionId) external {
        Bounty storage bounty = _getBounty(bountyId);
        if (block.timestamp < bounty.submissionDeadline || block.timestamp >= bounty.votingDeadline) {
            revert VotingClosed();
        }
        if (!registeredVoters[msg.sender] || msg.sender == bounty.poster) revert IneligibleVoter();
        if (hasVoted[bountyId][msg.sender]) revert AlreadyVoted();
        if (submissionId == 0 || submissionId > bounty.submissionCount) revert InvalidSubmission();

        hasVoted[bountyId][msg.sender] = true;
        uint256 votes = ++submissions[bountyId][submissionId].votes;
        uint256 leaderId = bounty.leadingSubmissionId;
        uint256 leaderVotes = submissions[bountyId][leaderId].votes;

        if (votes > leaderVotes || (votes == leaderVotes && submissionId < leaderId)) {
            bounty.leadingSubmissionId = submissionId;
        }

        emit VoteCast(bountyId, submissionId, msg.sender);
    }

    function finalize(uint256 bountyId) external {
        Bounty storage bounty = _getBounty(bountyId);
        if (bounty.finalized) revert AlreadyFinalized();

        uint64 settlementDeadline = bounty.submissionCount == 0
            ? bounty.submissionDeadline
            : bounty.votingDeadline;
        if (block.timestamp < settlementDeadline) revert FinalizationTooEarly();

        uint256 winnerId = bounty.leadingSubmissionId;
        address recipient = winnerId == 0 ? bounty.poster : submissions[bountyId][winnerId].author;

        bounty.finalized = true;
        claimable[recipient] += bounty.reward;
        emit BountyFinalized(bountyId, winnerId, recipient, bounty.reward);
    }

    function claim() external {
        uint256 amount = claimable[msg.sender];
        if (amount == 0) revert NothingToClaim();

        claimable[msg.sender] = 0;
        (bool success, ) = payable(msg.sender).call{value: amount}("");
        if (!success) revert TransferFailed();

        emit RewardClaimed(msg.sender, amount);
    }

    function _getBounty(uint256 bountyId) private view returns (Bounty storage bounty) {
        bounty = bounties[bountyId];
        if (bounty.poster == address(0)) revert UnknownBounty();
    }
}
