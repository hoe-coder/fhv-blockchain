## ADDED Requirements

### Requirement: Fund and publish a bounty
The board SHALL allow any wallet to publish a nonempty task with a positive ETH reward and two ordered future deadlines. The contract SHALL escrow the full reward.

#### Scenario: Valid bounty
- **WHEN** a wallet posts a valid task and sends ETH
- **THEN** the board publishes the task, poster, reward, and deadlines and emits a bounty creation event

#### Scenario: Invalid funding or deadlines
- **WHEN** a wallet supplies zero ETH, empty task text, or deadlines that are not future and strictly ordered
- **THEN** the transaction reverts

### Requirement: Submit an answer
The board SHALL accept and publicly expose nonempty answer text or an answer link submitted to an existing bounty before its submission deadline.

#### Scenario: Submission at the boundary
- **WHEN** a submission transaction is processed at or after the submission deadline
- **THEN** the contract rejects it

#### Scenario: Submission succeeds
- **WHEN** a wallet submits a valid answer before the deadline
- **THEN** the contract records its author and submission order and emits a submission event

### Requirement: Vote once per eligible wallet
Only the instructor SHALL manage voter registration. The contract SHALL accept at most one vote per bounty from each currently registered wallet other than the poster, for a submission belonging to that bounty.

#### Scenario: Valid vote
- **WHEN** an eligible wallet casts its first vote at or after the submission deadline and before the voting deadline
- **THEN** the contract counts the vote and emits a vote event

#### Scenario: Ineligible vote
- **WHEN** the poster, an unregistered wallet, or a wallet that already voted attempts to vote, or the submission or time window is invalid
- **THEN** the vote reverts

### Requirement: Settle the escrow once
Any wallet SHALL be able to finalize an eligible bounty once. Finalization SHALL credit the full reward to the winning submitter or the poster as applicable and emit a settlement event.

#### Scenario: No submissions
- **WHEN** anyone finalizes a bounty with no submissions at or after the submission deadline
- **THEN** the poster receives a claimable refund

#### Scenario: No votes
- **WHEN** anyone finalizes a bounty with submissions and no votes at or after the voting deadline
- **THEN** the poster receives a claimable refund

#### Scenario: Winner or tied leaders
- **WHEN** anyone finalizes a bounty with votes at or after the voting deadline
- **THEN** the highest-voted submission wins, with the earliest submission winning a tie at the highest total

### Requirement: Claim ETH
The contract SHALL allow a credited recipient to withdraw their claimable balance, with a successful transfer clearing the credit and emitting a claim event.

#### Scenario: Transfer succeeds once
- **WHEN** a recipient with a positive credit successfully claims their ETH
- **THEN** their credit becomes zero and a repeated claim without a new credit reverts

#### Scenario: Transfer fails
- **WHEN** the recipient cannot receive the ETH transfer
- **THEN** the claim reverts and their credit remains available
