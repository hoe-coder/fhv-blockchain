// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title Class Bounty Board (version 2)
/// @notice A trustless escrow for small class tasks.
///         1. Anyone posts a task and locks test ETH as the reward.
///         2. Registered students submit their solution (optionally with an IPFS attachment) before the deadline.
///         3. Registered students vote for the best submission.
///         4. After voting ends, anyone finalizes: the winner can claim the ETH and gets a Kudos badge NFT.
///            If nobody submitted or nobody voted, the poster gets a refund.
///            If nobody submitted at all, the refund is possible right after the submission deadline.
///         No teacher, bank or platform holds the money: the contract does.
///
///         This file holds three pieces so it can be deployed from Remix in one go:
///         - BountyBoard: the main contract (deploy this one)
///         - KudosBadge:  a soulbound (non-transferable) ERC-721 NFT, created automatically by BountyBoard
///         - Base64:      a tiny helper library to build the NFT's on-chain image and metadata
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
        string content; // a short answer or a link (gist, repo...)
        string attachment; // optional "ipfs://<CID>" link to a file, "" if none
        uint256 votes;
    }

    /// Lets the frontend tell this version apart from the first deployment.
    uint256 public constant version = 2;

    /// The teacher / class representative who manages the student list.
    address public immutable owner;

    /// The Kudos badge NFT contract. BountyBoard creates it and is the only one allowed to mint.
    KudosBadge public immutable kudosBadge;

    /// Only registered students may submit and vote (stops fake accounts).
    mapping(address => bool) public isStudent;

    Bounty[] private bounties;
    mapping(uint256 => Submission[]) private submissions;

    /// bountyId => student => already submitted?
    mapping(uint256 => mapping(address => bool)) public hasSubmitted;
    /// bountyId => student => already voted?
    mapping(uint256 => mapping(address => bool)) public hasVoted;

    /// "Kudos": how many bounties an address has won (= how many Kudos badges it holds).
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
    event KudosAwarded(uint256 indexed bountyId, address indexed winner, uint256 indexed tokenId);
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
        kudosBadge = new KudosBadge(); // this contract becomes the badge's only minter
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
    /// @param content a short answer or a link (1-500 chars)
    /// @param attachment "" for none, or an IPFS link like "ipfs://bafy..." (max 200 chars).
    ///        Only the short link is stored on-chain; the file itself lives on IPFS.
    function submit(
        uint256 bountyId,
        string calldata content,
        string calldata attachment
    ) external onlyStudent bountyExists(bountyId) {
        Bounty storage b = bounties[bountyId];
        require(!b.finalized, "Bounty is closed");
        require(block.timestamp < b.submissionDeadline, "Submission phase is over");
        require(msg.sender != b.poster, "Poster cannot submit");
        require(!hasSubmitted[bountyId][msg.sender], "Already submitted");
        require(bytes(content).length > 0 && bytes(content).length <= 500, "Content must be 1-500 chars");
        require(bytes(attachment).length <= 200, "Attachment link too long");
        require(bytes(attachment).length == 0 || _isIpfsLink(attachment), "Attachment must start with ipfs://");

        hasSubmitted[bountyId][msg.sender] = true;
        submissions[bountyId].push(
            Submission({submitter: msg.sender, content: content, attachment: attachment, votes: 0})
        );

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
    ///         The winner gets the reward (to claim) and a Kudos badge NFT.
    ///         No submissions or no votes => the poster gets the reward back.
    function finalize(uint256 bountyId) external bountyExists(bountyId) {
        Bounty storage b = bounties[bountyId];
        require(!b.finalized, "Already finalized");
        require(block.timestamp >= b.votingDeadline, "Voting is still running");

        b.finalized = true; // effects before any external call

        (bool found, uint256 winnerId) = _leadingSubmission(bountyId);
        if (found) {
            address winner = submissions[bountyId][winnerId].submitter;
            b.winner = winner;
            kudos[winner] += 1;
            pendingWithdrawals[winner] += b.reward;
            emit BountyFinalized(bountyId, winner, b.reward);
            // Our own badge contract (no unknown code runs here).
            uint256 tokenId = kudosBadge.mint(winner, bountyId, kudos[winner]);
            emit KudosAwarded(bountyId, winner, tokenId);
        } else {
            pendingWithdrawals[b.poster] += b.reward;
            emit BountyRefunded(bountyId, b.poster, b.reward);
        }
    }

    /// @notice Nobody answered before the submission deadline? Then the poster does not have
    ///         to wait for the (pointless) voting phase: anyone may trigger the refund right away.
    function refundNoAnswers(uint256 bountyId) external bountyExists(bountyId) {
        Bounty storage b = bounties[bountyId];
        require(!b.finalized, "Bounty is closed");
        require(block.timestamp >= b.submissionDeadline, "Submission phase still open");
        require(submissions[bountyId].length == 0, "Bounty has answers");

        b.finalized = true;
        pendingWithdrawals[b.poster] += b.reward;
        emit BountyRefunded(bountyId, b.poster, b.reward);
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

    /// True if the text starts with "ipfs://" and has something after it.
    function _isIpfsLink(string calldata s) internal pure returns (bool) {
        bytes memory b = bytes(s);
        bytes memory prefix = bytes("ipfs://");
        if (b.length <= prefix.length) return false;
        for (uint256 i = 0; i < prefix.length; i++) {
            if (b[i] != prefix[i]) return false;
        }
        return true;
    }
}

/// @title Kudos Badge
/// @notice A soulbound ERC-721 NFT: one badge per bounty won. It cannot be transferred or sold,
///         so it is real reputation. The picture and metadata are generated on-chain (no server).
///         Badge tier depends on how many bounties the helper had won when they got it:
///         1-2 wins Bronze, 3-4 wins Silver, 5+ wins Gold.
contract KudosBadge {
    string public constant name = "Class Bounty Kudos";
    string public constant symbol = "KUDOS";

    /// The BountyBoard that created this contract. Only it can mint.
    address public immutable board;

    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(uint256 => address) private owners;
    /// tokenId => the bounty that was won
    mapping(uint256 => uint256) public bountyOf;
    /// tokenId => the holder's total wins at the moment the badge was minted (1 = first win)
    mapping(uint256 => uint256) public winNumberOf;

    // Standard ERC-721 events (Etherscan and MetaMask show the NFT because of these).
    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);
    /// ERC-5192: signals that the token is soulbound.
    event Locked(uint256 tokenId);

    constructor() {
        board = msg.sender;
    }

    function mint(address to, uint256 bountyId, uint256 winNumber) external returns (uint256 tokenId) {
        require(msg.sender == board, "Only the bounty board");
        tokenId = ++totalSupply; // ids start at 1
        owners[tokenId] = to;
        balanceOf[to] += 1;
        bountyOf[tokenId] = bountyId;
        winNumberOf[tokenId] = winNumber;
        emit Transfer(address(0), to, tokenId);
        emit Locked(tokenId);
    }

    function ownerOf(uint256 tokenId) public view returns (address holder) {
        holder = owners[tokenId];
        require(holder != address(0), "Badge does not exist");
    }

    /// ERC-5192: every badge is locked (soulbound).
    function locked(uint256 tokenId) external view returns (bool) {
        ownerOf(tokenId);
        return true;
    }

    /// ERC-165 (0x01ffc9a7), ERC-721 (0x80ac58cd), ERC-721 Metadata (0x5b5e139f), ERC-5192 (0xb45a3c0e)
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return
            interfaceId == 0x01ffc9a7 ||
            interfaceId == 0x80ac58cd ||
            interfaceId == 0x5b5e139f ||
            interfaceId == 0xb45a3c0e;
    }

    function tier(uint256 tokenId) public view returns (string memory) {
        ownerOf(tokenId);
        uint256 n = winNumberOf[tokenId];
        if (n >= 5) return "Gold";
        if (n >= 3) return "Silver";
        return "Bronze";
    }

    /// The NFT metadata as an on-chain JSON file (data: URL) with an SVG picture.
    function tokenURI(uint256 tokenId) external view returns (string memory) {
        string memory t = tier(tokenId);
        string memory id = _toString(tokenId);
        string memory bounty = _toString(bountyOf[tokenId]);
        string memory color = _color(t);

        string memory svg = string.concat(
            "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 300'>",
            "<rect width='300' height='300' rx='24' fill='#1a1d29'/>",
            "<circle cx='150' cy='125' r='78' fill='", color, "'/>",
            "<text x='150' y='145' font-size='64' text-anchor='middle'>&#127942;</text>",
            "<text x='150' y='238' font-family='sans-serif' font-size='24' font-weight='bold' fill='#fff' text-anchor='middle'>KUDOS #", id, "</text>",
            "<text x='150' y='268' font-family='sans-serif' font-size='16' fill='", color, "' text-anchor='middle'>", t, " - bounty #", bounty, "</text>",
            "</svg>"
        );

        string memory json = string.concat(
            '{"name":"Kudos #', id,
            '","description":"Soulbound badge for winning bounty #', bounty, ' on the Class Bounty Board.",',
            '"image":"data:image/svg+xml;base64,', Base64.encode(bytes(svg)), '",',
            '"attributes":[{"trait_type":"Tier","value":"', t,
            '"},{"trait_type":"Bounty","value":', bounty,
            '},{"trait_type":"Win number","value":', _toString(winNumberOf[tokenId]), "}]}"
        );

        return string.concat("data:application/json;base64,", Base64.encode(bytes(json)));
    }

    // ---- Soulbound: every way to move or approve a badge is blocked ----

    function transferFrom(address, address, uint256) external pure {
        revert("Soulbound: badges cannot be transferred");
    }

    function safeTransferFrom(address, address, uint256) external pure {
        revert("Soulbound: badges cannot be transferred");
    }

    function safeTransferFrom(address, address, uint256, bytes calldata) external pure {
        revert("Soulbound: badges cannot be transferred");
    }

    function approve(address, uint256) external pure {
        revert("Soulbound: badges cannot be transferred");
    }

    function setApprovalForAll(address, bool) external pure {
        revert("Soulbound: badges cannot be transferred");
    }

    function getApproved(uint256 tokenId) external view returns (address) {
        ownerOf(tokenId);
        return address(0);
    }

    function isApprovedForAll(address, address) external pure returns (bool) {
        return false;
    }

    // ---- helpers ----

    function _color(string memory t) internal pure returns (string memory) {
        if (keccak256(bytes(t)) == keccak256("Gold")) return "#f5c542";
        if (keccak256(bytes(t)) == keccak256("Silver")) return "#c0c7d6";
        return "#cd7f32";
    }

    function _toString(uint256 value) internal pure returns (string memory) {
        if (value == 0) return "0";
        uint256 digits;
        for (uint256 v = value; v != 0; v /= 10) digits++;
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits -= 1;
            buffer[digits] = bytes1(uint8(48 + (value % 10)));
            value /= 10;
        }
        return string(buffer);
    }
}

/// @notice Standard Base64 encoding (RFC 4648), used to build data: URLs for the NFT.
library Base64 {
    bytes internal constant TABLE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

    function encode(bytes memory data) internal pure returns (string memory) {
        if (data.length == 0) return "";
        bytes memory result = new bytes(4 * ((data.length + 2) / 3));
        uint256 j = 0;
        for (uint256 i = 0; i < data.length; i += 3) {
            uint256 a = uint8(data[i]);
            uint256 b = i + 1 < data.length ? uint8(data[i + 1]) : 0;
            uint256 c = i + 2 < data.length ? uint8(data[i + 2]) : 0;
            uint256 triple = (a << 16) | (b << 8) | c;
            result[j++] = TABLE[(triple >> 18) & 63];
            result[j++] = TABLE[(triple >> 12) & 63];
            result[j++] = i + 1 < data.length ? TABLE[(triple >> 6) & 63] : bytes1("=");
            result[j++] = i + 2 < data.length ? TABLE[triple & 63] : bytes1("=");
        }
        return string(result);
    }
}
