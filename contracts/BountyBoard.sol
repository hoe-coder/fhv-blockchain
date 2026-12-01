// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title Class Bounty Board
/// @notice A trustless escrow for small class tasks.
///         1. Anyone posts a task and locks test ETH as the reward.
///         2. Registered students submit their solution before the deadline.
///         3. Registered students vote for the best submission.
///         4. After voting ends, anyone finalizes: the winner can claim the ETH.
///            If nobody submitted or nobody voted, the poster gets a refund.
///         No teacher, bank or platform holds the money: the contract does.
contract BountyBoard {
    // ------------------------------------------------------------------
    // Data
    // ------------------------------------------------------------------

    struct Bounty {
        address poster; // who posted and paid the reward
        string title;
        string description;
        uint256 reward; // locked ETH in wei
        uint64 submissionDeadline; // submissions allowed until this time
        uint64 votingDeadline; // votes allowed until this time
        bool finalized; // true once paid out or refunded/cancelled
        address winner; // address(0) if refunded or cancelled
    }

    struct Submission {
        address submitter;
        string content; // e.g. a link to a GitHub gist or a short answer
        uint256 votes;
    }

    /// The teacher / class representative who manages the student list.
    address public immutable owner;

    /// Only registered students may submit and vote (stops fake accounts).
    mapping(address => bool) public isStudent;

    Bounty[] private bounties;
    mapping(uint256 => Submission[]) private submissions;

    /// bountyId => student => already submitted?
    mapping(uint256 => mapping(address => bool)) public hasSubmitted;
    /// bountyId => student => already voted?
    mapping(uint256 => mapping(address => bool)) public hasVoted;

    /// "Kudos": how many bounties an address has won. Just a counter, not a token.
    mapping(address => uint256) public kudos;

    /// ETH each address can withdraw (pull payments, see claim()).
    mapping(address => uint256) public pendingWithdrawals;

    /// Simple reentrancy lock used by claim().
    bool private locked;

    // ------------------------------------------------------------------
    // Events (the frontend listens to these for live updates)
    // ------------------------------------------------------------------

    event StudentRegistered(address indexed student);
    event StudentRemoved(address indexed student);
    event BountyPosted(
        uint256 indexed bountyId,
        address indexed poster,
        string title,
        uint256 reward,
        uint64 submissionDeadline,
        uint64 votingDeadline
    );
    event SubmissionAdded(uint256 indexed bountyId, uint256 indexed submissionId, address indexed submitter);
    event VoteCast(uint256 indexed bountyId, uint256 indexed submissionId, address indexed voter);
    event BountyFinalized(uint256 indexed bountyId, address indexed winner, uint256 reward);
    event BountyRefunded(uint256 indexed bountyId, address indexed poster, uint256 reward);
    event Claimed(address indexed account, uint256 amount);

    // ------------------------------------------------------------------
    // Modifiers
    // ------------------------------------------------------------------

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner");
        _;
    }

    modifier onlyStudent() {
        require(isStudent[msg.sender], "Not a registered student");
        _;
    }

    modifier bountyExists(uint256 bountyId) {
        require(bountyId < bounties.length, "Bounty does not exist");
        _;
    }

    modifier nonReentrant() {
        require(!locked, "Reentrant call");
        locked = true;
        _;
        locked = false;
    }

    constructor() {
        owner = msg.sender;
        isStudent[msg.sender] = true;
        emit StudentRegistered(msg.sender);
    }

    // ------------------------------------------------------------------
    // Owner: manage the class list
    // ------------------------------------------------------------------

    function registerStudents(address[] calldata students) external onlyOwner {
        for (uint256 i = 0; i < students.length; i++) {
            address s = students[i];
            require(s != address(0), "Zero address");
            if (!isStudent[s]) {
                isStudent[s] = true;
                emit StudentRegistered(s);
            }
        }
    }

    function removeStudent(address student) external onlyOwner {
        require(isStudent[student], "Not a registered student");
        isStudent[student] = false;
        emit StudentRemoved(student);
    }

    // ------------------------------------------------------------------
    // Bounty lifecycle
    // ------------------------------------------------------------------

    /// @notice Post a task. The ETH you send is locked as the reward.
    /// @param submissionDuration seconds from now in which students can submit
    /// @param votingDuration seconds after the submission deadline in which students can vote
    function postBounty(
        string calldata title,
        string calldata description,
        uint64 submissionDuration,
        uint64 votingDuration
    ) external payable returns (uint256 bountyId) {
        require(msg.value > 0, "Reward must be > 0");
        require(bytes(title).length > 0 && bytes(title).length <= 100, "Title must be 1-100 chars");
        require(bytes(description).length <= 1000, "Description too long");
        require(submissionDuration >= 60 && votingDuration >= 60, "Each phase must be >= 60s");
        require(submissionDuration <= 30 days && votingDuration <= 30 days, "Each phase must be <= 30 days");

        uint64 submissionDeadline = uint64(block.timestamp) + submissionDuration;
        uint64 votingDeadline = submissionDeadline + votingDuration;

        bountyId = bounties.length;
        bounties.push(
            Bounty({
                poster: msg.sender,
                title: title,
                description: description,
                reward: msg.value,
                submissionDeadline: submissionDeadline,
                votingDeadline: votingDeadline,
                finalized: false,
                winner: address(0)
            })
        );

        emit BountyPosted(bountyId, msg.sender, title, msg.value, submissionDeadline, votingDeadline);
    }

    /// @notice Submit a solution. One submission per student per bounty.
    function submit(uint256 bountyId, string calldata content) external onlyStudent bountyExists(bountyId) {
        Bounty storage b = bounties[bountyId];
        require(!b.finalized, "Bounty is closed");
        require(block.timestamp < b.submissionDeadline, "Submission phase is over");
        require(msg.sender != b.poster, "Poster cannot submit");
        require(!hasSubmitted[bountyId][msg.sender], "Already submitted");
        require(bytes(content).length > 0 && bytes(content).length <= 500, "Content must be 1-500 chars");

        hasSubmitted[bountyId][msg.sender] = true;
        submissions[bountyId].push(Submission({submitter: msg.sender, content: content, votes: 0}));

        emit SubmissionAdded(bountyId, submissions[bountyId].length - 1, msg.sender);
    }

    /// @notice Vote for the best submission. One vote per student per bounty.
    function vote(uint256 bountyId, uint256 submissionId) external onlyStudent bountyExists(bountyId) {
        Bounty storage b = bounties[bountyId];
        require(!b.finalized, "Bounty is closed");
        require(block.timestamp >= b.submissionDeadline, "Voting has not started");
        require(block.timestamp < b.votingDeadline, "Voting phase is over");
        require(msg.sender != b.poster, "Poster cannot vote");
        require(submissionId < submissions[bountyId].length, "Submission does not exist");
        require(!hasVoted[bountyId][msg.sender], "Already voted");

        Submission storage s = submissions[bountyId][submissionId];
        require(s.submitter != msg.sender, "Cannot vote for yourself");

        hasVoted[bountyId][msg.sender] = true;
        s.votes += 1;

        emit VoteCast(bountyId, submissionId, msg.sender);
    }

    /// @notice Close a bounty after voting. Anyone may call this.
    ///         Most votes wins; on a tie the earlier submission wins.
    ///         No submissions or no votes => the poster gets the reward back.
    function finalize(uint256 bountyId) external bountyExists(bountyId) {
        Bounty storage b = bounties[bountyId];
        require(!b.finalized, "Already finalized");
        require(block.timestamp >= b.votingDeadline, "Voting is still running");

        b.finalized = true; // effects before any money moves

        (bool found, uint256 winnerId) = _leadingSubmission(bountyId);
        if (found) {
            address winner = submissions[bountyId][winnerId].submitter;
            b.winner = winner;
            kudos[winner] += 1;
            pendingWithdrawals[winner] += b.reward;
            emit BountyFinalized(bountyId, winner, b.reward);
        } else {
            pendingWithdrawals[b.poster] += b.reward;
            emit BountyRefunded(bountyId, b.poster, b.reward);
        }
    }

    /// @notice The poster can cancel and get a refund while nobody has submitted yet.
    function cancelBounty(uint256 bountyId) external bountyExists(bountyId) {
        Bounty storage b = bounties[bountyId];
        require(msg.sender == b.poster, "Only poster");
        require(!b.finalized, "Bounty is closed");
        require(submissions[bountyId].length == 0, "Already has submissions");

        b.finalized = true;
        pendingWithdrawals[b.poster] += b.reward;
        emit BountyRefunded(bountyId, b.poster, b.reward);
    }

    /// @notice Withdraw the ETH you won or got refunded ("pull payment").
    function claim() external nonReentrant {
        uint256 amount = pendingWithdrawals[msg.sender];
        require(amount > 0, "Nothing to claim");

        // Checks-effects-interactions: zero the balance BEFORE sending ETH.
        pendingWithdrawals[msg.sender] = 0;
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        require(ok, "ETH transfer failed");

        emit Claimed(msg.sender, amount);
    }

    // ------------------------------------------------------------------
    // Read helpers for the frontend
    // ------------------------------------------------------------------

    function bountyCount() external view returns (uint256) {
        return bounties.length;
    }

    function getBounty(uint256 bountyId) external view bountyExists(bountyId) returns (Bounty memory) {
        return bounties[bountyId];
    }

    function getSubmissions(uint256 bountyId) external view bountyExists(bountyId) returns (Submission[] memory) {
        return submissions[bountyId];
    }

    /// Returns the submission currently in the lead (most votes, earliest wins ties).
    /// found = false if there are no submissions or no votes at all.
    function _leadingSubmission(uint256 bountyId) internal view returns (bool found, uint256 winnerId) {
        Submission[] storage subs = submissions[bountyId];
        uint256 bestVotes = 0;
        for (uint256 i = 0; i < subs.length; i++) {
            if (subs[i].votes > bestVotes) {
                bestVotes = subs[i].votes;
                winnerId = i;
            }
        }
        found = bestVotes > 0;
    }
}
