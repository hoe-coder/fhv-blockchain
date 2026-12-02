import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();
const { time, loadFixture } = networkHelpers;

const REWARD = ethers.parseEther("0.01");
const SUBMIT_TIME = 3600; // 1 hour to submit
const VOTE_TIME = 3600; // 1 hour to vote

// Fresh contract with: owner, a poster (not a student), and 4 registered students.
async function deployFixture() {
  const [owner, poster, alice, bob, carol, dave, outsider] = await ethers.getSigners();
  const board = await ethers.deployContract("BountyBoard");
  await board.registerStudents([alice.address, bob.address, carol.address, dave.address]);
  return { board, owner, poster, alice, bob, carol, dave, outsider };
}

// Same as above plus one open bounty (id 0) posted by `poster`.
async function bountyFixture() {
  const f = await deployFixture();
  await f.board.connect(f.poster).postBounty("Explain gas", "One paragraph, simple words", SUBMIT_TIME, VOTE_TIME, {
    value: REWARD,
  });
  return f;
}

describe("BountyBoard", function () {
  describe("Class list (roles)", function () {
    it("makes the deployer the owner and a student", async function () {
      const { board, owner } = await loadFixture(deployFixture);
      expect(await board.owner()).to.equal(owner.address);
      expect(await board.isStudent(owner.address)).to.equal(true);
    });

    it("lets only the owner register and remove students", async function () {
      const { board, alice, outsider } = await loadFixture(deployFixture);
      await expect(board.connect(alice).registerStudents([outsider.address])).to.be.revertedWith("Only owner");
      await expect(board.registerStudents([outsider.address]))
        .to.emit(board, "StudentRegistered")
        .withArgs(outsider.address);
      await expect(board.removeStudent(outsider.address)).to.emit(board, "StudentRemoved").withArgs(outsider.address);
      expect(await board.isStudent(outsider.address)).to.equal(false);
    });
  });

  describe("Posting", function () {
    it("locks the reward in the contract and emits BountyPosted", async function () {
      const { board, poster } = await loadFixture(deployFixture);
      await expect(
        board.connect(poster).postBounty("Task", "Do it", SUBMIT_TIME, VOTE_TIME, { value: REWARD }),
      ).to.changeEtherBalances(ethers, [poster, board], [-REWARD, REWARD]);

      const b = await board.getBounty(0);
      expect(b.poster).to.equal(poster.address);
      expect(b.reward).to.equal(REWARD);
      expect(b.votingDeadline - b.submissionDeadline).to.equal(BigInt(VOTE_TIME));
      expect(await board.bountyCount()).to.equal(1n);
    });

    it("rejects a bounty without reward or with too short phases", async function () {
      const { board, poster } = await loadFixture(deployFixture);
      await expect(board.connect(poster).postBounty("T", "D", SUBMIT_TIME, VOTE_TIME)).to.be.revertedWith(
        "Reward must be > 0",
      );
      await expect(
        board.connect(poster).postBounty("T", "D", 10, VOTE_TIME, { value: REWARD }),
      ).to.be.revertedWith("Each phase must be >= 60s");
      await expect(board.connect(poster).postBounty("", "D", SUBMIT_TIME, VOTE_TIME, { value: REWARD })).to.be
        .revertedWith("Title must be 1-100 chars");
    });
  });

  describe("Full lifecycle", function () {
    it("post -> submit -> vote -> finalize -> winner claims", async function () {
      const { board, alice, bob, carol, dave } = await loadFixture(bountyFixture);

      await expect(board.connect(alice).submit(0, "https://gist.github.com/alice", ""))
        .to.emit(board, "SubmissionAdded")
        .withArgs(0, 0, alice.address);
      await board.connect(bob).submit(0, "https://gist.github.com/bob", "");

      await time.increase(SUBMIT_TIME);

      await expect(board.connect(carol).vote(0, 1)).to.emit(board, "VoteCast").withArgs(0, 1, carol.address);
      await board.connect(dave).vote(0, 1);
      await board.connect(alice).vote(0, 1); // alice votes for bob

      await time.increase(VOTE_TIME);

      await expect(board.finalize(0)).to.emit(board, "BountyFinalized").withArgs(0, bob.address, REWARD);

      const b = await board.getBounty(0);
      expect(b.finalized).to.equal(true);
      expect(b.winner).to.equal(bob.address);
      expect(await board.kudos(bob.address)).to.equal(1n);
      expect(await board.pendingWithdrawals(bob.address)).to.equal(REWARD);

      await expect(board.connect(bob).claim()).to.changeEtherBalances(ethers, [bob, board], [REWARD, -REWARD]);
      expect(await board.pendingWithdrawals(bob.address)).to.equal(0n);
    });

    it("breaks a tie in favour of the earlier submission", async function () {
      const { board, alice, bob, carol, dave } = await loadFixture(bountyFixture);
      await board.connect(alice).submit(0, "first", "");
      await board.connect(bob).submit(0, "second", "");
      await time.increase(SUBMIT_TIME);
      await board.connect(carol).vote(0, 1); // 1 vote for bob
      await board.connect(dave).vote(0, 0); // 1 vote for alice
      await time.increase(VOTE_TIME);
      await board.finalize(0);
      expect((await board.getBounty(0)).winner).to.equal(alice.address);
    });

    it("refunds the poster when nobody submits", async function () {
      const { board, poster } = await loadFixture(bountyFixture);
      await time.increase(SUBMIT_TIME + VOTE_TIME);
      await expect(board.finalize(0)).to.emit(board, "BountyRefunded").withArgs(0, poster.address, REWARD);
      await expect(board.connect(poster).claim()).to.changeEtherBalance(ethers, poster, REWARD);
    });

    it("refunds the poster when there are submissions but no votes", async function () {
      const { board, poster, alice } = await loadFixture(bountyFixture);
      await board.connect(alice).submit(0, "lonely answer", "");
      await time.increase(SUBMIT_TIME + VOTE_TIME);
      await expect(board.finalize(0)).to.emit(board, "BountyRefunded");
      expect(await board.pendingWithdrawals(poster.address)).to.equal(REWARD);
      expect(await board.kudos(alice.address)).to.equal(0n);
    });

    it("lets the poster cancel only while there are no submissions", async function () {
      const { board, poster, alice } = await loadFixture(bountyFixture);
      await expect(board.connect(alice).cancelBounty(0)).to.be.revertedWith("Only poster");
      await expect(board.connect(poster).cancelBounty(0)).to.emit(board, "BountyRefunded");
      await expect(board.connect(alice).submit(0, "too late", "")).to.be.revertedWith("Bounty is closed");

      // second bounty: once someone submitted, the poster can no longer pull the money back
      await board.connect(poster).postBounty("T2", "D", SUBMIT_TIME, VOTE_TIME, { value: REWARD });
      await board.connect(alice).submit(1, "answer", "");
      await expect(board.connect(poster).cancelBounty(1)).to.be.revertedWith("Already has submissions");
    });
  });

  describe("Refund when nobody answers", function () {
    it("refunds right after the submission deadline, without waiting for voting", async function () {
      const { board, poster, outsider } = await loadFixture(bountyFixture);
      await expect(board.refundNoAnswers(0)).to.be.revertedWith("Submission phase still open");

      await time.increase(SUBMIT_TIME); // voting phase has started, but nobody answered
      await expect(board.connect(outsider).refundNoAnswers(0))
        .to.emit(board, "BountyRefunded")
        .withArgs(0, poster.address, REWARD);
      expect((await board.getBounty(0)).finalized).to.equal(true);
      await expect(board.connect(poster).claim()).to.changeEtherBalance(ethers, poster, REWARD);

      await expect(board.refundNoAnswers(0)).to.be.revertedWith("Bounty is closed");
      await time.increase(VOTE_TIME);
      await expect(board.finalize(0)).to.be.revertedWith("Already finalized");
    });

    it("is not possible once someone answered", async function () {
      const { board, alice } = await loadFixture(bountyFixture);
      await board.connect(alice).submit(0, "answer", "");
      await time.increase(SUBMIT_TIME);
      await expect(board.refundNoAnswers(0)).to.be.revertedWith("Bounty has answers");
    });
  });

  describe("IPFS attachments", function () {
    it("stores an optional ipfs:// link with the answer", async function () {
      const { board, alice, bob } = await loadFixture(bountyFixture);
      const cid = "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
      await board.connect(alice).submit(0, "see my PDF", cid);
      await board.connect(bob).submit(0, "short answer", "");
      const subs = await board.getSubmissions(0);
      expect(subs[0].attachment).to.equal(cid);
      expect(subs[1].attachment).to.equal("");
    });

    it("rejects links that are not IPFS or too long", async function () {
      const { board, alice } = await loadFixture(bountyFixture);
      await expect(board.connect(alice).submit(0, "a", "https://evil.example")).to.be.revertedWith(
        "Attachment must start with ipfs://",
      );
      await expect(board.connect(alice).submit(0, "a", "ipfs://")).to.be.revertedWith(
        "Attachment must start with ipfs://",
      );
      await expect(board.connect(alice).submit(0, "a", "ipfs://" + "x".repeat(200))).to.be.revertedWith(
        "Attachment link too long",
      );
    });
  });

  describe("Kudos badge NFT", function () {
    async function winBounty(f: Awaited<ReturnType<typeof bountyFixture>>, bountyId: number) {
      await f.board.connect(f.alice).submit(bountyId, "answer", "");
      await time.increase(SUBMIT_TIME);
      await f.board.connect(f.bob).vote(bountyId, 0);
      await time.increase(VOTE_TIME);
      return f.board.finalize(bountyId);
    }

    it("mints a soulbound badge to the winner with on-chain metadata", async function () {
      const f = await loadFixture(bountyFixture);
      const badge = await ethers.getContractAt("KudosBadge", await f.board.kudosBadge());
      expect(await badge.board()).to.equal(await f.board.getAddress());

      await expect(winBounty(f, 0)).to.emit(f.board, "KudosAwarded").withArgs(0, f.alice.address, 1);
      expect(await badge.ownerOf(1)).to.equal(f.alice.address);
      expect(await badge.balanceOf(f.alice.address)).to.equal(1n);
      expect(await badge.bountyOf(1)).to.equal(0n);
      expect(await badge.tier(1)).to.equal("Bronze");
      expect(await badge.locked(1)).to.equal(true);

      const uri = await badge.tokenURI(1);
      const json = JSON.parse(Buffer.from(uri.replace("data:application/json;base64,", ""), "base64").toString());
      expect(json.name).to.equal("Kudos #1");
      expect(json.image).to.match(/^data:image\/svg\+xml;base64,/);
      expect(json.attributes[0]).to.deep.equal({ trait_type: "Tier", value: "Bronze" });
    });

    it("cannot be transferred, approved, or minted by anyone else", async function () {
      const f = await loadFixture(bountyFixture);
      const badge = await ethers.getContractAt("KudosBadge", await f.board.kudosBadge());
      await winBounty(f, 0);
      const msg = "Soulbound: badges cannot be transferred";
      await expect(badge.connect(f.alice).transferFrom(f.alice.address, f.bob.address, 1)).to.be.revertedWith(msg);
      await expect(badge.connect(f.alice).approve(f.bob.address, 1)).to.be.revertedWith(msg);
      await expect(badge.connect(f.alice).mint(f.alice.address, 0, 1)).to.be.revertedWith("Only the bounty board");
      expect(await badge.supportsInterface("0x80ac58cd")).to.equal(true); // ERC-721
    });

    it("upgrades the tier for top helpers and mints nothing on refunds", async function () {
      const f = await loadFixture(bountyFixture);
      const badge = await ethers.getContractAt("KudosBadge", await f.board.kudosBadge());
      for (let i = 0; i < 3; i++) {
        if (i > 0) await f.board.connect(f.poster).postBounty("More", "D", SUBMIT_TIME, VOTE_TIME, { value: REWARD });
        await winBounty(f, i);
      }
      expect(await f.board.kudos(f.alice.address)).to.equal(3n);
      expect(await badge.tier(3)).to.equal("Silver");

      // a refunded bounty gives no badge
      await f.board.connect(f.poster).postBounty("Nobody", "D", SUBMIT_TIME, VOTE_TIME, { value: REWARD });
      await time.increase(SUBMIT_TIME);
      await f.board.refundNoAnswers(3);
      expect(await badge.totalSupply()).to.equal(3n);
    });
  });

  describe("Cheating attempts are blocked", function () {
    it("outsiders (not registered) cannot submit or vote", async function () {
      const { board, alice, outsider } = await loadFixture(bountyFixture);
      await expect(board.connect(outsider).submit(0, "x", "")).to.be.revertedWith("Not a registered student");
      await board.connect(alice).submit(0, "x", "");
      await time.increase(SUBMIT_TIME);
      await expect(board.connect(outsider).vote(0, 0)).to.be.revertedWith("Not a registered student");
    });

    it("a student cannot submit twice", async function () {
      const { board, alice } = await loadFixture(bountyFixture);
      await board.connect(alice).submit(0, "one", "");
      await expect(board.connect(alice).submit(0, "two", "")).to.be.revertedWith("Already submitted");
    });

    it("the poster cannot submit or vote on their own bounty", async function () {
      const { board, owner, alice } = await loadFixture(deployFixture);
      // owner is a registered student, so they are the interesting case
      await board.postBounty("Owner task", "D", SUBMIT_TIME, VOTE_TIME, { value: REWARD });
      await expect(board.submit(0, "me", "")).to.be.revertedWith("Poster cannot submit");
      await board.connect(alice).submit(0, "answer", "");
      await time.increase(SUBMIT_TIME);
      await expect(board.connect(owner).vote(0, 0)).to.be.revertedWith("Poster cannot vote");
    });

    it("nobody can vote for themselves", async function () {
      const { board, alice } = await loadFixture(bountyFixture);
      await board.connect(alice).submit(0, "mine", "");
      await time.increase(SUBMIT_TIME);
      await expect(board.connect(alice).vote(0, 0)).to.be.revertedWith("Cannot vote for yourself");
    });

    it("a student cannot vote twice", async function () {
      const { board, alice, bob, carol } = await loadFixture(bountyFixture);
      await board.connect(alice).submit(0, "a", "");
      await board.connect(bob).submit(0, "b", "");
      await time.increase(SUBMIT_TIME);
      await board.connect(carol).vote(0, 0);
      await expect(board.connect(carol).vote(0, 1)).to.be.revertedWith("Already voted");
    });

    it("deadlines are enforced for every phase", async function () {
      const { board, alice, bob } = await loadFixture(bountyFixture);
      await board.connect(alice).submit(0, "a", "");
      await expect(board.connect(bob).vote(0, 0)).to.be.revertedWith("Voting has not started");
      await expect(board.finalize(0)).to.be.revertedWith("Voting is still running");

      await time.increase(SUBMIT_TIME);
      await expect(board.connect(bob).submit(0, "late", "")).to.be.revertedWith("Submission phase is over");

      await time.increase(VOTE_TIME);
      await expect(board.connect(bob).vote(0, 0)).to.be.revertedWith("Voting phase is over");
    });

    it("cannot finalize twice or claim twice", async function () {
      const { board, alice, bob } = await loadFixture(bountyFixture);
      await board.connect(alice).submit(0, "a", "");
      await time.increase(SUBMIT_TIME);
      await board.connect(bob).vote(0, 0);
      await time.increase(VOTE_TIME);
      await board.finalize(0);
      await expect(board.finalize(0)).to.be.revertedWith("Already finalized");
      await board.connect(alice).claim();
      await expect(board.connect(alice).claim()).to.be.revertedWith("Nothing to claim");
    });

    it("a malicious contract cannot drain funds by re-entering claim()", async function () {
      const { board, poster } = await loadFixture(deployFixture);
      const attacker = await ethers.deployContract("ReentrancyAttacker", [await board.getAddress()]);
      const attackerAddr = await attacker.getAddress();

      // the attacker contract posts a bounty nobody answers, so it is owed a refund
      await attacker.post({ value: REWARD });
      // an honest bounty also sits in the contract - this is what the attacker wants to steal
      await board.connect(poster).postBounty("Honest", "D", SUBMIT_TIME, VOTE_TIME, { value: REWARD });

      await time.increase(SUBMIT_TIME + VOTE_TIME);
      await board.finalize(0);

      // re-entering claim() makes the inner call fail, so the whole transfer fails
      await expect(attacker.attack()).to.be.revertedWith("ETH transfer failed");
      expect(await ethers.provider.getBalance(await board.getAddress())).to.equal(REWARD * 2n);
      expect(await board.pendingWithdrawals(attackerAddr)).to.equal(REWARD);
    });
  });
});
