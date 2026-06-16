// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ShrimpMarketplace} from "../ShrimpMarketplace.sol";

/**
 * @title ReentrancyAttacker
 * @notice Test-only malicious receiver contract used to simulate same-function and cross-function
 *         reentrancy attempts against `ShrimpMarketplace` ETH payouts (`releasePayment`,
 *         `refundPayment`, `claimAfterTimelock`, and `lockPayment`).
 */
contract ReentrancyAttacker {
    enum AttackVector {
        NONE,
        RELEASE_PAYMENT,
        REFUND_PAYMENT,
        CLAIM_TIMELOCK,
        LOCK_PAYMENT
    }

    ShrimpMarketplace public immutable marketplace;
    AttackVector public configuredVector;
    uint256 public targetOrderId;
    bool public bubbleRevert;

    bool public reentryAttempted;
    bool public reentrySucceeded;
    bytes public lastRevertData;

    constructor(address _marketplace) {
        marketplace = ShrimpMarketplace(_marketplace);
    }

    function createMaliciousLot(
        uint256 _lotId,
        string calldata _cid
    ) external {
        marketplace.createLot(_lotId, _cid);
    }

    function registerAndLockAsBuyer(
        uint256 _orderId,
        uint256 _lotId
    ) external payable {
        marketplace.registerOrder(_orderId, _lotId, address(this));
        marketplace.lockPayment{value: msg.value}(_orderId);
    }

    function registerOrderOnly(uint256 _orderId, uint256 _lotId) external {
        marketplace.registerOrder(_orderId, _lotId, address(this));
    }

    function configureAttack(
        AttackVector _vector,
        uint256 _targetOrderId,
        bool _bubbleRevert
    ) external {
        configuredVector = _vector;
        targetOrderId = _targetOrderId;
        bubbleRevert = _bubbleRevert;
        reentryAttempted = false;
        reentrySucceeded = false;
        lastRevertData = "";
    }

    function triggerClaimAfterTimelock(uint256 _orderId) external {
        marketplace.claimAfterTimelock(_orderId);
    }

    function triggerRefundAsFarmer(uint256 _orderId) external {
        marketplace.refundPayment(_orderId);
    }

    receive() external payable {
        if (configuredVector == AttackVector.NONE || reentryAttempted) {
            return;
        }

        reentryAttempted = true;
        bytes memory payload;
        uint256 callValue = 0;

        if (configuredVector == AttackVector.RELEASE_PAYMENT) {
            payload = abi.encodeCall(
                ShrimpMarketplace.releasePayment,
                (targetOrderId)
            );
        } else if (configuredVector == AttackVector.REFUND_PAYMENT) {
            payload = abi.encodeCall(
                ShrimpMarketplace.refundPayment,
                (targetOrderId)
            );
        } else if (configuredVector == AttackVector.CLAIM_TIMELOCK) {
            payload = abi.encodeCall(
                ShrimpMarketplace.claimAfterTimelock,
                (targetOrderId)
            );
        } else if (configuredVector == AttackVector.LOCK_PAYMENT) {
            payload = abi.encodeCall(
                ShrimpMarketplace.lockPayment,
                (targetOrderId)
            );
            callValue = msg.value;
        }

        (bool ok, bytes memory ret) = address(marketplace).call{
            value: callValue
        }(payload);
        reentrySucceeded = ok;
        lastRevertData = ret;

        if (!ok && bubbleRevert) {
            revert("Reentrancy blocked");
        }
    }
}
