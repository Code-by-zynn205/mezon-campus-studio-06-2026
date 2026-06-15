import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

describe("ShrimpMarketplace", function () {
  async function deployMarketplaceFixture() {
    const [admin, farmer, buyer, stranger, newAdmin] = await ethers.getSigners();
    const marketplace = await ethers.deployContract("ShrimpMarketplace", [], admin);
    await marketplace.waitForDeployment();
    return { marketplace, admin, farmer, buyer, stranger, newAdmin };
  }

  describe("Deployment & Admin Controls", function () {
    it("should set deployer as admin and default TIMELOCK_DURATION to 14 days", async function () {
      const { marketplace, admin } = await networkHelpers.loadFixture(deployMarketplaceFixture);
      expect(await marketplace.getAddress()).to.not.equal(ethers.ZeroAddress);
      expect(await marketplace.admin()).to.equal(admin.address);
      expect(await marketplace.TIMELOCK_DURATION()).to.equal(14n * 24n * 60n * 60n);
    });

    it("should allow only admin to update timelock duration and reject zero duration", async function () {
      const { marketplace, admin, stranger } = await networkHelpers.loadFixture(
        deployMarketplaceFixture
      );
      const initialDuration = 14n * 24n * 60n * 60n;

      await expect(
        marketplace.connect(stranger).setTimelockDuration(3600n)
      ).to.be.revertedWith("Only admin");

      await expect(
        marketplace.connect(admin).setTimelockDuration(0n)
      ).to.be.revertedWith("Duration must be greater than zero");

      await expect(marketplace.connect(admin).setTimelockDuration(3600n))
        .to.emit(marketplace, "TimelockDurationUpdated")
        .withArgs(initialDuration, 3600n);

      expect(await marketplace.TIMELOCK_DURATION()).to.equal(3600n);
    });

    it("should allow admin to transfer admin role to a non-zero address and emit AdminTransferred", async function () {
      const { marketplace, admin, stranger, newAdmin } = await networkHelpers.loadFixture(
        deployMarketplaceFixture
      );

      await expect(
        marketplace.connect(stranger).transferAdmin(newAdmin.address)
      ).to.be.revertedWith("Only admin");

      await expect(
        marketplace.connect(admin).transferAdmin(ethers.ZeroAddress)
      ).to.be.revertedWith("Invalid admin address");

      await expect(marketplace.connect(admin).transferAdmin(newAdmin.address))
        .to.emit(marketplace, "AdminTransferred")
        .withArgs(admin.address, newAdmin.address);

      expect(await marketplace.admin()).to.equal(newAdmin.address);

      // Previous admin no longer has admin permissions
      await expect(
        marketplace.connect(admin).setTimelockDuration(7200n)
      ).to.be.revertedWith("Only admin");

      // New admin can update timelock duration
      await marketplace.connect(newAdmin).setTimelockDuration(7200n);
      expect(await marketplace.TIMELOCK_DURATION()).to.equal(7200n);
    });
  });

  describe("createLot, getLot & lotExists", function () {
    it("should create a shrimp lot, emit LotCreated, and update lotExists", async function () {
      const { marketplace, farmer } = await networkHelpers.loadFixture(deployMarketplaceFixture);
      const lotId = 101n;
      const metadataCid = "QmShrimpMetadataCid101";

      expect(await marketplace.lotExists(lotId)).to.equal(false);

      const tx = await marketplace.connect(farmer).createLot(lotId, metadataCid);
      const receipt = await tx.wait();
      const block = await ethers.provider.getBlock(receipt!.blockNumber);

      await expect(tx)
        .to.emit(marketplace, "LotCreated")
        .withArgs(lotId, metadataCid, farmer.address, block!.timestamp);

      expect(await marketplace.lotExists(lotId)).to.equal(true);

      const lot = await marketplace.getLot(lotId);
      expect(lot.lotId).to.equal(lotId);
      expect(lot.farmer).to.equal(farmer.address);
      expect(lot.metadataCid).to.equal(metadataCid);
      expect(lot.createdAt).to.equal(BigInt(block!.timestamp));
    });

    it("should revert on duplicate lotId, zero lotId, empty metadataCid, or non-existent lot", async function () {
      const { marketplace, farmer } = await networkHelpers.loadFixture(deployMarketplaceFixture);

      await expect(
        marketplace.connect(farmer).createLot(0n, "QmTest")
      ).to.be.revertedWith("Invalid lotId");

      await expect(
        marketplace.connect(farmer).createLot(1n, "")
      ).to.be.revertedWith("metadataCid cannot be empty");

      await marketplace.connect(farmer).createLot(1n, "QmValid");
      await expect(
        marketplace.connect(farmer).createLot(1n, "QmDuplicate")
      ).to.be.revertedWith("Lot already exists");

      expect(await marketplace.lotExists(999n)).to.equal(false);
      await expect(marketplace.getLot(999n)).to.be.revertedWith("Lot does not exist");
    });
  });

  describe("registerOrder & getOrderInfo", function () {
    it("should allow buyer or admin to register an order and reject unauthorized callers", async function () {
      const { marketplace, admin, farmer, buyer, stranger } = await networkHelpers.loadFixture(
        deployMarketplaceFixture
      );

      await marketplace.connect(farmer).createLot(1n, "QmLot1");

      // Unregistered order returns empty defaults from getOrderInfo
      const unknownOrder = await marketplace.getOrderInfo(999n);
      expect(unknownOrder.lotId).to.equal(0n);
      expect(unknownOrder.buyer).to.equal(ethers.ZeroAddress);
      expect(unknownOrder.canClaimTimelock).to.equal(false);

      // Stranger and farmer cannot register order on behalf of buyer
      await expect(
        marketplace.connect(stranger).registerOrder(1n, 1n, buyer.address)
      ).to.be.revertedWith("Not authorized to register order");

      await expect(
        marketplace.connect(farmer).registerOrder(1n, 1n, buyer.address)
      ).to.be.revertedWith("Not authorized to register order");

      // Zero orderId or zero buyer address reverts
      await expect(
        marketplace.connect(buyer).registerOrder(0n, 1n, buyer.address)
      ).to.be.revertedWith("Invalid orderId");

      await expect(
        marketplace.connect(admin).registerOrder(1n, 1n, ethers.ZeroAddress)
      ).to.be.revertedWith("Invalid buyer address");

      // Buyer registers own order
      await expect(marketplace.connect(buyer).registerOrder(1n, 1n, buyer.address))
        .to.emit(marketplace, "OrderRegistered")
        .withArgs(1n, 1n);

      const registeredInfo = await marketplace.getOrderInfo(1n);
      expect(registeredInfo.lotId).to.equal(1n);
      expect(registeredInfo.buyer).to.equal(buyer.address);
      expect(registeredInfo.canClaimTimelock).to.equal(false);

      // Admin registers order for buyer
      await expect(marketplace.connect(admin).registerOrder(2n, 1n, buyer.address))
        .to.emit(marketplace, "OrderRegistered")
        .withArgs(2n, 1n);

      // Duplicate orderId reverts
      await expect(
        marketplace.connect(buyer).registerOrder(1n, 1n, buyer.address)
      ).to.be.revertedWith("Order already exists");

      // Non-existent lot reverts
      await expect(
        marketplace.connect(buyer).registerOrder(3n, 999n, buyer.address)
      ).to.be.revertedWith("Lot does not exist");
    });
  });

  describe("lockPayment & releasePayment", function () {
    it("should lock payment with lockedAt timestamp and release funds to farmer when buyer confirms", async function () {
      const { marketplace, farmer, buyer, stranger } = await networkHelpers.loadFixture(
        deployMarketplaceFixture
      );

      await marketplace.connect(farmer).createLot(1n, "QmLot1");
      await marketplace.connect(buyer).registerOrder(10n, 1n, buyer.address);

      const deposit = ethers.parseEther("0.5");

      // Unregistered order reverts
      await expect(
        marketplace.connect(buyer).lockPayment(999n, { value: deposit })
      ).to.be.revertedWith("Order not exists");

      // Non-buyer cannot lock payment
      await expect(
        marketplace.connect(stranger).lockPayment(10n, { value: deposit })
      ).to.be.revertedWith("Not the buyer");

      // Zero value reverts
      await expect(
        marketplace.connect(buyer).lockPayment(10n, { value: 0n })
      ).to.be.revertedWith("Amount must be greater than zero");

      // Release before locking reverts
      await expect(
        marketplace.connect(buyer).releasePayment(10n)
      ).to.be.revertedWith("Escrow is not locked");

      // Buyer locks payment
      const lockTx = await marketplace.connect(buyer).lockPayment(10n, { value: deposit });
      const lockReceipt = await lockTx.wait();
      const lockBlock = await ethers.provider.getBlock(lockReceipt!.blockNumber);

      await expect(lockTx)
        .to.emit(marketplace, "PaymentLocked")
        .withArgs(10n, buyer.address, farmer.address, deposit);

      const escrow = await marketplace.getEscrow(10n);
      expect(escrow.orderId).to.equal(10n);
      expect(escrow.buyer).to.equal(buyer.address);
      expect(escrow.farmer).to.equal(farmer.address);
      expect(escrow.amount).to.equal(deposit);
      expect(escrow.status).to.equal(1n); // LOCKED
      expect(escrow.lockedAt).to.equal(BigInt(lockBlock!.timestamp));

      // Double lock reverts
      await expect(
        marketplace.connect(buyer).lockPayment(10n, { value: deposit })
      ).to.be.revertedWith("Escrow already exists");

      // Farmer cannot unilaterally call releasePayment (must wait for timelock)
      await expect(
        marketplace.connect(farmer).releasePayment(10n)
      ).to.be.revertedWith("Not the buyer");

      // Buyer releases payment -> farmer receives deposit
      const releaseTx = marketplace.connect(buyer).releasePayment(10n);
      await expect(releaseTx).to.changeEtherBalance(ethers, farmer, deposit);
      await expect(releaseTx)
        .to.emit(marketplace, "PaymentReleased")
        .withArgs(10n, buyer.address, farmer.address, deposit);

      const updatedEscrow = await marketplace.getEscrow(10n);
      expect(updatedEscrow.status).to.equal(2n); // RELEASED

      // Double release reverts
      await expect(
        marketplace.connect(buyer).releasePayment(10n)
      ).to.be.revertedWith("Escrow is not locked");

      // Refund after release reverts
      await expect(
        marketplace.connect(farmer).refundPayment(10n)
      ).to.be.revertedWith("Escrow is not locked");
    });
  });

  describe("refundPayment security", function () {
    it("should forbid buyer/stranger from refunding, allow farmer or admin to refund, and prevent double refund", async function () {
      const { marketplace, admin, farmer, buyer, stranger } = await networkHelpers.loadFixture(
        deployMarketplaceFixture
      );

      await marketplace.connect(farmer).createLot(1n, "QmLot1");
      await marketplace.connect(buyer).registerOrder(20n, 1n, buyer.address);
      await marketplace.connect(buyer).registerOrder(21n, 1n, buyer.address);

      const deposit = ethers.parseEther("0.25");
      await marketplace.connect(buyer).lockPayment(20n, { value: deposit });
      await marketplace.connect(buyer).lockPayment(21n, { value: deposit });

      // Unregistered order reverts
      await expect(
        marketplace.connect(admin).refundPayment(999n)
      ).to.be.revertedWith("Order not exists");

      // Buyer CANNOT unilaterally self-refund locked escrow
      await expect(
        marketplace.connect(buyer).refundPayment(20n)
      ).to.be.revertedWith("Only farmer or admin can refund");

      // Stranger CANNOT refund
      await expect(
        marketplace.connect(stranger).refundPayment(20n)
      ).to.be.revertedWith("Only farmer or admin can refund");

      // Farmer CAN refund order 20
      const farmerRefundTx = marketplace.connect(farmer).refundPayment(20n);
      await expect(farmerRefundTx).to.changeEtherBalance(ethers, buyer, deposit);
      await expect(farmerRefundTx)
        .to.emit(marketplace, "PaymentRefunded")
        .withArgs(20n, buyer.address, deposit);

      expect((await marketplace.getEscrow(20n)).status).to.equal(3n); // REFUNDED

      // Double refund reverts
      await expect(
        marketplace.connect(farmer).refundPayment(20n)
      ).to.be.revertedWith("Escrow is not locked");

      // Buyer cannot release after refund
      await expect(
        marketplace.connect(buyer).releasePayment(20n)
      ).to.be.revertedWith("Escrow is not locked");

      // Admin CAN refund order 21 (dispute resolution)
      const adminRefundTx = marketplace.connect(admin).refundPayment(21n);
      await expect(adminRefundTx).to.changeEtherBalance(ethers, buyer, deposit);
      await expect(adminRefundTx)
        .to.emit(marketplace, "PaymentRefunded")
        .withArgs(21n, buyer.address, deposit);
      expect((await marketplace.getEscrow(21n)).status).to.equal(3n); // REFUNDED
    });
  });

  describe("claimAfterTimelock", function () {
    it("should block premature claims, update getOrderInfo.canClaimTimelock, and release funds after 14 days", async function () {
      const { marketplace, farmer, buyer, stranger } = await networkHelpers.loadFixture(
        deployMarketplaceFixture
      );

      await marketplace.connect(farmer).createLot(1n, "QmLotTimelock");
      await marketplace.connect(buyer).registerOrder(30n, 1n, buyer.address);

      // Cannot claim before locking
      await expect(
        marketplace.connect(farmer).claimAfterTimelock(30n)
      ).to.be.revertedWith("Escrow is not locked");

      const deposit = ethers.parseEther("1.0");
      await marketplace.connect(buyer).lockPayment(30n, { value: deposit });

      expect((await marketplace.getOrderInfo(30n)).canClaimTimelock).to.equal(false);

      // Before timelock expires -> revert
      await expect(
        marketplace.connect(farmer).claimAfterTimelock(30n)
      ).to.be.revertedWith("Timelock has not expired");

      // Advance 13 days -> still reverts
      await networkHelpers.time.increase(13 * 24 * 60 * 60);
      expect((await marketplace.getOrderInfo(30n)).canClaimTimelock).to.equal(false);
      await expect(
        marketplace.connect(farmer).claimAfterTimelock(30n)
      ).to.be.revertedWith("Timelock has not expired");

      // Advance past 14 days total
      await networkHelpers.time.increase(2 * 24 * 60 * 60);
      expect((await marketplace.getOrderInfo(30n)).canClaimTimelock).to.equal(true);

      // Non-farmer still cannot claim
      await expect(
        marketplace.connect(stranger).claimAfterTimelock(30n)
      ).to.be.revertedWith("Not the farmer");

      // Farmer claims funds after timelock
      const claimTx = marketplace.connect(farmer).claimAfterTimelock(30n);
      await expect(claimTx).to.changeEtherBalance(ethers, farmer, deposit);
      await expect(claimTx)
        .to.emit(marketplace, "PaymentReleased")
        .withArgs(30n, buyer.address, farmer.address, deposit);

      expect((await marketplace.getEscrow(30n)).status).to.equal(2n); // RELEASED
      expect((await marketplace.getOrderInfo(30n)).canClaimTimelock).to.equal(false);

      // Cannot claim twice
      await expect(
        marketplace.connect(farmer).claimAfterTimelock(30n)
      ).to.be.revertedWith("Escrow is not locked");
    });
  });

  describe("Reentrancy Protection (nonReentrant)", function () {
    function decodeRevertString(revertData: string): string {
      if (!revertData || revertData === "0x" || revertData.length < 10) {
        return "";
      }
      // Error(string) selector = 0x08c379a0
      const abiCoder = ethers.AbiCoder.defaultAbiCoder();
      const [reason] = abiCoder.decode(["string"], "0x" + revertData.slice(10));
      return reason;
    }

    it("should block same-function and cross-function reentrancy during releasePayment", async function () {
      const { marketplace, buyer } = await networkHelpers.loadFixture(deployMarketplaceFixture);
      const attacker = await ethers.deployContract("ReentrancyAttacker", [
        await marketplace.getAddress(),
      ]);
      await attacker.waitForDeployment();

      // Malicious contract acts as farmer with two locked orders (101 and 102)
      await attacker.createMaliciousLot(500n, "QmMaliciousFarmerLot");
      await marketplace.connect(buyer).registerOrder(101n, 500n, buyer.address);
      await marketplace.connect(buyer).registerOrder(102n, 500n, buyer.address);

      const deposit = ethers.parseEther("1.0");
      await marketplace.connect(buyer).lockPayment(101n, { value: deposit });
      await marketplace.connect(buyer).lockPayment(102n, { value: deposit });

      // Case A: Cross-function reentrancy attempt (releasePayment(101) -> refundPayment(102))
      // AttackVector.REFUND_PAYMENT = 2, bubbleRevert = false so we inspect captured revert reason
      await attacker.configureAttack(2n, 102n, false);
      await marketplace.connect(buyer).releasePayment(101n);

      expect(await attacker.reentryAttempted()).to.equal(true);
      expect(await attacker.reentrySucceeded()).to.equal(false);
      expect(decodeRevertString(await attacker.lastRevertData())).to.equal(
        "ReentrancyGuard: reentrant call"
      );

      // Order 102 must still be safely LOCKED in the contract
      const escrow102 = await marketplace.getEscrow(102n);
      expect(escrow102.status).to.equal(1n);
      expect(await ethers.provider.getBalance(await marketplace.getAddress())).to.equal(deposit);

      // Case B: Reversing transaction completely when malicious receiver bubbles revert
      // AttackVector.RELEASE_PAYMENT = 1, bubbleRevert = true
      await attacker.configureAttack(1n, 102n, true);
      await expect(
        marketplace.connect(buyer).releasePayment(102n)
      ).to.be.revertedWith("Transfer failed");

      expect((await marketplace.getEscrow(102n)).status).to.equal(1n);
    });

    it("should block reentrancy during claimAfterTimelock across multiple expired orders", async function () {
      const { marketplace, buyer } = await networkHelpers.loadFixture(deployMarketplaceFixture);
      const attacker = await ethers.deployContract("ReentrancyAttacker", [
        await marketplace.getAddress(),
      ]);
      await attacker.waitForDeployment();

      await attacker.createMaliciousLot(501n, "QmTimelockLot");
      await marketplace.connect(buyer).registerOrder(103n, 501n, buyer.address);
      await marketplace.connect(buyer).registerOrder(104n, 501n, buyer.address);

      const deposit = ethers.parseEther("0.5");
      await marketplace.connect(buyer).lockPayment(103n, { value: deposit });
      await marketplace.connect(buyer).lockPayment(104n, { value: deposit });

      // Advance past 14-day timelock so both 103 and 104 are eligible
      await networkHelpers.time.increase(15 * 24 * 60 * 60);

      // AttackVector.CLAIM_TIMELOCK = 3 on order 104 during claimAfterTimelock(103)
      await attacker.configureAttack(3n, 104n, false);
      await attacker.triggerClaimAfterTimelock(103n);

      expect(await attacker.reentryAttempted()).to.equal(true);
      expect(await attacker.reentrySucceeded()).to.equal(false);
      expect(decodeRevertString(await attacker.lastRevertData())).to.equal(
        "ReentrancyGuard: reentrant call"
      );
      expect((await marketplace.getEscrow(104n)).status).to.equal(1n);
    });

    it("should block cross-function reentrancy into lockPayment during refundPayment", async function () {
      const { marketplace, farmer } = await networkHelpers.loadFixture(deployMarketplaceFixture);
      const attacker = await ethers.deployContract("ReentrancyAttacker", [
        await marketplace.getAddress(),
      ]);
      await attacker.waitForDeployment();

      await marketplace.connect(farmer).createLot(502n, "QmLegitFarmerLot");

      const deposit = ethers.parseEther("0.4");
      // Malicious contract acts as buyer for order 105 (locked) and order 106 (registered, unlocked)
      await attacker.registerAndLockAsBuyer(105n, 502n, { value: deposit });
      await attacker.registerOrderOnly(106n, 502n);

      // AttackVector.LOCK_PAYMENT = 4 on order 106 during refundPayment(105)
      await attacker.configureAttack(4n, 106n, false);
      await marketplace.connect(farmer).refundPayment(105n);

      expect(await attacker.reentryAttempted()).to.equal(true);
      expect(await attacker.reentrySucceeded()).to.equal(false);
      expect(decodeRevertString(await attacker.lastRevertData())).to.equal(
        "ReentrancyGuard: reentrant call"
      );
      expect((await marketplace.getEscrow(106n)).status).to.equal(0n); // NONE
    });
  });
});
