// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/**
 * @title ShrimpMarketplace
 * @notice On-chain proof-of-origin registry and non-custodial ETH escrow for ShrimpChain B2B lots.
 * @dev Preserves canonical function & event signatures consumed by Backend and Frontend Web3 clients,
 *      hardened with explicit ReentrancyGuard protection and administrative access controls.
 */
contract ShrimpMarketplace {
    struct Shrimplot {
        uint256 lotId;
        address farmer;
        string metadataCid;
        uint256 createdAt;
    }

    enum EscrowStatus {
        NONE,
        LOCKED,
        RELEASED,
        REFUNDED
    }

    struct Escrow {
        uint256 orderId;
        address buyer;
        address farmer;
        uint256 amount;
        EscrowStatus status;
        uint256 lockedAt;
    }

    uint256 private constant _NOT_ENTERED = 1;
    uint256 private constant _ENTERED = 2;
    uint256 private _reentrancyStatus;

    address public admin;
    uint256 public TIMELOCK_DURATION = 14 days;

    mapping(uint256 => Shrimplot) private lots;
    mapping(uint256 => Escrow) private escrows;
    mapping(uint256 => uint256) private orderToLot;
    mapping(uint256 => address) private orderBuyer;

    event LotCreated(
        uint256 indexed lotId,
        string metadataCid,
        address indexed farmer,
        uint256 createdAt
    );

    event OrderRegistered(uint256 indexed orderId, uint256 indexed lotId);

    event PaymentLocked(
        uint256 indexed orderId,
        address indexed buyer,
        address indexed farmer,
        uint256 amount
    );

    event PaymentReleased(
        uint256 indexed orderId,
        address indexed buyer,
        address indexed farmer,
        uint256 amount
    );

    event PaymentRefunded(
        uint256 indexed orderId,
        address indexed buyer,
        uint256 amount
    );

    event AdminTransferred(
        address indexed previousAdmin,
        address indexed newAdmin
    );

    event TimelockDurationUpdated(
        uint256 previousDuration,
        uint256 newDuration
    );

    /**
     * @dev Prevents a contract from calling itself, directly or indirectly (same-function & cross-function).
     */
    modifier nonReentrant() {
        require(
            _reentrancyStatus != _ENTERED,
            "ReentrancyGuard: reentrant call"
        );
        _reentrancyStatus = _ENTERED;
        _;
        _reentrancyStatus = _NOT_ENTERED;
    }

    /**
     * @dev Restricts access to the current marketplace administrator.
     */
    modifier onlyAdmin() {
        require(msg.sender == admin, "Only admin");
        _;
    }

    /**
     * @notice Initializes the marketplace with the deployer as admin and non-reentrant state ready.
     */
    constructor() {
        admin = msg.sender;
        _reentrancyStatus = _NOT_ENTERED;
    }

    /**
     * @notice Transfers administrative privileges to a new non-zero address.
     * @param _newAdmin Address of the new administrator.
     */
    function transferAdmin(address _newAdmin) external onlyAdmin {
        require(_newAdmin != address(0), "Invalid admin address");
        address previousAdmin = admin;
        admin = _newAdmin;
        emit AdminTransferred(previousAdmin, _newAdmin);
    }

    /**
     * @notice Updates the escrow safety timelock duration (in seconds).
     * @param _duration New timelock duration in seconds (must be > 0).
     */
    function setTimelockDuration(uint256 _duration) external onlyAdmin {
        require(_duration > 0, "Duration must be greater than zero");
        uint256 previousDuration = TIMELOCK_DURATION;
        TIMELOCK_DURATION = _duration;
        emit TimelockDurationUpdated(previousDuration, _duration);
    }

    /**
     * @notice Anchors a shrimp lot's IPFS metadata CID on-chain under the caller's farmer address.
     * @param _lotId Off-chain database identifier of the lot (must be non-zero and unique).
     * @param _metadataCid IPFS CID pointing to the lot metadata / AI grading proof.
     */
    function createLot(uint256 _lotId, string calldata _metadataCid) external {
        require(_lotId != 0, "Invalid lotId");
        require(lots[_lotId].farmer == address(0), "Lot already exists");
        require(
            bytes(_metadataCid).length > 0,
            "metadataCid cannot be empty"
        );

        lots[_lotId] = Shrimplot({
            lotId: _lotId,
            farmer: msg.sender,
            metadataCid: _metadataCid,
            createdAt: block.timestamp
        });

        emit LotCreated(_lotId, _metadataCid, msg.sender, block.timestamp);
    }

    /**
     * @notice Retrieves on-chain proof-of-origin metadata for a registered shrimp lot.
     * @param _lotId Identifier of the lot.
     * @return lotId Lot identifier.
     * @return farmer Wallet address of the farmer who registered the lot.
     * @return metadataCid Anchored IPFS metadata CID.
     * @return createdAt Block timestamp when the lot was anchored.
     */
    function getLot(
        uint256 _lotId
    )
        external
        view
        returns (
            uint256 lotId,
            address farmer,
            string memory metadataCid,
            uint256 createdAt
        )
    {
        require(lots[_lotId].farmer != address(0), "Lot does not exist");

        Shrimplot memory lot = lots[_lotId];
        return (lot.lotId, lot.farmer, lot.metadataCid, lot.createdAt);
    }

    /**
     * @notice Checks whether a shrimp lot has already been registered on-chain.
     * @param _lotId Identifier of the lot.
     * @return exists True if the lot exists on-chain.
     */
    function lotExists(uint256 _lotId) external view returns (bool exists) {
        return lots[_lotId].farmer != address(0);
    }

    /**
     * @notice Registers an order linking `_orderId` to an existing `_lotId` and `_buyer`.
     * @dev Callable only by `_buyer` themselves or `admin`.
     * @param _orderId Off-chain order identifier (must be non-zero and unique).
     * @param _lotId Registered lot identifier.
     * @param _buyer Buyer wallet address authorized to lock and release escrow.
     */
    function registerOrder(
        uint256 _orderId,
        uint256 _lotId,
        address _buyer
    ) external {
        require(_orderId != 0, "Invalid orderId");
        require(orderToLot[_orderId] == 0, "Order already exists");
        require(lots[_lotId].farmer != address(0), "Lot does not exist");
        require(_buyer != address(0), "Invalid buyer address");
        require(
            msg.sender == _buyer || msg.sender == admin,
            "Not authorized to register order"
        );

        orderToLot[_orderId] = _lotId;
        orderBuyer[_orderId] = _buyer;

        emit OrderRegistered(_orderId, _lotId);
    }

    /**
     * @notice Returns order linkage details and whether the farmer can currently claim after timelock.
     * @param _orderId Identifier of the order.
     * @return lotId Linked lot identifier (`0` if order is not registered).
     * @return buyer Registered buyer wallet (`address(0)` if order is not registered).
     * @return canClaimTimelock True if escrow is currently LOCKED and `TIMELOCK_DURATION` has elapsed.
     */
    function getOrderInfo(
        uint256 _orderId
    )
        external
        view
        returns (uint256 lotId, address buyer, bool canClaimTimelock)
    {
        lotId = orderToLot[_orderId];
        buyer = orderBuyer[_orderId];
        Escrow memory escrow = escrows[_orderId];
        canClaimTimelock =
            lotId != 0 &&
            escrow.status == EscrowStatus.LOCKED &&
            block.timestamp >= escrow.lockedAt + TIMELOCK_DURATION;
    }

    /**
     * @notice Locks ETH in escrow for a registered order.
     * @param _orderId Identifier of the registered order.
     */
    function lockPayment(uint256 _orderId) external payable nonReentrant {
        require(orderToLot[_orderId] != 0, "Order not exists");
        require(orderBuyer[_orderId] == msg.sender, "Not the buyer");
        require(msg.value > 0, "Amount must be greater than zero");
        require(
            escrows[_orderId].status == EscrowStatus.NONE,
            "Escrow already exists"
        );

        address lotFarmer = lots[orderToLot[_orderId]].farmer;

        escrows[_orderId] = Escrow({
            orderId: _orderId,
            buyer: msg.sender,
            farmer: lotFarmer,
            amount: msg.value,
            status: EscrowStatus.LOCKED,
            lockedAt: block.timestamp
        });

        emit PaymentLocked(_orderId, msg.sender, lotFarmer, msg.value);
    }

    /**
     * @notice Releases locked escrow funds to the lot's farmer upon buyer delivery confirmation.
     * @param _orderId Identifier of the order.
     */
    function releasePayment(uint256 _orderId) external nonReentrant {
        require(orderToLot[_orderId] != 0, "Order not exists");
        require(orderBuyer[_orderId] == msg.sender, "Not the buyer");
        require(
            escrows[_orderId].status == EscrowStatus.LOCKED,
            "Escrow is not locked"
        );

        address buyer = escrows[_orderId].buyer;
        address payable farmer = payable(escrows[_orderId].farmer);
        uint256 amount = escrows[_orderId].amount;
        escrows[_orderId].status = EscrowStatus.RELEASED;

        (bool success, ) = farmer.call{value: amount}("");
        require(success, "Transfer failed");

        emit PaymentReleased(_orderId, buyer, farmer, amount);
    }

    /**
     * @notice Refunds locked escrow funds back to the buyer.
     * @dev Callable only by the lot's farmer or marketplace admin (dispute resolution).
     * @param _orderId Identifier of the order.
     */
    function refundPayment(uint256 _orderId) external nonReentrant {
        require(orderToLot[_orderId] != 0, "Order not exists");
        address lotFarmer = lots[orderToLot[_orderId]].farmer;
        require(
            msg.sender == lotFarmer || msg.sender == admin,
            "Only farmer or admin can refund"
        );
        require(
            escrows[_orderId].status == EscrowStatus.LOCKED,
            "Escrow is not locked"
        );

        address payable buyer = payable(escrows[_orderId].buyer);
        uint256 amount = escrows[_orderId].amount;
        escrows[_orderId].status = EscrowStatus.REFUNDED;

        (bool success, ) = buyer.call{value: amount}("");
        require(success, "Transfer failed");

        emit PaymentRefunded(_orderId, buyer, amount);
    }

    /**
     * @notice Allows the lot's farmer to claim locked escrow funds if the buyer is unresponsive
     *         after `TIMELOCK_DURATION` has elapsed since `lockedAt`.
     * @param _orderId Identifier of the order.
     */
    function claimAfterTimelock(uint256 _orderId) external nonReentrant {
        require(orderToLot[_orderId] != 0, "Order not exists");
        require(
            escrows[_orderId].status == EscrowStatus.LOCKED,
            "Escrow is not locked"
        );
        require(escrows[_orderId].farmer == msg.sender, "Not the farmer");
        require(
            block.timestamp >= escrows[_orderId].lockedAt + TIMELOCK_DURATION,
            "Timelock has not expired"
        );

        address buyer = escrows[_orderId].buyer;
        address payable farmer = payable(escrows[_orderId].farmer);
        uint256 amount = escrows[_orderId].amount;
        escrows[_orderId].status = EscrowStatus.RELEASED;

        (bool success, ) = farmer.call{value: amount}("");
        require(success, "Transfer failed");

        emit PaymentReleased(_orderId, buyer, farmer, amount);
    }

    /**
     * @notice Retrieves full escrow state for a given order.
     * @param _orderId Identifier of the order.
     * @return orderId Order identifier (`0` if no escrow locked).
     * @return buyer Buyer wallet address.
     * @return farmer Farmer wallet address.
     * @return amount Escrowed ETH amount in wei.
     * @return status Current `EscrowStatus` (`0=NONE, 1=LOCKED, 2=RELEASED, 3=REFUNDED`).
     * @return lockedAt Block timestamp when ETH was locked.
     */
    function getEscrow(
        uint256 _orderId
    )
        external
        view
        returns (
            uint256 orderId,
            address buyer,
            address farmer,
            uint256 amount,
            EscrowStatus status,
            uint256 lockedAt
        )
    {
        Escrow memory escrow = escrows[_orderId];
        return (
            escrow.orderId,
            escrow.buyer,
            escrow.farmer,
            escrow.amount,
            escrow.status,
            escrow.lockedAt
        );
    }
}
